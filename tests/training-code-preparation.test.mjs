import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const helperSource = await read("src/lib/training-code-preparation.ts");
const compiled = ts.transpileModule(helperSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exports = {};
new Function("exports", compiled)(exports);
const { prepareTrainingCode } = exports;

test("local practice preparation returns digest-only guarded SQL and a strong random code", async () => {
  const a = await prepareTrainingCode("practice", webcrypto);
  const b = await prepareTrainingCode("practice", webcrypto);
  assert.match(a.code, /^[a-f0-9]{64}$/);
  assert.notEqual(a.code, b.code);
  assert.ok(a.sql.includes(createHash("sha256").update(a.code).digest("hex")));
  assert.ok(!a.sql.includes(a.code));
  assert.match(a.sql, /generation = gen_random_uuid\(\)/);
  assert.match(a.sql, /NOT EXISTS[\s\S]*expires_at > now\(\)/);
  assert.match(a.sql, /RETURNING singleton/);
});

test("full demo preparation never produces a practice database mutation", async () => {
  const a = await prepareTrainingCode("demo", webcrypto);
  assert.match(a.code, /^[a-f0-9]{64}$/);
  assert.equal(a.sql, null);
  await assert.rejects(prepareTrainingCode("production", webcrypto), /Unknown training code kind/);
});

test("owner code preparation is local-only and excluded from the dedicated demo", async () => {
  const panel = await read("src/components/platform/TrainingCodePreparation.tsx");
  const platform = await read("src/routes/platform.tsx");
  assert.match(platform, /activeSection === "sales" && owner && !onDedicatedTrainingHost\(\)/);
  assert.match(platform, /mfaLevel === "aal2" \? \(\s*<TrainingCodePreparation/);
  assert.match(panel, /window\.location\.origin !== OWNER_ORIGIN/);
  assert.match(panel, /!window\.isSecureContext/);
  assert.match(panel, /Candidate code prepared — not active/);
  assert.match(panel, /setPrepared\(null\)/);
  assert.doesNotMatch(panel + helperSource, /fetch\(|localStorage|sessionStorage|console\.log/);
});
