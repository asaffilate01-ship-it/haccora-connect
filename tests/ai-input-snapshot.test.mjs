import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { inputSnapshot } from "../src/lib/ai-input-snapshot.ts";

const valid = {
  scope: "actor_visible_organization",
  complete: true,
  unavailableEvidence: [],
  timezone: "Europe/London",
  generatedAt: "2026-12-02T09:00:00Z",
  calendarDate: "2026-12-02",
  temperatureWindow: { from: "2026-11-26", to: "2026-12-02" },
  openChecks: 0,
  openCorrectiveActions: 2,
  temperatureExceptions7d: 3,
  openIncidents: 4,
  trainingDue30d: 5,
  adoptedSafeMethods: 6,
};

test("reviews display only complete actor-visible input counts, preserving confirmed zero", () => {
  assert.deepEqual(inputSnapshot.parse({ ...valid, internal: "discard" }), valid);
  for (const patch of [
    { complete: false },
    { scope: "connected_organization" },
    { unavailableEvidence: ["checks"] },
    { openChecks: null },
    { openIncidents: -1 },
    { trainingDue30d: 0.5 },
    { temperatureWindow: { from: "2026-12-03", to: "2026-12-02" } },
  ]) {
    assert.equal(inputSnapshot.safeParse({ ...valid, ...patch }).success, false);
  }
});

test("the start response returns the same evidence object dispatched for the run", async () => {
  const bridge = await readFile(
    new URL("../supabase/functions/omniqora-platform/index.ts", import.meta.url),
    "utf8",
  );
  assert.match(bridge, /context:\{jurisdiction:COUNTRY_CODE,locale:LOCALE,evidence:ev\}/);
  assert.match(bridge, /runId,status,inputEvidence:ev,reviewRequired:true/);
});

test("training expiry details are additive, paired and never inferred from missing data", () => {
  const older = inputSnapshot.parse(valid);
  assert.equal(older.trainingExpired, undefined);
  assert.equal(older.trainingMissingExpiry, undefined);
  const current = { ...valid, trainingExpired: 0, trainingMissingExpiry: 3 };
  assert.deepEqual(inputSnapshot.parse(current), current);
  for (const patch of [
    { trainingExpired: 1 },
    { trainingMissingExpiry: 2 },
    { trainingExpired: null, trainingMissingExpiry: 2 },
    { trainingExpired: 1, trainingMissingExpiry: -1 },
  ]) {
    assert.equal(inputSnapshot.safeParse({ ...valid, ...patch }).success, false);
  }
});
