import assert from "node:assert/strict";
import test from "node:test";
import {
  dishbeeDeliveryLabel,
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
