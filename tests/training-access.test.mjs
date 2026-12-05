import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const source = await read("src/lib/training-access.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createTrainingAccessVault, onDedicatedTrainingHost } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("tab code expires without extending its lifetime on each role change", () => {
  let time = 100;
  const access = createTrainingAccessVault(() => time);
  access.remember("test-only-access-phrase");
  assert.equal(access.read(), "test-only-access-phrase");
  time += 14 * 60 * 1000;
  access.remember("test-only-access-phrase");
  time += 60 * 1000;
  assert.equal(access.read(), null);
  access.remember("test-only-access-phrase");
  access.clear();
  assert.equal(access.read(), null);
  access.remember("short");
  assert.equal(access.read(), null);
  assert.equal(onDedicatedTrainingHost(), false);
  assert.doesNotMatch(source, /localStorage|sessionStorage|document\.cookie/);
});

test("only real seeded tenant identities may retain a demo code", async () => {
  const [login, auth, shell] = await Promise.all([
    read("src/routes/login.tsx"),
    read("src/lib/auth.tsx"),
    read("src/routes/app.tsx"),
  ]);
  assert.match(login, /selectedDemo\?\.training && !selectedDemo.platform/);
  assert.match(login, /supabase.auth.getUser\(\)/);
  assert.match(login, /app_metadata\?\.haccora_training_scenario === scenario/);
  assert.match(login, /app_metadata\?\.haccora_training_role === role/);
  assert.match(auth, /!onDedicatedTrainingHost\(\) \|\| !identity/);
  assert.match(auth, /if \(!trainingSwitch.current\) clearTrainingAccessCode\(\)/);
  assert.match(shell, /await switchTrainingAccount\(\)/);
  assert.match(shell, /queryClient.clear\(\)/);
});
