import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  selectedScenarios,
  trainingEmail,
  trainingId,
  trainingRoles,
  trainingScenarios,
  HACCORA_UK_PRODUCTION_REF,
  validateTrainingTarget,
} from "../scripts/training-demo-config.mjs";

test("five business formats plus franchise partner and optional sixth business", () => {
  const initial = selectedScenarios();
  assert.equal(initial.length, 6);
  assert.equal(initial.find((scenario) => scenario.id === "multi-branch").sites.length, 3);
  assert.equal(selectedScenarios("New Training Cafe").length, 7);
  assert.equal(selectedScenarios("New Training Cafe").at(-1).name, "New Training Cafe");
  assert.throws(() => selectedScenarios("x"));
  assert.throws(() => selectedScenarios("Invalid\nname"));
});

test("training identities and fixture namespaces cannot collide across businesses and roles", () => {
  const identities = trainingScenarios.flatMap((scenario) =>
    trainingRoles.map((role) => trainingEmail(scenario, role, "example.test")),
  );
  assert.equal(new Set(identities).size, 35);
  assert.equal(new Set(trainingScenarios.map((scenario) => trainingId(scenario.slot, 1))).size, 7);
  assert.throws(() => trainingId(0, 1));
  assert.throws(() => trainingId(1, 1000000));
  assert.throws(() => trainingEmail(trainingScenarios[0], "platform_owner", "example.test"));
});

test("training UI and provisioning preserve isolation and do not publish a shared code", async () => {
  const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
  const [config, seed, web] = await Promise.all([
    read("scripts/training-demo-config.mjs"),
    read("scripts/seed-training-demo.mjs"),
    read("src/lib/web-demo-role-options.ts"),
  ]);
  assert.match(config, /match\[1\] === ref/);
  assert.match(config, /code === env\.DEMO_PASSWORD/);
  assert.match(seed, /Unexpected organisation in training project/);
  assert.match(seed, /haccora_training_scenario/);
  assert.match(seed, /signInWithPassword/);
  assert.match(seed, /get_platform_overview/);
  assert.match(web, /demoRoleOptions\(/);
  assert.match(web, /!options\.length/);
  assert.doesNotMatch(web, /DEMO_TRAINING_CODE/);
});

test("training provisioning rejects the live UK project even with a false production reference", () => {
  const live = "https://" + HACCORA_UK_PRODUCTION_REF + ".supabase.co";
  const isolated = "https://abcdefghijklmnopqrst.supabase.co";
  assert.equal(validateTrainingTarget(isolated, HACCORA_UK_PRODUCTION_REF), true);
  assert.equal(validateTrainingTarget(live, HACCORA_UK_PRODUCTION_REF), false);
  assert.equal(validateTrainingTarget(live, "abcdefghijklmnopqrst"), false);
  assert.equal(validateTrainingTarget(isolated, "uvwxyzabcdefghijklmn"), false);
  assert.equal(validateTrainingTarget(isolated + "/path", HACCORA_UK_PRODUCTION_REF), false);
});
