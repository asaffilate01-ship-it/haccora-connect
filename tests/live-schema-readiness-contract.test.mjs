import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("actual backend readiness uses read-only schema probes in both protected endpoints", async () => {
  const [platform, health, checker, ui, probe] = await Promise.all([
    read("supabase/functions/platform-readiness/index.ts"),
    read("supabase/functions/operations-health/index.ts"),
    read("scripts/check-operations-health.mjs"),
    read("src/routes/platform.tsx"),
    read("supabase/functions/_shared/schema-readiness.ts"),
  ]);
  for (const endpoint of [platform, health]) {
    assert.match(endpoint, /evaluateSchemaReadiness/);
    assert.match(endpoint, /\.select\(columns, \{ head: true \}\)/);
    assert.match(endpoint, /\.limit\(0\)/);
    assert.match(endpoint, /schema\.ready/);
  }
  assert.match(probe, /stock_posting_eligible/);
  assert.match(probe, /franchise_links/);
  assert.match(probe, /omniqora_ai_runs/);
  assert.match(checker, /result\.schema\?\.ready !== true/);
  assert.match(ui, /readiness\.schema\?\.ready === true/);
  assert.match(ui, /Live backend schema/);
  assert.match(ui, /Missing or inaccessible/);
});
