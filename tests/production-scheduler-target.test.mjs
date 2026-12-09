import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";

const workflow = await readFile(
  new URL("../.github/workflows/production-dispatch.yml", import.meta.url),
  "utf8",
);
const block = workflow
  .split("      - name: Require protected production scheduler configuration\n")[1]
  .split("\n\n  core-dispatchers:")[0];
const guard = block
  .split("        run: |\n")[1]
  .split("\n")
  .map((line) => line.replace(/^ {10}/, ""))
  .join("\n");

const approved = "https://dbjbhemmtdkzulsxfvmi.supabase.co";
const syntheticSecret = "synthetic-test-value-".repeat(3);
function run(overrides = {}) {
  return spawnSync("bash", ["-c", guard], {
    encoding: "utf8",
    env: {
      ...process.env,
      GITHUB_REF: "refs/heads/main",
      SUPABASE_URL: approved,
      CRON_SECRET: syntheticSecret,
      ...overrides,
    },
  });
}

test("production scheduler reports all missing configuration without exposing credentials", () => {
  const result = run({ SUPABASE_URL: "", CRON_SECRET: "" });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Set the SUPABASE_URL repository variable/);
  assert.match(result.stdout, /Set the CRON_SECRET repository secret/);
  const short = run({ CRON_SECRET: "too-short-for-production" });
  assert.equal(short.status, 1);
  assert.match(short.stdout, /at least 32 characters/);
  assert.doesNotMatch(short.stdout + short.stderr, /too-short-for-production/);
});

test("only the exact authorised production project and main ref pass the scheduler guard", () => {
  for (const url of [
    "https://unrelated.supabase.co",
    approved + "/",
    approved + "/functions/v1",
    approved + "?redirect=elsewhere",
    approved + ".example.test",
    "http://dbjbhemmtdkzulsxfvmi.supabase.co",
  ]) {
    const result = run({ SUPABASE_URL: url });
    assert.equal(result.status, 1, url);
    assert.doesNotMatch(result.stdout + result.stderr, new RegExp(syntheticSecret));
  }
  assert.equal(run({ GITHUB_REF: "refs/heads/preview" }).status, 1);
  const accepted = run();
  assert.equal(accepted.status, 0);
  assert.doesNotMatch(accepted.stdout + accepted.stderr, new RegExp(syntheticSecret));
});

test("every scheduled dispatcher requires the successful configuration job", () => {
  for (const name of ["core-dispatchers", "notification-dispatcher"]) {
    const job = workflow.split("  " + name + ":\n")[1].split("\n\n")[0];
    assert.match(job, /needs: configuration/);
    assert.match(job, /x-cron-secret/);
  }
});
