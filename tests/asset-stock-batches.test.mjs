import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const web = readFileSync("src/lib/asset-stock-batches.ts", "utf8");
const native = readFileSync("mobile/lib/asset-stock-batches.ts", "utf8");
const { outputText } = ts.transpileModule(web, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { stockBatchPayload, decodeStockBatches } = await import(
  "data:text/javascript;base64," + Buffer.from(outputText).toString("base64")
);
const asset = "ae400000-0000-4000-8000-000000000001";
const link = "ae500000-0000-4000-8000-000000000001";
const request = "ae600000-0000-4000-8000-000000000001";
const expiry = "ae700000-0000-4000-8000-000000000001";
const workspace = {
  assetId: asset,
  canManage: true,
  links: [{ id: link, kind: "expected", unit: "litres", active: true, name: "Milk" }],
};
const form = { expected: link, quantity: "2.50", batch: " LOT-A ", expiry: "2026-12-22" };
const row = {
  id: request,
  stock_item_id: link,
  expiry_item_id: expiry,
  product_name: "Milk",
  unit_snapshot: "litres",
  quantity: 2.5,
  batch_code: "LOT-A",
  expires_on: form.expiry,
  created_at: "2026-12-16T12:00:00Z",
  linked: true,
};
const good = { assetId: asset, canCreate: true, rows: [row] };
test("client parity and exact product-linked payload", () => {
  assert.equal(web, native);
  assert.deepEqual(stockBatchPayload(form, workspace, request), {
    p_expected_link: link,
    p_quantity: 2.5,
    p_expiry: form.expiry,
    p_batch: "LOT-A",
    p_request: request,
  });
});
test("reject nonexistent or inactive assignment and denied role", () => {
  assert.throws(() => stockBatchPayload({ ...form, expected: request }, workspace, request));
  for (const patch of [{ kind: "contents" }, { active: false }, { unit: null }])
    assert.throws(() =>
      stockBatchPayload(
        form,
        { ...workspace, links: [{ ...workspace.links[0], ...patch }] },
        request,
      ),
    );
  assert.throws(() => stockBatchPayload(form, { ...workspace, canManage: false }, request));
});
test("reject invalid recorded quantities, lot, date and request", () => {
  for (const quantity of ["", "0", "-1", "2.345", "1e3", "Infinity", "100000000", "2,5"])
    assert.throws(() => stockBatchPayload({ ...form, quantity }, workspace, request));
  for (const expiry of ["2026-02-30", "2026-2-10", "2200-01-01", "not a date"])
    assert.throws(() => stockBatchPayload({ ...form, expiry }, workspace, request));
  assert.throws(() => stockBatchPayload({ ...form, batch: " " }, workspace, request));
  assert.throws(() => stockBatchPayload(form, workspace, "wrong"));
});
test("fail closed on malformed, duplicate or foreign evidence", () => {
  assert.deepEqual(decodeStockBatches(good, asset), good);
  for (const value of [
    null,
    { ...good, assetId: request },
    { ...good, canCreate: "true" },
    { ...good, rows: [row, row] },
    { ...good, rows: [row, { ...row, id: expiry }] },
    ...["quantity", "expires_on", "linked", "stock_item_id"].map((field) => ({
      ...good,
      rows: [{ ...row, [field]: "bad" }],
    })),
  ])
    assert.throws(() => decodeStockBatches(value, asset));
  assert.equal(
    decodeStockBatches({ ...good, canCreate: false, rows: [{ ...row, linked: false }] }, asset)
      .rows[0].linked,
    false,
  );
});
test("managed SQL and positive server capability are explicit", () => {
  const sql = readFileSync("scripts/managed-repairs/asset-stock-batches-review.sql", "utf8");
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /security invoker/i);
  assert.match(sql, /pg_advisory_xact_lock/i);
  assert.match(sql, /unique \(asset_id,stock_item_id,batch_code,expires_on\)/i);
  assert.doesNotMatch(sql, /update public\.stock_items/i);
  for (const path of [
    "src/lib/use-asset-stock-batches.ts",
    "mobile/lib/use-asset-stock-batches.ts",
  ]) {
    const hook = readFileSync(path, "utf8");
    assert.match(hook, /!data\?\.canCreate/);
    assert.match(hook, /result\.data !== payload\.p_request/);
  }
  assert.match(
    readFileSync(".github/workflows/asset-workspace-review.yml", "utf8"),
    /asset-stock-batches-acceptance\.sql/,
  );
});
