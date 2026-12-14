import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const source = await read("src/lib/manual-asset-stock.ts");
const base = await read("src/lib/asset-workspace.ts");
const moduleUrl = (text) =>
  "data:text/javascript;base64," +
  Buffer.from(
    ts.transpileModule(text, {
      compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
    }).outputText,
  ).toString("base64");
const { emptyManualAssetStock, manualStockPayload } = await import(
  moduleUrl(source.replace('"./asset-workspace"', JSON.stringify(moduleUrl(base))))
);
const id = "ab100000-0000-4000-8000-000000000001";
const form = { ...emptyManualAssetStock, name: "Chicken", unit: "kg", target: "10" };

test("manual entry keeps expected quantity, actual quantity and recorded date distinct", () => {
  const expected = manualStockPayload(form, true, id);
  assert.equal(expected.p_target, 10);
  assert.equal(expected.p_actual, null);
  assert.equal(expected.p_expiry, null);
  const actual = manualStockPayload(
    { ...form, actual: "8", expiry: "2026-12-18", batch: "LOT-1" },
    true,
    id,
  );
  assert.equal(actual.p_actual, 8);
  assert.equal(actual.p_expiry, "2026-12-18");
  assert.equal(actual.p_batch, "LOT-1");
  const undated = manualStockPayload(
    { ...form, actual: "0", note: "Date not verified" },
    true,
    id,
  );
  assert.equal(undated.p_actual, 0);
  assert.equal(undated.p_expiry, null);
});

test("invalid quantities, unverified date combinations and missing permissions fail closed", () => {
  for (const invalid of [
    { ...form, target: "-1" },
    { ...form, actual: "-1" },
    { ...form, actual: "1" },
    { ...form, actual: "0", expiry: "2026-12-18" },
    { ...form, actual: "1", expiry: "2026-02-30" },
    { ...form, expiry: "2026-12-18" },
    { ...form, batch: "LOT-1" },
  ]) {
    assert.throws(() => manualStockPayload(invalid, true, id));
  }
  assert.throws(() =>
    manualStockPayload({ ...form, actual: "1", note: "Date not verified" }, false, id),
  );
});

test("both platforms share manual-entry validation and gate writes on an explicit capability", async () => {
  assert.equal(source, await read("mobile/lib/manual-asset-stock.ts"));
  for (const file of [
    "src/components/ManualAssetStockForm.tsx",
    "mobile/components/manual-asset-stock-form.tsx",
  ]) {
    const component = await read(file);
    assert.match(component, /useManualStockCapability/);
    assert.match(component, /manualStockPayload/);
    assert.match(component, /Add stock item manually/);
    assert.match(component, /Save product to this asset/);
  }
  const sql = await read("scripts/managed-repairs/asset-manual-stock-review.sql");
  assert.match(sql, /stock_site_access\(v_org,v_site,true\)/);
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /product already exists/);
  assert.match(sql, /public.create_asset_contents/);
  assert.match(sql, /public.record_asset_inventory_observation/);
  assert.doesNotMatch(sql, /update\s+public\.(?:stock_items|expiry_items)/i);
});
