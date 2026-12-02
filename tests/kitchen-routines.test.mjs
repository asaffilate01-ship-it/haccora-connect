import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const source = await read("src/lib/kitchen-routines.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { routineSteps, routineTitle, routineKey } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("routine reviews have stable, distinct site and day identities", () => {
  assert.equal(new Set(routineSteps.map(routineTitle)).size, routineSteps.length);
  const step = routineSteps[0];
  assert.notEqual(
    routineKey("site-a", "2026-12-02", step),
    routineKey("site-b", "2026-12-02", step),
  );
  assert.notEqual(
    routineKey("site-a", "2026-12-02", step),
    routineKey("site-a", "2026-12-03", step),
  );
  assert.deepEqual(
    [...new Set(routineSteps.map((step) => step.phase))],
    ["open", "service", "close"],
  );
});

test("daily reviews require scoped persisted evidence, not optimistic check toggles", async () => {
  const page = await read("src/routes/app.routines.tsx");
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /\.eq\("location_id", locationId\)/);
  assert.match(page, /result.count !== result.data.length/);
  assert.match(page, /idempotency_key: routineKey\(locationId, day, selected\)/);
  assert.match(page, /note.trim\(\).length < 12/);
  assert.match(page, /if \(error \|\| !data\?\.id\)/);
  assert.doesNotMatch(page, /status: "voided"/);
});

test("food readings include actual subject and approved limits", async () => {
  const page = await read("src/routes/app.temperature.tsx");
  for (const kind of ["Cooking core", "Reheating", "Cooling", "Food delivery"]) {
    assert.ok(page.includes(kind));
  }
  assert.match(page, /location_id: locationId/);
  assert.match(page, /organization_id: organizationId/);
  assert.match(page, /target_min: lower/);
  assert.match(page, /target_max: upper/);
  assert.match(page, /if \(error \|\| !data\?\.id\)/);
  assert.doesNotMatch(page, /parseFloat/);
});
