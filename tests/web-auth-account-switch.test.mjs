import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const source = await read("src/lib/auth-request-guard.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { createAuthRequestGuard } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("newer session and sign-out invalidate older asynchronous account loads", async () => {
  const guard = createAuthRequestGuard();
  const older = guard.begin();
  let resolve;
  const slow = new Promise((done) => {
    resolve = done;
  });
  let displayed = "old";
  const completion = slow.then((account) => {
    if (guard.isCurrent(older)) displayed = account;
  });
  const current = guard.begin();
  assert.equal(guard.isCurrent(current), true);
  displayed = "new";
  resolve("stale");
  await completion;
  assert.equal(displayed, "new");
  guard.begin();
  assert.equal(guard.isCurrent(current), false);
});

test("web account changes use the request guard and local sign-out", async () => {
  const auth = await read("src/lib/auth.tsx");
  assert.match(auth, /requests.current.isCurrent\(version\)/);
  assert.match(auth, /currentActor.current === actor/);
  assert.match(auth, /supabase.auth.signOut\(\{ scope: "local" \}\)/);
  assert.match(auth, /if \(error\) throw error/);
});

test("training status is limited to guarded identities and links to real sign-out", async () => {
  const shell = await read("src/routes/app.tsx");
  const login = await read("src/routes/login.tsx");
  assert.match(shell, /getWebDemoRoleOptions\(\).find/);
  assert.match(shell, /option.training && option.email === user\?\.email.toLowerCase\(\)/);
  assert.match(shell, /Switch demo role or business/);
  assert.match(login, /mode === "signin" && !selectedDemo\?\.training/);
});
