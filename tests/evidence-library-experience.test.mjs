import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const source = await read("src/lib/evidence-library.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { evidenceRows, filterEvidenceMedia, evidenceCoverage } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("web and native evidence libraries use the same bounded evidence rules", async () => {
  assert.equal(await read("mobile/lib/evidence-library.ts"), source);
  assert.deepEqual(evidenceRows({ data: [], count: 0, error: null }), { rows: [], total: 0 });
  for (const result of [
    { data: null, count: 0, error: null },
    { data: [], count: null, error: null },
    { data: [], count: 0, error: { message: "failed" } },
    { data: [{}], count: 0, error: null },
  ]) {
    assert.throws(() => evidenceRows(result));
  }
  assert.match(evidenceCoverage(30, 40), /30 of 40.*recent sample/);
});

test("media filtering selects existing permitted records without inventing evidence", () => {
  const rows = [{ media_type: "image" }, { media_type: "video" }, { media_type: "audio" }];
  assert.deepEqual(filterEvidenceMedia(rows, "video"), [rows[1]]);
  assert.deepEqual(filterEvidenceMedia(rows, "audio"), [rows[2]]);
  assert.equal(filterEvidenceMedia(rows, "all").length, 3);
  assert.equal(filterEvidenceMedia([], "image").length, 0);
});

test("library pages expose failure and preserve protected download and read-only controls", async () => {
  for (const path of ["src/routes/app.documents.tsx", "mobile/app/documents.tsx"]) {
    const page = await read(path);
    assert.match(page, /Retry evidence loading/);
    assert.match(page, /Inspector access is read-only/);
    assert.match(page, /filterEvidenceMedia/);
    assert.match(page, /get_document_scan_status/);
    assert.match(page, /assetEvidenceTime/);
    assert.match(page, /assetEvidenceLocation/);
  }
  assert.match(await read("src/routes/app.documents.tsx"), /request !== requestId.current/);
  assert.match(await read("mobile/app/documents.tsx"), /useFocusedEvidence\(load\)/);
});
