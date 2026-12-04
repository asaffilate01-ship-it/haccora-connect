import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const source = await read("src/lib/cleaning-evidence.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  latestCleaningCompletions,
  cleaningContactMinutes,
  validCleaningNote,
  cleaningResultLabel,
} = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

test("newest cleaning outcome wins, including a later issue after a satisfactory result", () => {
  const base = { task_id: "task", notes: null, idempotency_key: null };
  const older = { ...base, id: "a", completed_at: "2026-12-02T09:00:00Z", result: "satisfactory" };
  const newer = {
    ...base,
    id: "b",
    completed_at: "2026-12-02T12:00:00Z",
    result: "issue_reported",
  };
  for (const rows of [
    [older, newer],
    [newer, older],
  ]) {
    assert.equal(latestCleaningCompletions(rows).get("task"), newer);
  }
  assert.equal(cleaningResultLabel(newer.result), "Issue reported");
  assert.throws(() => latestCleaningCompletions([{ ...newer, completed_at: "invalid" }]));
});

test("contact time and exception notes are validated without inventing completion", () => {
  assert.equal(cleaningContactMinutes("0"), 0);
  assert.equal(cleaningContactMinutes("5"), 5);
  for (const value of ["", "-1", "1.5", "1e3", "1441", "NaN"]) {
    assert.equal(cleaningContactMinutes(value), null);
  }
  assert.equal(validCleaningNote("satisfactory", ""), true);
  assert.equal(validCleaningNote("issue_reported", ""), false);
  assert.equal(validCleaningNote("recleaned", "Rewashed and disinfected"), true);
  assert.equal(validCleaningNote("satisfactory", "x".repeat(2001)), false);
});

test("both clients use selected-site evidence, UK day boundaries and confirmed results", async () => {
  assert.equal(await read("mobile/lib/cleaning-evidence.ts"), source);
  for (const path of ["src/routes/app.cleaning.tsx", "mobile/app/cleaning.tsx"]) {
    const page = await read(path);
    assert.match(page, /readEvidencePages<Task>/);
    assert.match(page, /readEvidencePages<CleaningCompletion>/);
    assert.match(page, /\.eq\("organization_id", organizationId\)/);
    assert.match(page, /\.eq\("location_id", locationId\)/);
    assert.match(page, /\.gte\("completed_at", period.start\)/);
    assert.match(page, /\.lt\("completed_at", period.end\)/);
    assert.match(page, /latestCleaningCompletions/);
    assert.match(page, /validCleaningNote\(result, note\)/);
    assert.match(page, /"recleaned"/);
    assert.match(page, /"issue_reported"/);
  }
  const web = await read("src/routes/app.cleaning.tsx");
  assert.match(web, /if \(error \|\| !data\?\.id\)/);
  const native = await read("mobile/app/cleaning.tsx");
  assert.match(native, /useFocusedEvidence\(load\)/);
  assert.match(native, /readCleaningQueue\(userId, organizationId, locationId, period\)/);
  assert.match(native, /Cleaning evidence queued/);
});
