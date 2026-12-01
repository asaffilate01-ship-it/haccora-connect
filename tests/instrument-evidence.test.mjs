import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
async function load(path) {
  const source = await read(path);
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
}
const { calibrationResult } = await load("src/lib/calibration-evidence.ts");
const { sameSensorEvent } = await load("supabase/functions/_shared/sensor-event.ts");

test("missing or malformed calibration values never become zero readings", () => {
  for (const input of ["", " ", "0x10", "2abc", "Infinity", "1e2", "301"]) {
    assert.equal(calibrationResult("0", input), null);
    assert.equal(calibrationResult(input, "0"), null);
  }
  assert.deepEqual(calibrationResult("0", "0"), {
    reference: 0,
    measured: 0,
    deviation: 0,
    passed: true,
  });
  assert.equal(calibrationResult("0", "1").passed, true);
  assert.equal(calibrationResult("0", "-1.1").passed, false);
});

test("decimal calibration boundaries use the entered readings in both directions", () => {
  for (const [ref, actual, deviation] of [
    ["1.2", "2.2", 1],
    ["2.2", "1.2", -1],
    ["-.9", "+.1", 1],
    [".12", ".13", 0.01],
  ]) {
    const result = calibrationResult(ref, actual);
    assert.equal(result.deviation, deviation);
    assert.equal(result.passed, true);
  }
  assert.equal(calibrationResult("1.2", "2.2000001").passed, false);
  assert.equal(calibrationResult("2.2000001", "1.2").passed, false);
});

test("sensor retries accept identical evidence, not changed readings, units or times", () => {
  const stored = { reading: 4, unit: "celsius", captured_at: "2026-11-30T00:00:00+00:00" };
  const incoming = { reading: 4, unit: "celsius", capturedAt: "2026-11-30T00:00:00Z" };
  assert.equal(sameSensorEvent(stored, incoming), true);
  assert.equal(sameSensorEvent(stored, { ...incoming, reading: 5 }), false);
  assert.equal(sameSensorEvent(stored, { ...incoming, unit: "fahrenheit" }), false);
  assert.equal(sameSensorEvent(stored, { ...incoming, capturedAt: "invalid" }), false);
  assert.equal(sameSensorEvent(stored, { ...incoming, capturedAt: "2026-11-30T00:00:01Z" }), false);
});

test("sensor projection follows confirmed original evidence and calibration writes are scoped", async () => {
  const sensor = await read("supabase/functions/sensor-ingest/index.ts");
  assert.ok(
    sensor.indexOf("sameSensorEvent(stored, body)") < sensor.indexOf('from("temperature_logs")'),
  );
  assert.match(sensor, /sensor_event_conflict/);
  assert.match(sensor, /logged_at: stored.captured_at/);
  const page = await read("src/routes/app.calibration.tsx");
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /\.eq\("location_id", locationId\)/);
  assert.match(page, /if \(error \|\| !data\?\.id\)/);
  assert.match(page, /Record the corrective action for a failed check/);
  assert.doesNotMatch(page, /parseFloat/);
});
