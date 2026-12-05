import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
test("training workflow preflights before writes and defaults to verification", async () => {
  const workflow = await read(".github/workflows/training-demo-provision.yml");
  assert.match(workflow, /environment: training/);
  assert.match(workflow, /default: verify-only/);
  assert.match(workflow, /github.ref == 'refs\/heads\/main'/);
  const preflight = workflow.indexOf("--preflight-only");
  assert.ok(preflight >= 0 && preflight < workflow.indexOf("npm run demo:seed"));
  assert.ok(preflight < workflow.indexOf("npm run demo:training"));
  assert.match(workflow, /secrets.TRAINING_SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(workflow, /vars.PRODUCTION_SUPABASE_PROJECT_REF/);
  assert.match(workflow, /npm run demo:training:verify/);
});

test("preflight checks tenant and account records before write operations", async () => {
  const source = await read("scripts/seed-training-demo.mjs");
  assert.match(source, /row.slug !== allowed.get\(row.id\)/);
  assert.match(source, /Unexpected authentication identity in training project/);
  const preflight = source.indexOf('process.argv.includes("--preflight-only")');
  assert.ok(preflight > source.indexOf("for (const user of allAccounts)"));
  assert.ok(preflight < source.indexOf("admin.auth.admin.createUser"));
  assert.match(source, /No writes/);
});
