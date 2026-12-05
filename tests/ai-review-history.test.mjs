import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = ts.transpileModule(read("../src/lib/ai-review-presets.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { parseAiReviewHistory, canStartFromHistory, AI_HISTORY_LIMIT } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

const scope = { organizationId: "org-a", userId: "actor-a" };
const row = {
  runId: "00000000-0000-4000-8000-000000000001",
  kind: "inspection_readiness",
  status: "waiting_review",
  createdAt: "2026-12-04T10:00:00+00:00",
  updatedAt: "2026-12-04T10:02:00+00:00",
};
const payload = {
  ok: true,
  scope: "actor_visible_organization",
  organizationId: scope.organizationId,
  requestedBy: scope.userId,
  unresolvedCount: 1,
  recentCount: 0,
  unresolved: [row],
  recent: [],
};
const parse = (value) => parseAiReviewHistory(value, scope);

test("saved reviews are actor-scoped and only project approved metadata", () => {
  const saved = parse({ ...payload, unresolved: [{ ...row, secret: "never display" }] });
  assert.deepEqual(saved.unresolved, [row]);
  assert.equal(canStartFromHistory(saved), false);
  assert.equal(canStartFromHistory(null), false);
  for (const patch of [
    { requestedBy: "other" },
    { organizationId: "other" },
    { scope: "connected_organization" },
    { ok: false },
  ]) {
    assert.throws(() => parse({ ...payload, ...patch }));
  }
});

test("unresolved reviews are not hidden by a recent-history limit", () => {
  const unresolved = Array.from({ length: AI_HISTORY_LIMIT }, (_, index) => ({
    ...row,
    runId: row.runId.slice(0, -4) + String(index).padStart(4, "0"),
  }));
  const result = parse({ ...payload, unresolvedCount: 100, unresolved });
  assert.equal(result.unresolved.length, 12);
  assert.equal(result.unresolvedCount, 100);
  assert.equal(canStartFromHistory(result), false);
  assert.throws(() => parse({ ...payload, unresolvedCount: 100 }));
});

test("incorrect status groups, duplicate runs and malformed timestamps fail closed", () => {
  for (const patch of [
    { status: "completed" },
    { kind: "unsupported" },
    { runId: "not-a-run" },
    { createdAt: "2026-12-04T10:00:00" },
    { updatedAt: "invalid" },
  ]) {
    assert.throws(() => parse({ ...payload, unresolved: [{ ...row, ...patch }] }));
  }
  assert.throws(() =>
    parse({
      ...payload,
      recentCount: 1,
      recent: [{ ...row, status: "completed" }],
    }),
  );
  assert.throws(() => parse({ ...payload, unresolvedCount: -1 }));
  assert.equal(
    canStartFromHistory(parse({ ...payload, unresolvedCount: 0, unresolved: [] })),
    true,
  );
});

test("history is server-only metadata, read within live actor scope", () => {
  const fn = read("../supabase/functions/omniqora-platform/index.ts");
  const start = fn.indexOf('if(i.action==="ai_recent")');
  const end = fn.indexOf('if(i.action==="ai_start")', start);
  assert.ok(start >= 0 && end > start);
  const block = fn.slice(start, end);
  assert.match(fn, /a.membershipStatus!=="active"/);
  assert.match(fn, /a.serviceStatus!=="active"/);
  assert.match(block, /\.eq\("organization_id",a.organizationId\)/);
  assert.match(block, /\.eq\("requested_by",a.user.id\)/);
  assert.match(block, /count:"exact"/);
  assert.match(block, /\.limit\(recentRunLimit\)/);
  assert.match(block, /row.requested_by!==a.user.id/);
  assert.doesNotMatch(block, /intelligence\(|\.insert\(|\.update\(|\.delete\(/);
  assert.doesNotMatch(block, /select\("\*"\)/);
});

test("recovery reads existing runs and does not create a new model call", () => {
  const route = read("../src/routes/app.ai-assistant.tsx");
  const panel = read("../src/components/AiReviewHistoryPanel.tsx");
  const resume = route.slice(
    route.indexOf("const resume ="),
    route.indexOf("async function start"),
  );
  assert.match(route, /action: "ai_recent"/);
  assert.match(route, /parseAiReviewHistory\(result.data, \{ organizationId, userId \}\)/);
  assert.match(route, /!canStartFromHistory\(history\)/);
  assert.match(route, /action: "ai_status", runId: id/);
  assert.match(resume, /readRun\(review.runId\)/);
  assert.match(resume, /setSnapshot\(null\)/);
  assert.doesNotMatch(resume, /ai_start/);
  assert.match(route, /request !== runRequest.current/);
  assert.match(route, /xl:grid-cols-\[minmax\(0,1fr\)_22rem\]/);
  assert.match(panel, /Last recorded:/);
  assert.match(panel, /not live provider results/);
});
