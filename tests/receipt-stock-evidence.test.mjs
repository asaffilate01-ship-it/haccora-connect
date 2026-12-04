import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = ts.transpileModule(read("../src/lib/receipt-stock-evidence.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { receiptPostingIssue, matchingStockCandidates, verifyReceiptMovement } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
const today = "2026-12-03";
const receipt = {
  id: "receipt-a",
  organization_id: "company-a",
  location_id: "site-a",
  stock_posting_eligible: true,
  status: "accepted",
  product: "Flour",
  supplier: "Supplier A",
  delivery_reference: "NOTE-1",
  batch_lot: "LOT-1",
  quantity: 2.5,
  unit: "kg",
  use_by: today,
  received_at: "2026-12-03T09:00:00Z",
  packaging_ok: true,
  condition_ok: true,
  allergen_label_ok: true,
  temp_ok: true,
  delivery_temp_c: 5,
};
const item = {
  id: "item-a",
  organization_id: receipt.organization_id,
  location_id: receipt.location_id,
  name: "Flour",
  supplier: "Supplier A",
  unit: "kg",
  qty: 5,
  updated_at: "2026-12-03T09:00:00Z",
};
const movement = {
  id: "movement-a",
  organization_id: receipt.organization_id,
  location_id: receipt.location_id,
  stock_item_id: item.id,
  movement_type: "receipt",
  reference_table: "goods_in_logs",
  reference_id: receipt.id,
  quantity: 2.5,
  balance_before: 5,
  balance_after: 7.5,
  unit_snapshot: "kg",
  recorded_by: "actor-a",
  recorded_at: "2026-12-03T09:05:00Z",
};

test("only eligible, accepted and fully checked receipts can be posted", () => {
  assert.equal(receiptPostingIssue(receipt, today), null);
  for (const patch of [
    { stock_posting_eligible: undefined },
    { stock_posting_eligible: false },
    { status: "partial" },
    { status: "rejected" },
    { condition_ok: null },
    { packaging_ok: false },
    { allergen_label_ok: false },
    { delivery_temp_c: 9 },
    { temp_ok: false },
    { use_by: "2026-12-02" },
    { quantity: 0 },
    { quantity: 2.345 },
    { quantity: null },
    { unit: "" },
    { batch_lot: null },
    { delivery_reference: "" },
  ]) {
    assert.ok(receiptPostingIssue({ ...receipt, ...patch }, today));
  }
});

test("stock selection matches product, supplier and unit without unit conversion", () => {
  assert.deepEqual(matchingStockCandidates([item], 1, receipt), [item]);
  for (const patch of [
    { name: "Sugar" },
    { unit: "g" },
    { supplier: "Other supplier" },
    { qty: -1 },
    { qty: 99999999 },
  ]) {
    assert.deepEqual(matchingStockCandidates([{ ...item, ...patch }], 1, receipt), []);
  }
  assert.equal(
    matchingStockCandidates([{ ...item, name: " flour ", unit: "KG" }], 1, receipt).length,
    1,
  );
});

test("candidate counts and identities fail closed", () => {
  assert.throws(() => matchingStockCandidates([item], 2, receipt));
  assert.throws(() => matchingStockCandidates([item, item], 2, receipt));
  assert.throws(() => matchingStockCandidates([{ ...item, location_id: "other" }], 1, receipt));
  assert.throws(() => matchingStockCandidates([{ ...item, organization_id: "other" }], 1, receipt));
});

test("movement confirmation binds immutable source, stock item, quantity and balances", () => {
  assert.equal(verifyReceiptMovement(movement, receipt, item.id).balance_after, 7.5);
  for (const patch of [
    { reference_id: "other" },
    { reference_table: "stock_items" },
    { movement_type: "adjustment" },
    { organization_id: "other" },
    { location_id: "other" },
    { stock_item_id: "other" },
    { quantity: 3 },
    { balance_after: 8 },
    { balance_before: null },
    { unit_snapshot: "g" },
    { recorded_at: "invalid" },
  ]) {
    assert.throws(() => verifyReceiptMovement({ ...movement, ...patch }, receipt, item.id));
  }
});

test("goods-in posting is a reviewed RPC and not a client-side balance mutation", () => {
  const component = read("../src/components/ReceiptStockPosting.tsx");
  const page = read("../src/routes/app.goodsin.tsx");
  assert.match(component, /\.rpc\("post_goods_in_to_stock"/);
  assert.match(component, /p_expected_updated_at: item.updated_at/);
  assert.match(component, /p_confirm_unposted: true/);
  assert.match(component, /!confirmed/);
  assert.match(component, /verifyReceiptMovement\(result.data, receipt, item.id\)/);
  assert.doesNotMatch(component, /\.update\(|\.insert\(|\.delete\(/);
  assert.match(page, /<ReceiptStockPosting/);
});
