import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { trainingId } from "../scripts/training-demo-config.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
test("additional-business setup is bound to the seeded sixth workspace and owner", async () => {
  const source = await read("src/components/AdditionalTrainingBusinessSetup.tsx");
  assert.ok(source.includes(trainingId(7, 1)));
  assert.ok(source.includes(trainingId(7, 100)));
  assert.match(source, /option.id === "new-business:owner"/);
  assert.match(source, /user.organizationId !== ADDITIONAL_TRAINING_ORG/);
  assert.match(source, /app_metadata\?\.haccora_training_role !== "owner"/);
  assert.match(source, /\.eq\("slug", "training-new-business"\)/);
  assert.match(source, /p_location_id: ADDITIONAL_TRAINING_SITE/);
  assert.match(source, /p_action: "rename"/);
  assert.match(source, /result.data\?\.id !== ADDITIONAL_TRAINING_ORG/);
  assert.match(source, /Changes\s+are shared with the current training cohort/);
  assert.doesNotMatch(source, /service_role|platform_operators|auth\.admin/);
});
