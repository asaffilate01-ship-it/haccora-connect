import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../mobile/lib/training-access.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createNativeTrainingVault, matchesNativeTrainingIdentity } = await import(
  "data:text/javascript;base64," + Buffer.from(js).toString("base64")
);

test("native training code needs an explicit matching account switch and expires", () => {
  let time = 1000;
  const vault = createNativeTrainingVault(() => time);
  const code = "fictional-code-only-for-test";
  vault.remember(code, "actor-a");
  assert.equal(vault.take(), null);
  assert.equal(vault.permitSwitch("wrong"), false);
  assert.equal(vault.available(), false);
  vault.remember(code, "actor-a");
  assert.equal(vault.permitSwitch("actor-a"), true);
  assert.equal(vault.take(), code);
  assert.equal(vault.take(), null);
  time += 10 * 60 * 1000;
  vault.remember(code, "actor-b");
  assert.equal(vault.permitSwitch("actor-b"), true);
  time += 5 * 60 * 1000;
  assert.equal(vault.take(), null);
});

test("native role switching verifies server-owned seeded identity metadata", () => {
  const role = { id: "dark-kitchen:staff", email: "fictional@example.test", training: true };
  const user = {
    email: role.email,
    app_metadata: {
      haccora_demo_seed: true,
      haccora_training_scenario: "dark-kitchen",
      haccora_training_role: "staff",
    },
  };
  assert.equal(matchesNativeTrainingIdentity(role, user), true);
  assert.equal(matchesNativeTrainingIdentity({ ...role, training: false }, user), false);
  assert.equal(matchesNativeTrainingIdentity(role, { ...user, app_metadata: {} }), false);
  assert.equal(matchesNativeTrainingIdentity({ ...role, id: "dark-kitchen:owner" }, user), false);
});

test("native login formatter diagnostic", async () => {
  const prettier = await import("prettier");
  const path = "mobile/app/login.tsx";
  const source = await readFile(path, "utf8");
  const formatted = await prettier.format(source, {
    ...(await prettier.resolveConfig(path)),
    filepath: path,
  });
  if (formatted !== source) {
    console.log("FORMAT_EXPECTED_START\n" + formatted + "FORMAT_EXPECTED_END");
    assert.fail("Apply the exact formatter output");
  }
});
