import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const source = await read("src/lib/asset-evidence-display.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { assetEvidenceLocation, assetEvidenceTime } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("asset evidence uses UK operational time including daylight saving", async () => {
  assert.equal(await read("mobile/lib/asset-evidence-display.ts"), source);
  assert.match(assetEvidenceTime("2026-07-01T23:30:00Z"), /02\/07\/2026.*00:30/);
  assert.equal(assetEvidenceTime("invalid"), "Time unavailable");
});

test("missing or invalid device GPS never becomes verified zero-metre accuracy", () => {
  assert.match(assetEvidenceLocation(51.5, -0.1, null), /accuracy unavailable/);
  assert.match(assetEvidenceLocation(51.5, -0.1, 0), /accuracy unavailable/);
  assert.match(assetEvidenceLocation(51.5, -0.1, 2.1), /±3m/);
  assert.match(assetEvidenceLocation(99, -0.1, 4), /not available/);
  assert.match(assetEvidenceLocation(null, null, null), /not available/);
});

test("scanners lock duplicate callbacks and record client time before optional GPS", async () => {
  const web = await read("src/routes/app.assets.scan.tsx");
  const native = await read("mobile/app/scan-asset.tsx");
  for (const page of [web, native]) {
    assert.match(page, /const registrationLock = useRef\(false\)/);
    assert.match(page, /const \[shareLocation, setShareLocation\] = useState\(false\)/);
    assert.match(page, /p_client_scanned_at: clientScannedAt/);
    assert.match(page, /if \(registrationLock.current\) return/);
  }
  assert.match(web, /shareLocation \? await currentPosition\(\)/);
  assert.match(native, /shareLocation\s*\? await Location.requestForegroundPermissionsAsync/);
});

test("asset timelines disclose their recent-record limits", async () => {
  for (const path of ["src/routes/app.assets.$assetId.tsx", "mobile/app/assets/[assetId].tsx"]) {
    const page = await read(path);
    assert.match(page, /Recent equipment history/);
    assert.match(page, /Up to 250 recent records/);
    assert.match(page, /assetEvidenceLocation/);
  }
});
