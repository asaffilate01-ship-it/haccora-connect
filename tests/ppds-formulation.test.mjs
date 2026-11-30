import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/ppds-formulation.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { ppdsMass, parsePpdsWeight, ppdsFormulationOrder } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("recipe draft ordering uses comparable recorded weights, not ingredient identifiers", () => {
  const links = [
    { ingredient_id: "a", quantity: 100, unit: "g" },
    { ingredient_id: "b", quantity: 0.5, unit: "kg" },
    { ingredient_id: "c", quantity: 200, unit: "mg" },
  ];
  assert.deepEqual(
    ppdsFormulationOrder(links).map((link) => link.ingredient_id),
    ["b", "a", "c"],
  );
  assert.equal(links[0].ingredient_id, "a");
  assert.equal(ppdsMass(2, "kg"), 2000);
  assert.equal(ppdsMass(250, "mg"), 0.25);
  assert.equal(parsePpdsWeight("1,25", "kg"), 1.25);
});

test("unverified quantities and duplicate ingredients block draft ordering", () => {
  for (const unit of ["specification", "ml", "each", "", "constructor"]) {
    assert.equal(ppdsMass(1, unit), null);
    assert.equal(ppdsFormulationOrder([{ ingredient_id: "x", quantity: 1, unit }]), null);
  }
  for (const value of ["", "0", "-1", "0x10", "1e3", "Infinity", "1.2.3"]) {
    assert.equal(parsePpdsWeight(value, "g"), null);
  }
  const link = { ingredient_id: "a", quantity: 10, unit: "g" };
  assert.equal(ppdsFormulationOrder([link, link]), null);
  assert.equal(ppdsMass(Infinity, "g"), null);
});

test("PPDS editing requires reviewed real weights and confirmed scoped updates", async () => {
  const page = await readFile(new URL("../src/routes/app.ppds.tsx", import.meta.url), "utf8");
  assert.match(page, /!weightReviewed \|\| parsedWeight === null/);
  assert.match(page, /\.eq\("quantity", existing.quantity\)/);
  assert.match(page, /\.eq\("unit", existing.unit\)/);
  assert.match(page, /can\(user.role, "menu.editAllergens", user.actionPermissions\)/);
  assert.match(page, /if \(!completeFormulation\)/);
  assert.match(page, /ingredient_ids: orderedIds/);
  assert.doesNotMatch(page, /unit: "specification"/);
  assert.match(page, /Draft only — not approved for printing/);
});
