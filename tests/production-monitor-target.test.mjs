import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import test from "node:test";
import { productionBackend } from "../scripts/check-production-configuration.mjs";

const run = promisify(execFile);
const expected = productionBackend + "/functions/v1/operations-health";
const secret = "synthetic-monitor-test-only".repeat(2);
const guard = "globalThis.fetch = async () => { throw Error('NETWORK MUST NOT BE REACHED'); };";

test("monitoring refuses every non-authorised target before sending its secret", async () => {
  for (const url of [
    "https://example.test/functions/v1/operations-health",
    "https://ebzinvoxundsdubczqfg.supabase.co/functions/v1/operations-health",
    expected + "?mode=health",
    expected + "/",
    productionBackend + "/other/functions/v1/operations-health",
  ]) {
    await assert.rejects(
      run(
        process.execPath,
        [
          "--import",
          "data:text/javascript," + encodeURIComponent(guard),
          "scripts/check-operations-health.mjs",
        ],
        {
          env: { ...process.env, OPERATIONS_HEALTH_URL: url, OPERATIONS_MONITOR_SECRET: secret },
        },
      ),
      (error) => {
        assert.doesNotMatch(error.stderr, /NETWORK MUST NOT BE REACHED/);
        assert.doesNotMatch(error.stderr, new RegExp(secret));
        assert.match(error.stderr, /OPERATIONS_HEALTH_URL/);
        return true;
      },
    );
  }
});

test("monitoring sends the protected credential only to the authorised exact endpoint", async () => {
  const jobs = [
    "file-scan",
    "operations-dispatch",
    "integration-dispatch",
    "notification-dispatch",
  ].map((jobName) => ({
    jobName,
    lastStatus: "succeeded",
    lastSucceededAt: "2026-12-12T12:00:00Z",
    ageMinutes: 1,
    maximumAgeMinutes: jobName === "notification-dispatch" ? 35 : 15,
    overdue: false,
  }));
  const payload = {
    status: "ok",
    jobs,
    schema: { ready: true },
    queues: { notificationDeadLetters: 0, fileScanDeadLetters: 0, webhookDeadLetters: 0 },
  };
  const stub =
    "globalThis.fetch=async (url, options)=>{if(String(url)!==" +
    JSON.stringify(expected) +
    "||options.redirect!=='error'||options.headers['x-monitor-secret']!==process.env.OPERATIONS_MONITOR_SECRET)throw Error('Unexpected target');return Response.json(" +
    JSON.stringify(payload) +
    ");};";
  const result = await run(
    process.execPath,
    [
      "--import",
      "data:text/javascript," + encodeURIComponent(stub),
      "scripts/check-operations-health.mjs",
    ],
    {
      env: { ...process.env, OPERATIONS_HEALTH_URL: expected, OPERATIONS_MONITOR_SECRET: secret },
    },
  );
  assert.match(result.stdout, /4 scheduler heartbeats/);
  assert.doesNotMatch(result.stdout + result.stderr, new RegExp(secret));
});
