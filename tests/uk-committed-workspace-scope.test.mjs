import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("business service requests reset on workspace change and ignore retired responses", async () => {
  const source = await read("src/routes/app.add-ons.tsx");
  assert.match(source, /<BusinessServicesWorkspace key=/);
  assert.match(source, /useLayoutEffect\(/);
  assert.match(source, /activeWorkspace\.current = undefined/);
  assert.match(source, /request === requestGeneration\.current/);
  const submit = source.slice(source.indexOf("const submit = async"));
  assert.match(submit, /activeWorkspace\.current !== requestedWorkspace/);
  assert.ok(
    submit.indexOf("if (activeWorkspace.current !== requestedWorkspace) return;") <
      submit.indexOf("setSelected(null)"),
  );
});

test("supplier and recipe scopes update only in committed lifecycle", async () => {
  const supplier = await read("src/components/SupplierDocumentReview.tsx");
  const recipe = await read("src/routes/app.recipes.tsx");
  const routine = await read("src/routes/app.routines.tsx");
  assert.match(supplier, /useLayoutEffect\(\(\) => \{\s*active\.current = identity/);
  assert.match(recipe, /useLayoutEffect\(\(\) => \{\s*currentIdentity\.current = identity/);
  assert.match(recipe, /useLayoutEffect\(\(\) => \{\s*activeIdentity\.current = formIdentity/);
  assert.match(recipe, /permitted\.current = false/);
  assert.doesNotMatch(routine, /currentDay\.current = day/);
  assert.match(routine, /currentDay\.current = next/);
});
