import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");

test("homepage presents an existing product screen and preserves the working trial and tour links", async () => {
  const home = await read("src/routes/index.tsx");
  assert.match(home, /src=\{shotToday\}/);
  assert.match(home, /Illustrative product screen; not live customer evidence/);
  assert.match(home, /href="#screens"/);
  assert.match(home, /Request two-month trial/);
  assert.match(home, /<ProductTourDialog\s*\/>/);
});

test("dashboard launchpad uses existing role permissions and excludes inspectors", async () => {
  const dashboard = await read("src/routes/app.index.tsx");
  assert.match(dashboard, /const dashboardShortcuts: Record<Exclude<Role, "inspector">/);
  assert.match(dashboard, /if \(!user \|\| user\.role === "inspector"\) return null/);
  assert.match(dashboard, /canAccess\(user\.role, item\.nav, user\.inspectorScopes\)/);
  assert.match(dashboard, /not a statutory food hygiene rating/);
});
