import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const source = await read("src/lib/ai-review-presets.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { aiReviewStatuses, isAiReviewStatus, aiReviewNeedsResolution, aiReviewStatusLabel } =
  await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

test("AI status contract distinguishes unfinished reviews and recognised terminal states", async () => {
  const migration = await read("supabase/migrations/20261004013000_omniqora_platform_bridge.sql");
  const server = await read("supabase/functions/omniqora-platform/index.ts");
  for (const status of aiReviewStatuses) {
    assert.ok(migration.includes("'" + status + "'"));
    assert.ok(server.includes('"' + status + '"'));
    assert.equal(isAiReviewStatus(status), true);
  }
  for (const status of [null, undefined, "", "unknown", { status: "completed" }]) {
    assert.equal(isAiReviewStatus(status), false);
  }
  assert.equal(aiReviewNeedsResolution("waiting_review"), true);
  assert.equal(aiReviewNeedsResolution("completed"), false);
  assert.equal(aiReviewStatusLabel("unknown"), "Status unverified");
});

test("AI review retrieval and update require the original actor within the current tenant", async () => {
  const server = await read("supabase/functions/omniqora-platform/index.ts");
  const block = server.slice(server.indexOf('const local=await db.from("omniqora_ai_runs")'));
  assert.ok(block.indexOf('.eq("requested_by",a.user.id)') < block.indexOf('operation:"run.get"'));
  assert.equal(block.split('.eq("requested_by",a.user.id)').length - 1, 2);
  assert.equal(block.split('.eq("organization_id",a.organizationId)').length - 1, 2);
  assert.match(block, /if\(local.error\)throw local.error/);
  assert.match(block, /returnedId.data!==i.runId/);
  assert.match(block, /!returnedStatus.success/);
  assert.match(block, /updated.data\?\.omniqora_run_id!==i.runId/);
});

test("UI keeps pending human decisions unresolved and does not present stale drafts as verified", async () => {
  const ui = await read("src/routes/app.ai-assistant.tsx");
  assert.match(ui, /aiReviewNeedsResolution\(runStatus\)/);
  assert.match(ui, /payload\?\.run\?\.id !== id/);
  assert.match(ui, /Awaiting human review/);
  assert.match(ui, /runStatus === "completed" && !refreshError && answer/);
  assert.match(ui, /Do not rely on partial output/);
  assert.match(ui, /This interface does not approve or execute proposed actions/);
});
