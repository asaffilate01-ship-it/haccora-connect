import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("private hosted practice acceptance is protected and cannot run automatically from a PR", async () => {
  const workflow = await readFile(
    new URL("../.github/workflows/hosted-practice-acceptance.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /on:\n  workflow_dispatch:\n/);
  assert.doesNotMatch(workflow, /pull_request|schedule:|push:/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /environment: production/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /EXPECTED_RELEASE_SHA: \$\{\{ github\.sha \}\}/);
  assert.match(workflow, /secrets\.HACCORA_HOSTED_TRAINING_CODE/);
  assert.match(workflow, /node scripts\/check-hosted-training\.mjs/);
  assert.match(workflow, /path: release-evidence\/hosted-training-acceptance\.json/);
  assert.doesNotMatch(workflow, /SUPABASE_SERVICE_ROLE_KEY|CRON_SECRET|operations-dispatch/);
});
