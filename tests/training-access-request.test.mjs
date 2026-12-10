import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const helper = ts.transpileModule(await read("src/lib/training-access-request.ts"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exports = {};
new Function("exports", helper)(exports);
const { parseTrainingAccessRequest, trainingRequestPrefix } = exports;

test("request links accept only the two noncredential access types", () => {
  for (const access of ["practice", "demo"]) {
    assert.equal(parseTrainingAccessRequest(access), access);
    assert.match(trainingRequestPrefix(access), /access request/);
  }
  for (const invalid of [undefined, null, "admin", "https://example.test", ["demo"], {}]) {
    assert.equal(parseTrainingAccessRequest(invalid), undefined);
  }
  assert.equal(trainingRequestPrefix(), "");
});

test("private access requests go through the existing consent-backed enquiry pipeline", async () => {
  const contact = await read("src/routes/contact.tsx");
  const form = await read("src/components/marketing/ContactForm.tsx");
  assert.match(contact, /parseTrainingAccessRequest\(search\.access\)/);
  assert.match(form, /enquiryType: initialAccess \? "demo"/);
  assert.match(form, /message: messagePrefix \+ String/);
  assert.match(form, /maxLength=\{2000 - messagePrefix\.length\}/);
  assert.match(form, /data\?\.ok !== true/);
  assert.match(form, /No access has been granted yet/);
  assert.match(form, /consent: form\.get\("consent"\) === "on"/);
  assert.doesNotMatch(form, /signUp\(|signInWithPassword\(|createUser\(/);
});

test("practice, demo and marketing entries offer request access without transmitting credentials", async () => {
  const [practice, demo, server, home] = await Promise.all([
    read("src/lib/training-sandbox.html"),
    read("src/routes/login.tsx"),
    read("src/server.ts"),
    read("src/routes/index.tsx"),
  ]);
  assert.match(practice, /contact\?access=practice/);
  for (const source of [demo, server, home]) {
    assert.match(source, /contact\?access=demo/);
    assert.doesNotMatch(source, /contact\?access=(?:demo|practice)&/);
  }
  assert.match(practice, /Training access code/);
  assert.match(server, /HACCORA_FULL_DEMO_ENABLED === "true"/);
});
