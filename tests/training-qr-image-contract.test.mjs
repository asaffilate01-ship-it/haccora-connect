import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../src/lib/training-sandbox.js", import.meta.url), "utf8");
const scanner = source.slice(
  source.indexOf("  async function decodeQrImage("),
  source.indexOf('  byId("generate-label").addEventListener'),
);

test("training image scans decode pixels locally, with bounded canvas dimensions and a quiet zone", () => {
  assert.match(scanner, /await image\.decode\(\)/);
  assert.match(scanner, /width \* height > 24000000/);
  assert.match(scanner, /2400 \/ Math\.max\(width, height\)/);
  assert.match(scanner, /ctx\.fillStyle = "#fff"/);
  assert.match(scanner, /reader\.decodeFromCanvas\(canvas\)/);
  assert.match(scanner, /canvas\.width = 0/);
  assert.match(scanner, /URL\.revokeObjectURL\(url\)/);
  assert.doesNotMatch(scanner, /fetch\(|\.toDataURL\(/);
});

test("image scans are discarded when the session, workspace, revision or scan generation changes", () => {
  assert.match(scanner, /stopScanner\(\)/);
  assert.match(scanner, /generation === scanGeneration/);
  assert.match(scanner, /assetScope\(\) === scope/);
  assert.match(scanner, /data\.revision === revision/);
  assert.match(scanner, /if \(current\(\)\) await logScan\(result\.getText\(\), "image"\)/);
});
