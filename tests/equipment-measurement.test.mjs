import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const code = readFileSync("src/lib/equipment-measurement.ts", "utf8");
const { outputText } = ts.transpileModule(code, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { optionalMeasurement, configuredRange, measurementForEvent, dueDate } = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
);
const schedule = { minimum_value: 0, maximum_value: 5, measured_unit: "C" };
test("web and native share strict decimal validation", () => {
  assert.equal(code, readFileSync("mobile/lib/equipment-measurement.ts", "utf8"));
  assert.equal(optionalMeasurement(""), null);
  assert.equal(optionalMeasurement("0"), 0);
  assert.equal(optionalMeasurement("-2.5"), -2.5);
  for (const text of ["NaN", "Infinity", "0xFF", "1e3", "3,2", "--2", "2.0000001", "1000000001"])
    assert.throws(() => optionalMeasurement(text));
});
test("configured range requires valid unit, order and actual numbers", () => {
  assert.deepEqual(configuredRange("0", "5", "C"), { minimum: 0, maximum: 5, unit: "C" });
  assert.throws(() => configuredRange("3", "2", "C"));
  assert.throws(() => configuredRange("", "5", ""));
  assert.throws(() => configuredRange("abc", "5", "C"));
});
test("scheduled measurement rejects wrong unit, missing reading, missing schedule or corrupt limits", () => {
  assert.throws(() => measurementForEvent("3", "F", schedule, true));
  assert.throws(() => measurementForEvent("", "C", schedule, true));
  assert.throws(() => measurementForEvent("3", "C", undefined, true));
  assert.throws(() => measurementForEvent("3", "C", { ...schedule, maximum_value: NaN }, true));
  assert.equal(measurementForEvent("0", "C", schedule, true).outsideRange, false);
  assert.equal(measurementForEvent("8", "C", schedule, true).outsideRange, true);
  assert.throws(() => measurementForEvent("bad", "C", undefined, false));
});
test("due dates are explicit calendar dates and required for schedules", () => {
  assert.equal(dueDate("2026-12-31", true), "2026-12-31T12:00:00.000Z");
  for (const value of ["", "2026-02-30", "2026-2-1", "not a date"])
    assert.throws(() => dueDate(value, true));
  assert.equal(dueDate("", false), null);
});
