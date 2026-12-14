import assert from "node:assert/strict";
import test from "node:test";
import {
  dishbeeDeliveryLabel,
  readDishbeeRuntime,
  validateDishbeeMappings,
} from "../src/lib/dishbee-connection.ts";

const locations = [
  { id: "a", name: "Kitchen A" },
  { id: "b", name: "Kitchen B" },
];
const uuid = "abcdefab-1234-4234-8234-abcdefabcdef";

test("Dishbee mapping rejects a malformed entry even when another is valid", () => {
  const result = validateDishbeeMappings(locations, { a: uuid, b: "invalid" });
  assert.equal(result.ok, false);
  assert.match(result.message, /Kitchen B/);
});

test("Dishbee mapping rejects duplicate locations regardless of UUID case", () => {
  const result = validateDishbeeMappings(locations, { a: uuid, b: uuid.toUpperCase() });
  assert.equal(result.ok, false);
  assert.match(result.message, /only one/);
});

test("Dishbee mapping permits intentionally blank sites and normalises a valid UUID", () => {
  assert.deepEqual(validateDishbeeMappings(locations, { a: ` ${uuid.toUpperCase()} `, b: "" }), {
    ok: true,
    mappings: [{ dishbeeLocationId: uuid, haccoraLocationId: "a", active: true }],
  });
  assert.equal(validateDishbeeMappings(locations, {}).ok, false);
});

test("configured Dishbee status does not imply successful or current delivery", () => {
  assert.equal(dishbeeDeliveryLabel(null), "Owner setup required");
  assert.equal(dishbeeDeliveryLabel({ status: "live" }), "Configured · awaiting event");
  assert.equal(
    dishbeeDeliveryLabel({ status: "live", lastEventAt: "not a date" }),
    "Configured · awaiting event",
  );
  assert.equal(
    dishbeeDeliveryLabel({ status: "live", lastError: "failed" }),
    "Delivery issue reported",
  );
  assert.equal(
    dishbeeDeliveryLabel({ status: "live", lastEventAt: "2026-12-08T10:00:00Z" }),
    "Event received · verify freshness",
  );
});

function runtimeFixture() {
  return {
    connectionId: uuid,
    dishbeeTenantId: uuid,
    status: "live",
    lastEventAt: null,
    lastError: null,
    locations: [{ dishbeeLocationId: uuid, haccoraLocationId: uuid, active: true }],
  };
}

test("a missing or failed runtime RPC does not become a confirmed empty connection", async () => {
  const unavailable = { available: false, runtime: null, setupAvailable: null };
  assert.deepEqual(
    await readDishbeeRuntime(async () => ({ data: null, error: { code: "PGRST202" } })),
    unavailable,
  );
  assert.deepEqual(
    await readDishbeeRuntime(async () => {
      throw new Error("network unavailable");
    }),
    unavailable,
  );
  assert.deepEqual(await readDishbeeRuntime(async () => ({ data: {}, error: null })), {
    available: true,
    runtime: null,
    setupAvailable: null,
  });
});

test("valid runtime evidence preserves active state and strips unexpected properties", async () => {
  const data = runtimeFixture();
  data.locations[0].active = false;
  const result = await readDishbeeRuntime(async () => ({
    data: { ...data, token_hash: "never rendered" },
    error: null,
  }));
  assert.deepEqual(result, { available: true, runtime: data, setupAvailable: null });
  assert.equal(dishbeeDeliveryLabel({ status: "paused" }), "Connection paused");
});

test("malformed runtime evidence fails closed before any setup or rotation", async () => {
  const cases = [
    null,
    [],
    { status: "live" },
    { ...runtimeFixture(), status: "unknown" },
    { ...runtimeFixture(), lastEventAt: "invalid date" },
    { ...runtimeFixture(), locations: null },
    { ...runtimeFixture(), locations: [{ ...runtimeFixture().locations[0], active: "false" }] },
    {
      ...runtimeFixture(),
      locations: [...runtimeFixture().locations, ...runtimeFixture().locations],
    },
  ];
  for (const data of cases) {
    assert.deepEqual(await readDishbeeRuntime(async () => ({ data, error: null })), {
      available: false,
      runtime: null,
      setupAvailable: null,
    });
  }
});

test("read-only and unverified status cannot imply setup capability", async () => {
  for (const [data, expected] of [
    [{}, null],
    [{ setupAvailable: false }, false],
    [{ setupAvailable: true }, true],
    [{ ...runtimeFixture(), setupAvailable: false }, false],
  ]) {
    const result = await readDishbeeRuntime(async () => ({ data, error: null }));
    assert.equal(result.available, true);
    assert.equal(result.setupAvailable, expected);
  }
  const invalid = await readDishbeeRuntime(async () => ({
    data: { setupAvailable: "true" },
    error: null,
  }));
  assert.equal(invalid.available, false);
  assert.equal(invalid.setupAvailable, null);
});
