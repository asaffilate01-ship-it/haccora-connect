import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = ts.transpileModule(read("../src/lib/purchase-order-evidence.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  PO_PAGE_SIZE,
  parsePurchaseTotal,
  validPurchaseDate,
  verifyPurchaseOrder,
  verifyPurchasePage,
  verifyPurchaseLines,
  verifyPurchaseReceipt,
  verifyReceiptLink,
  confirmsPurchaseWrite,
} = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const scope = { organizationId: "company-a", locationId: "kitchen-a" };
const order = {
  id: "order-a",
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  created_by: "user-a",
  po_number: "PO-1",
  supplier: "Supplier A",
  status: "sent",
  total_eur: 50,
  line_count: 1,
  expected_date: "2026-12-04",
  created_at: "2026-12-03T09:00:00Z",
  updated_at: "2026-12-03T10:00:00Z",
};
const line = {
  id: "line-a",
  organization_id: scope.organizationId,
  purchase_order_id: order.id,
  description: "Flour",
  quantity: 5,
  unit: "kg",
  unit_price_eur: 10,
};
const receipt = {
  id: "receipt-a",
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  supplier: "Supplier A",
  product: "Flour",
  delivery_reference: "NOTE-1",
  batch_lot: "LOT-1",
  quantity: 2,
  unit: "kg",
  status: "accepted",
  received_at: "2026-12-04T10:00:00Z",
};
const link = {
  id: "link-a",
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  purchase_order_id: order.id,
  receipt_id: receipt.id,
  linked_by: "user-a",
  linked_at: "2026-12-04T11:00:00Z",
};

test("purchase header validation distinguishes invalid amounts and calendar dates", () => {
  assert.equal(parsePurchaseTotal("0"), 0);
  assert.equal(parsePurchaseTotal("12.50"), 12.5);
  assert.equal(parsePurchaseTotal("99999999.99"), 99999999.99);
  for (const raw of ["", "-1", "1.234", "1e3", "100000000", "NaN", "Infinity"]) {
    assert.equal(parsePurchaseTotal(raw), null);
  }
  assert.equal(validPurchaseDate("2028-02-29"), true);
  assert.equal(validPurchaseDate("2026-02-29"), false);
});

test("purchase order reads reject foreign kitchens and malformed records", () => {
  assert.deepEqual(verifyPurchaseOrder(order, scope), order);
  for (const patch of [
    { location_id: null },
    { organization_id: "other" },
    { location_id: "other" },
    { status: "complete" },
    { line_count: -1 },
    { total_eur: -1 },
    { expected_date: "2026-02-30" },
  ]) {
    assert.throws(() => verifyPurchaseOrder({ ...order, ...patch }, scope));
  }
});

test("page totals and filter identities must agree before display", () => {
  const rows = Array.from({ length: PO_PAGE_SIZE }, (_, i) => ({ ...order, id: String(i) }));
  assert.equal(verifyPurchasePage(rows, PO_PAGE_SIZE + 1, scope, 0, "sent").length, PO_PAGE_SIZE);
  assert.equal(verifyPurchasePage([order], PO_PAGE_SIZE + 1, scope, 1, "all").length, 1);
  assert.throws(() => verifyPurchasePage(rows.slice(1), PO_PAGE_SIZE + 1, scope, 0, "all"));
  assert.throws(() => verifyPurchasePage([order, order], 2, scope, 0, "all"));
  assert.throws(() => verifyPurchasePage([order], 1, scope, 0, "draft"));
});

test("line evidence is scoped to its parent order and complete returned count", () => {
  assert.deepEqual(verifyPurchaseLines([line], 1, order), [line]);
  assert.throws(() => verifyPurchaseLines([line], 2, order));
  assert.throws(() => verifyPurchaseLines([line, line], 2, order));
  assert.throws(() => verifyPurchaseLines([{ ...line, purchase_order_id: "other" }], 1, order));
  assert.throws(() => verifyPurchaseLines([{ ...line, quantity: 0 }], 1, order));
});

test("receipt associations preserve rejection or partial evidence without claiming fulfilment", () => {
  for (const status of ["accepted", "partial", "rejected"]) {
    assert.equal(verifyPurchaseReceipt({ ...receipt, status }, order).status, status);
  }
  for (const patch of [
    { location_id: "other" },
    { supplier: "Supplier B" },
    { delivery_reference: null },
    { received_at: "2026-12-02T10:00:00Z" },
    { quantity: -1 },
  ]) {
    assert.throws(() => verifyPurchaseReceipt({ ...receipt, ...patch }, order));
  }
});

test("receipt link and header write confirmation bind the exact record and scope", () => {
  assert.deepEqual(verifyReceiptLink(link, order, receipt.id), link);
  assert.throws(() => verifyReceiptLink({ ...link, receipt_id: "other" }, order, receipt.id));
  assert.throws(() => verifyReceiptLink({ ...link, location_id: "other" }, order));
  assert.equal(confirmsPurchaseWrite(order, order), true);
  assert.equal(confirmsPurchaseWrite({ ...order, status: "received" }, order), false);
  assert.equal(confirmsPurchaseWrite(null, order), false);
});

test("purchasing uses scoped reads, reviewed linking and no blind fulfilment or deletion", () => {
  const page = read("../src/routes/app.purchasing.tsx");
  const view = read("../src/components/PurchaseOrderReview.tsx");
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /\.eq\("location_id", locationId\)/);
  assert.match(page, /\.eq\("updated_at", order.updated_at\)/);
  assert.match(page, /purchasing.approvePO/);
  assert.match(page, /purchasing.receive/);
  assert.doesNotMatch(page, /\.delete\(/);
  assert.doesNotMatch(page, /\.update\(\{ status: "received"/);
  assert.match(view, /\.rpc\("link_purchase_order_receipt"/);
  assert.match(view, /p_confirm: true/);
  assert.match(view, /verifyReceiptLink\(result.data, order, receipt.id\)/);
  assert.doesNotMatch(view, /\.insert\(|\.update\(|\.delete\(/);
});
