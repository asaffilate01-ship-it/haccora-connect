import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const scenarios = await read("shared/uk-demo-scenarios.json");
const model = (await read("src/lib/training-sandbox-model.ts")).replace(
  'import scenarios from "../../shared/uk-demo-scenarios.json";',
  "const scenarios = " + scenarios + ";",
);
const code = ts.transpileModule(model, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { initialSandboxState, applySandboxAction, sandboxSnapshot } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("a fresh practice session includes five business types and a franchise partner", () => {
  const state = initialSandboxState();
  assert.equal(state.businesses.length, 6);
  assert.ok(state.businesses.some((item) => item.id === "multi-branch" && item.sites.length === 3));
  assert.equal(sandboxSnapshot(state).roles.length, 8);
  const next = applySandboxAction(state, {
    action: "add-business",
    name: "Practice cafe",
    site: "Kitchen",
  });
  assert.equal(next.businesses.length, 7);
  assert.equal(next.business, "new-business");
  assert.equal(
    applySandboxAction(next, { action: "add-business", name: "Other", site: "Kitchen" }),
    null,
  );
  assert.equal(sandboxSnapshot(next).records.length, 0);
  assert.equal(initialSandboxState().businesses.length, 6);
});

test("record writes are scoped to the current fictional business, site and role", () => {
  const state = initialSandboxState();
  const input = {
    action: "record",
    module: "checks",
    title: "Opening check",
    result: "recorded",
    note: "Practice only",
  };
  const next = applySandboxAction(state, input);
  assert.equal(next.records.length, state.records.length + 1);
  assert.equal(next.records.at(-1).business, state.business);
  const inspector = applySandboxAction(next, {
    action: "switch",
    business: next.business,
    site: next.site,
    role: "inspector",
  });
  assert.equal(applySandboxAction(inspector, input), null);
  const auditor = { ...next, role: "platform_auditor" };
  assert.equal(applySandboxAction(auditor, { ...input, module: "billing" }), null);
  assert.equal(
    applySandboxAction(next, { action: "switch", business: "real", site: "Other", role: "owner" }),
    null,
  );
});

test("the sandbox never calls production tables or grants real auth roles", async () => {
  const service = await read("src/lib/training-sandbox.server.ts");
  const server = await read("src/server.ts");
  assert.match(service, /__Host-haccora-training/);
  assert.match(service, /Secure; HttpOnly; SameSite=Strict/);
  assert.match(service, /request.headers.get\("Origin"\) !== url.origin/);
  assert.match(service, /\.eq\("generation", generation\)/);
  assert.match(service, /\.eq\("revision", result.data.revision\)/);
  assert.match(service, /input.revision !== result.data.revision/);
  assert.match(server, /!isTrainingSandboxOrigin\(url.origin\)/);
  assert.doesNotMatch(service, /auth\.admin|platform_operators|organization_memberships|\.rpc\(/);
  assert.ok(
    server.indexOf("await handleTrainingSandbox(request)") <
      server.indexOf("await getServerEntry()"),
  );
  const browser = await read("src/lib/training-sandbox.js");
  assert.doesNotMatch(browser, /innerHTML|localStorage|sessionStorage/);
  new Function(browser);
});
