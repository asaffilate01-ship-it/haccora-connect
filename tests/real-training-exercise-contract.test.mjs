import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("protected real training exercise verifies actual roles, isolation and persistent workflow", async () => {
  const [source, workflow] = await Promise.all([
    read("scripts/exercise-training-supply-chain.mjs"),
    read(".github/workflows/training-demo-provision.yml"),
  ]);
  assert.match(source, /trainingEnvironment\(\)/);
  assert.match(source, /HACCORA_FICTIONAL_RECORDS_ONLY/);
  assert.match(source, /createClient\(url, publishableKey/);
  assert.match(source, /app_metadata\?\.haccora_demo_seed === true/);
  assert.match(source, /context\.location_id === trainingId/);
  assert.match(source, /signIn\(scenario, "staff"\)/);
  assert.match(source, /signIn\(scenario, "chef"\)/);
  assert.match(source, /receiver.permissions.includes\("purchasing.receive"\)/);
  assert.match(source, /signIn\(scenario, "inspector"\)/);
  assert.match(source, /signIn\(foreignScenario, "owner"\)/);
  assert.match(source, /link\.id === repeatedLink\.id/);
  assert.match(source, /movement\.id === repeatedMovement\.id/);
  assert.match(source, /Number\(persisted\.qty\) === 12/);
  assert.match(source, /foreign\.length === 0/);
  assert.doesNotMatch(source, /serviceKey|auth\.admin|\.delete\(/);
  assert.match(workflow, /environment: training/);
  assert.match(workflow, /if: inputs\.mode == 'exercise'/);
  assert.ok(
    workflow.indexOf("npm run demo:training:verify") <
      workflow.indexOf("node scripts/exercise-training-supply-chain.mjs"),
  );
});
