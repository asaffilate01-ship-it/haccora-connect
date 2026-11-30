import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/training-evidence.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { trainingCanResume, trainingCertificateState } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

const record = {
  completed_at: "2026-10-01T12:00:00Z",
  verified_at: "2026-10-02T12:00:00Z",
  verified_by: "manager",
  certificate_valid_to: "2026-12-29",
};

test("completed and verified evidence cannot be reset by starting a course", () => {
  assert.equal(trainingCanResume(record), false);
  assert.equal(trainingCanResume({ ...record, verified_at: null, verified_by: null }), false);
  assert.equal(trainingCanResume({ ...record, completed_at: null, verified_by: null }), false);
  assert.equal(
    trainingCanResume({ ...record, completed_at: null, verified_at: null, verified_by: null }),
    true,
  );
});

test("certificate review distinguishes missing, expired and unverified evidence", () => {
  const state = (patch) =>
    trainingCertificateState({ ...record, ...patch }, "2026-11-29", "2026-12-29");
  assert.equal(state({}), "Renewal within 30 days");
  assert.equal(state({ certificate_valid_to: null }), "Expiry not recorded");
  assert.equal(state({ certificate_valid_to: "2026-02-30" }), "Date needs review");
  assert.equal(state({ certificate_valid_to: "2026-11-28" }), "Recorded expiry passed");
  assert.equal(state({ verified_by: null }), "Verification required");
});

test("training workflow protects completed evidence and requires confirmed writes", async () => {
  const page = await readFile(new URL("../src/routes/app.training.tsx", import.meta.url), "utf8");
  assert.match(page, /readEvidencePages<Record_>/);
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /existing && !trainingCanResume\(existing\)/);
  assert.match(page, /\.eq\("id", activeRecordId\)/);
  assert.match(page, /\.is\("completed_at", null\)/);
  assert.match(page, /\.is\("verified_at", null\)/);
  assert.match(page, /setSaved\(confirmed\)/);
  assert.match(page, /Training evidence is unavailable or incomplete/);
  assert.doesNotMatch(page, /verified_at: null/);
});
