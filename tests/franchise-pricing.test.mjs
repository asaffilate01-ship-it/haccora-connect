import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/franchise-pricing.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { franchiseLocationCount, franchiseMonthlyPence, formatFranchisePrice } = await import(
  "data:text/javascript;base64," + Buffer.from(compiled).toString("base64")
);

test("franchise estimates include five operational premises and charge exact pennies", () => {
  for (const [sites, pence] of [
    [1, 14999],
    [5, 14999],
    [6, 17498],
    [10, 27494],
    [20, 52484],
    [50, 127454],
  ]) {
    assert.equal(franchiseMonthlyPence(sites), pence);
  }
  assert.equal(formatFranchisePrice(14999), "£149.99");
});

test("franchise enquiry location counts reject invalid query values", () => {
  for (const value of [undefined, null, [], {}, true, "", "-1", "2.5", "1e2", 0, 10001, NaN]) {
    assert.equal(franchiseLocationCount(value), null);
  }
  assert.equal(franchiseLocationCount("5"), 5);
  assert.equal(franchiseLocationCount(50), 50);
  assert.throws(() => franchiseMonthlyPence(0), RangeError);
});
