import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import vm from "node:vm";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const scenarios = JSON.parse(await read("mobile/lib/training-scenarios.json"));
const load = (source, require, env = {}) => {
  const exports = {};
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  vm.runInNewContext(js, { exports, require, URL, process: { env } });
  return exports;
};
const guard = load(await read("mobile/lib/demo-role-selection.ts"), () => ({}));
const selector = await read("mobile/lib/native-demo-role-options.ts");
const env = {
  EXPO_PUBLIC_DEMO_ROLE_SELECTION: "true",
  EXPO_PUBLIC_WEB_APP_URL: "https://demo.example.test",
  EXPO_PUBLIC_DEMO_APP_ORIGIN: "https://demo.example.test",
  EXPO_PUBLIC_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  EXPO_PUBLIC_DEMO_SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  EXPO_PUBLIC_DEMO_PRODUCTION_PROJECT_REF: "uvwxyzabcdefghijklmn",
  EXPO_PUBLIC_DEMO_EMAIL_DOMAIN: "training.example.test",
  EXPO_PUBLIC_DEMO_TRAINING_ENABLED: "true",
};
const options = (overrides = {}) =>
  load(selector, (path) => (path === "./demo-role-selection" ? guard : scenarios), {
    ...env,
    ...overrides,
  }).getNativeDemoRoleOptions();

test("native training choices use separate identities for all business and role combinations", () => {
  const roles = options();
  assert.equal(roles.length, 30);
  assert.equal(new Set(roles.map((role) => role.email)).size, 30);
  assert.equal(new Set(roles.map((role) => role.group)).size, 6);
  assert.ok(roles.every((role) => role.training && !role.platform && !("password" in role)));
  assert.ok(roles.some((role) => role.email === "training-food-cart-staff@training.example.test"));
  assert.equal(options({ EXPO_PUBLIC_DEMO_TRAINING_CUSTOM: "true" }).length, 35);
});

test("training role expansion preserves the original production backend and host guard", () => {
  assert.equal(options({ EXPO_PUBLIC_DEMO_ROLE_SELECTION: "false" }).length, 0);
  assert.equal(
    options({ EXPO_PUBLIC_DEMO_PRODUCTION_PROJECT_REF: "abcdefghijklmnopqrst" }).length,
    0,
  );
  assert.equal(options({ EXPO_PUBLIC_WEB_APP_URL: "https://app.haccora.co.uk" }).length, 0);
  assert.equal(options({ EXPO_PUBLIC_DEMO_TRAINING_ENABLED: "false" }).length, 6);
});

test("native training selector clears credentials on business and role changes", async () => {
  const login = await read("mobile/app/login.tsx");
  assert.match(
    login,
    /setBusiness\(group\);\s*setDemoRole\(""\);\s*setEmail\(""\);\s*setPassword\(""\)/,
  );
  assert.match(login, /setEmail\(role.email\);\s*setPassword\(""\)/);
  assert.match(login, /visibleRoles\.map/);
  assert.match(login, /supabase\.auth\.signInWithPassword/);
});
