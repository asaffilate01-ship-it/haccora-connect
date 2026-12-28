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
const { parseTrainingAccessRequest, trainingRequestPrefix, classifyTrainingEnquiry } = exports;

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
  assert.doesNotMatch(home, /contact\?access=demo/);
  for (const source of [demo, server]) {
    assert.match(source, /contact\?access=demo/);
    assert.doesNotMatch(source, /contact\?access=(?:demo|practice)&/);
  }
  assert.match(practice, /Training access code/);
  assert.match(server, /HACCORA_FULL_DEMO_ENABLED === "true"/);
});

test("access request classification never treats a general enquiry or later text as a request type", () => {
  const prefix = trainingRequestPrefix("practice");
  assert.equal(classifyTrainingEnquiry("demo", prefix + "Training our staff"), "practice");
  assert.equal(classifyTrainingEnquiry("demo", trainingRequestPrefix("demo") + "Show me"), "demo");
  assert.equal(classifyTrainingEnquiry("general", prefix + "Not a demo"), undefined);
  assert.equal(classifyTrainingEnquiry("demo", "A comment " + prefix), undefined);
  assert.equal(classifyTrainingEnquiry("demo", null), undefined);
  assert.equal(classifyTrainingEnquiry("demo", "Ordinary product walkthrough"), undefined);
  assert.equal(
    classifyTrainingEnquiry("demo", "[Full application demo access request] Historic request"),
    "demo",
  );
});

test("operator queue distinguishes training requests without adding a grant action", async () => {
  const source = await read("src/routes/platform.tsx");
  assert.match(source, /Private guided practice requests/);
  assert.match(source, /Private interactive demo requests/);
  assert.match(source, /classifyTrainingEnquiry\(item\.enquiry_type, item\.message\)/);
  assert.match(source, /do not issue, approve or revoke credentials/);
});
