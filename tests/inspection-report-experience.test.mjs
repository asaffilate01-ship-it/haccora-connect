import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const source = await read("supabase/functions/_shared/inspection-report.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { reportCoverage, reportText, wrapReportLine } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("PDF evidence text is safe for standard fonts and explicitly marks field truncation", () => {
  assert.equal(reportText("Café\nrecord"), "Cafe record");
  assert.equal(reportText("a".repeat(501)), "a".repeat(500) + " [truncated]");
});

test("PDF detail coverage distinguishes complete sections, samples and invalid counts", () => {
  assert.match(reportCoverage(250, 350), /250 of 350.*limited sample/);
  assert.match(reportCoverage(0, 0), /all 0/);
  assert.throws(() => reportCoverage(4, 3));
  assert.throws(() => reportCoverage(1, NaN));
});

test("report wrapping preserves long record identifiers and does not exceed measured width", () => {
  const fits = (value) => value.length <= 5;
  const segments = wrapReportLine("1234567890 ab cd", fits);
  assert.deepEqual(segments, ["12345", "67890", "ab cd"]);
  assert.ok(segments.every(fits));
  assert.deepEqual(wrapReportLine("", fits), [""]);
});

test("quick log filters only previously authorised tasks and provides a recoverable empty state", async () => {
  const web = await read("src/routes/app.quick-log.tsx");
  const native = await read("mobile/app/quick-log.tsx");
  assert.match(web, /const matching = visible\.filter/);
  assert.match(native, /const matching = visibleActions\.filter/);
  for (const page of [web, native]) {
    assert.match(page, /No matching tasks/);
    assert.match(page, /matching\.map/);
  }
});

test("PDF and web preview disclose the real workspace scope and limited detail coverage", async () => {
  const pdf = await read("supabase/functions/inspection-export/index.ts");
  const preview = await read("src/routes/app.inspection.tsx");
  assert.match(pdf, /Granted workspace access \(not selected-site filtered\)/);
  assert.match(pdf, /reportCoverage\(/);
  assert.match(pdf, /widthOfTextAtSize/);
  assert.match(preview, /not just the selected site/);
  assert.match(preview, /Review export/);
});
