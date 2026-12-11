import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { assessOperationsEvidence } from "../scripts/operations-health-evidence.mjs";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const source = await read("supabase/functions/_shared/operations-readiness.ts");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exports = {};
new Function("exports", compiled)(exports);
const { assessSchedulerHeartbeats, requireQueueCount } = exports;
const now = new Date("2026-12-11T12:00:00Z");
const names = ["file-scan", "operations-dispatch", "integration-dispatch", "notification-dispatch"];
const heartbeats = names.map((job_name) => ({
  job_name,
  last_status: "succeeded",
  last_succeeded_at: "2026-12-11T11:59:00Z",
  last_failed_at: null,
  last_duration_ms: 100,
}));
const queues = {
  notificationDeadLetters: 0,
  fileScanDeadLetters: 0,
  webhookDeadLetters: 0,
};

test("scheduler evidence fails closed for missing, duplicate, failed or invalid heartbeats", () => {
  const jobs = assessSchedulerHeartbeats(heartbeats, now);
  assert.equal(jobs.length, 4);
  assert.ok(jobs.every((job) => !job.overdue));
  for (const changed of [
    [],
    [heartbeats[0], ...heartbeats],
    [{ ...heartbeats[0], last_status: "failed" }, ...heartbeats.slice(1)],
    [{ ...heartbeats[0], last_succeeded_at: "invalid" }, ...heartbeats.slice(1)],
    [{ ...heartbeats[0], last_succeeded_at: "2026-12-11T12:01:00Z" }, ...heartbeats.slice(1)],
    [{ ...heartbeats[0], last_succeeded_at: "2026-12-11T11:44:59Z" }, ...heartbeats.slice(1)],
  ]) {
    assert.ok(assessSchedulerHeartbeats(changed, now).some((job) => job.overdue));
  }
});

test("unknown queue evidence cannot be interpreted as zero", () => {
  assert.equal(requireQueueCount(0), 0);
  assert.equal(requireQueueCount(10), 10);
  for (const value of [null, undefined, "0", NaN, -1, 1.5, Infinity]) {
    assert.throws(() => requireQueueCount(value));
  }
  const jobs = assessSchedulerHeartbeats(heartbeats, now);
  assert.deepEqual(assessOperationsEvidence({ jobs, queues }), {
    missingJobs: [],
    invalidJobs: [],
    overdueJobs: [],
    queuesVerified: true,
    deadLetters: 0,
  });
  for (const value of [undefined, null, "0", -1, 0.5]) {
    const result = assessOperationsEvidence({
      jobs,
      queues: { ...queues, fileScanDeadLetters: value },
    });
    assert.equal(result.queuesVerified, false);
    assert.equal(result.deadLetters, null);
  }
  assert.equal(
    assessOperationsEvidence({ jobs, queues: { ...queues, fileScanDeadLetters: 1 } }).deadLetters,
    1,
  );
  assert.deepEqual(assessOperationsEvidence({ jobs: [...jobs, jobs[0]], queues }).invalidJobs, [
    "file-scan",
  ]);
  assert.deepEqual(
    assessOperationsEvidence({ jobs: jobs.slice(1), queues }).missingJobs,
    ["file-scan"],
  );
  assert.deepEqual(
    assessOperationsEvidence({
      jobs: [{ ...jobs[0], ageMinutes: null, overdue: false }, ...jobs.slice(1)],
      queues,
    }).invalidJobs,
    ["file-scan"],
  );
});

test("the protected platform shows only training gate status, not a credential or acceptance claim", async () => {
  const [endpoint, monitor, ui, checker] = await Promise.all([
    read("supabase/functions/platform-readiness/index.ts"),
    read("supabase/functions/operations-health/index.ts"),
    read("src/routes/platform.tsx"),
    read("scripts/check-operations-health.mjs"),
  ]);
  for (const source of [endpoint, monitor]) {
    assert.match(source, /assessSchedulerHeartbeats/);
    assert.match(source, /requireQueueCount\(count\)/);
  }
  assert.match(endpoint, /from\("training_sandbox_settings"\)\s*\.select\("enabled"\)/);
  assert.doesNotMatch(endpoint, /\.select\("[^"]*code_digest/);
  assert.match(endpoint, /hostedAcceptanceVerified: false/);
  assert.match(ui, /Queue evidence unavailable/);
  assert.match(ui, /Training database gate/);
  assert.match(checker, /!queuesVerified/);
});
