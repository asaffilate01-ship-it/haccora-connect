import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../mobile/lib/allergen-lookup.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { describeAllergenEvidence, matchesAllergenFilter } = await import(
  "data:text/javascript;base64," + Buffer.from(compiled).toString("base64")
);

test("recorded allergen filters include aliases and uncertain records", () => {
  const eggs = { allergens: ["eggs", "egg"], flagged: false };
  assert.deepEqual(describeAllergenEvidence(eggs).declarations, ["egg"]);
  assert.equal(matchesAllergenFilter(eggs, "egg", false), true);
  assert.equal(matchesAllergenFilter(eggs, "milk", false), false);
  for (const row of [
    { allergens: [], flagged: false },
    { allergens: null, flagged: false },
    { allergens: ["unknown declaration"], flagged: false },
    { allergens: ["egg"], flagged: true },
    { allergens: ["egg"], flagged: null },
    { allergens: [4], flagged: false },
  ]) {
    assert.equal(matchesAllergenFilter(row, "milk", false), true);
    assert.equal(matchesAllergenFilter(row, "", true), true);
  }
  assert.equal(matchesAllergenFilter(eggs, "", true), false);
});
