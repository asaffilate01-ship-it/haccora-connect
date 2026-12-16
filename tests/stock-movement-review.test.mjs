import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = ts.transpileModule(read("../src/lib/stock-movement-review.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  verifyMovement,
  verifyMovementPage,
  receiptSources,
  compareRecordedBalance,
  reviewVisibleMovementContinuity,
} = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const scope = { organizationId: "company-a", locationId: "kitchen-a" };
const window = { start: "2026-12-01T00:00:00Z", end: "2026-12-05T00:00:00Z" };
const movement = {
  id: "movement-a",
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  stock_item_id: "item-a",
  movement_type: "receipt",
  quantity: 2.5,
  balance_before: 5,
  balance_after: 7.5,
  unit_snapshot: "kg",
  recorded_at: "2026-12-04T09:00:00Z",
  recorded_by: "user-a",
  reference_table: "goods_in_logs",
  reference_id: "receipt-a",
};
const adjustment = {
  ...movement,
  id: "adjustment-a",
  movement_type: "adjustment",
  quantity: -1.25,
  balance_before: 7.5,
  balance_after: 6.25,
  reference_table: "stock_items",
  reference_id: movement.stock_item_id,
};
const legacy = {
  ...movement,
  balance_before: null,
  balance_after: null,
  unit_snapshot: null,
};
const stock = {
  id: movement.stock_item_id,
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  qty: 7.5,
  unit: "kg",
};
const receipt = {
  id: movement.reference_id,
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  product: "Flour",
  supplier: "Supplier A",
  delivery_reference: "NOTE-1",
  batch_lot: "LOT-1",
  quantity: 2.5,
  unit: "kg",
  status: "accepted",
};

test("new receipts and adjustments reconcile exact hundredths including signed reductions", () => {
  assert.deepEqual(verifyMovement(movement, scope), movement);
  assert.deepEqual(verifyMovement(adjustment, scope), adjustment);
  assert.doesNotThrow(() =>
    verifyMovement({ ...movement, balance_before: 0.1, balance_after: 0.3, quantity: 0.2 }, scope),
  );
  assert.doesNotThrow(() =>
    verifyMovement(
      { ...movement, balance_before: 99999999.97, balance_after: 99999999.99, quantity: 0.02 },
      scope,
    ),
  );
});

test("malformed or foreign movement evidence cannot pass", () => {
  for (const patch of [
    { organization_id: "other" },
    { location_id: "other" },
    { location_id: null },
    { movement_type: "unknown" },
    { quantity: 0 },
    { quantity: NaN },
    { quantity: 2.51 },
    { balance_after: 8 },
    { balance_after: null },
    { unit_snapshot: null },
    { balance_before: 5.001 },
    { reference_table: "stock_items" },
    { reference_id: null },
    { recorded_at: "2026-12-04" },
  ]) {
    assert.throws(() => verifyMovement({ ...movement, ...patch }, scope));
  }
  assert.throws(() => verifyMovement(movement, { ...scope, itemId: "other" }));
  assert.throws(() => verifyMovement({ ...adjustment, reference_id: "other" }, scope));
});

test("legacy movements remain distinguishable without invented units or balances", () => {
  assert.deepEqual(verifyMovement(legacy, scope), legacy);
  assert.equal(compareRecordedBalance(stock, legacy), "legacy");
  assert.equal(receiptSources([], [legacy], scope).size, 0);
});

test("exact movement pages reject incomplete counts, repeated IDs and wrong period or type", () => {
  const first = Array.from({ length: 25 }, (_, i) => ({ ...movement, id: String(i) }));
  assert.equal(verifyMovementPage(first, 26, scope, window, "all", 0).length, 25);
  assert.equal(verifyMovementPage([movement], 26, scope, window, "receipt", 1).length, 1);
  assert.throws(() => verifyMovementPage(first.slice(1), 26, scope, window, "all", 0));
  assert.throws(() => verifyMovementPage([movement, movement], 2, scope, window, "all", 0));
  assert.throws(() => verifyMovementPage([movement], 1, scope, window, "waste", 0));
  assert.throws(() =>
    verifyMovementPage([{ ...movement, recorded_at: window.end }], 1, scope, window, "all", 0),
  );
  assert.throws(() => verifyMovementPage([], null, scope, window, "all", 0));
});

test("receipt detail is linked by movement only after source scope and values agree", () => {
  const source = receiptSources([receipt], [movement, adjustment], scope);
  assert.equal(source.get(movement.id).batch_lot, "LOT-1");
  assert.equal(source.has(adjustment.id), false);
  assert.equal(source.has(receipt.id), false);
  for (const patch of [
    { status: "rejected" },
    { quantity: 3 },
    { unit: "g" },
    { delivery_reference: "" },
    { batch_lot: null },
  ]) {
    assert.equal(receiptSources([{ ...receipt, ...patch }], [movement], scope).size, 0);
  }
  assert.equal(receiptSources([], [movement], scope).size, 0);
  assert.throws(() => receiptSources([{ ...receipt, location_id: "other" }], [movement], scope));
  assert.throws(() => receiptSources([receipt, receipt], [movement], scope));
  assert.throws(() => receiptSources([receipt], [movement, { ...movement, id: "other" }], scope));
});

test("latest recorded balance comparison does not turn missing evidence into a match", () => {
  assert.equal(compareRecordedBalance(stock, movement), "match");
  assert.equal(compareRecordedBalance({ ...stock, qty: 6 }, movement), "difference");
  assert.equal(compareRecordedBalance({ ...stock, unit: "g" }, movement), "unit-changed");
  assert.equal(compareRecordedBalance(stock, null), "missing");
  assert.throws(() => compareRecordedBalance({ ...stock, location_id: "other" }, movement));
});

test("register is read-only, kitchen-scoped and uses UK boundaries independently of comparison", () => {
  const view = read("../src/components/StockMovementRegister.tsx");
  const page = read("../src/routes/app.stock.tsx");
  assert.match(view, /\.from\("stock_movements"\)/);
  assert.match(view, /\.eq\("organization_id", organizationId\)/);
  assert.match(view, /\.eq\("location_id", locationId\)/);
  assert.match(view, /operationalDay\(now, "Europe\/London"\)/);
  assert.match(view, /verifyMovementPage\(/);
  assert.match(view, /receiptSources\(receipts.data, rows, scope\)/);
  assert.match(view, /compareRecordedBalance\(current, movement\)/);
  assert.match(view, /counts reflect visible evidence only/i);
  assert.doesNotMatch(view, /\.insert\(|\.update\(|\.delete\(|\.rpc\(/);
  assert.match(page, /<StockMovementRegister/);
});

test("visible adjacent movement continuity compares exact balances and keeps legacy distinct", () => {
  const itemScope = { ...scope, itemId: movement.stock_item_id };
  const newer = { ...adjustment, recorded_at: "2026-12-04T10:00:00Z" };
  assert.deepEqual(reviewVisibleMovementContinuity([newer, movement], itemScope), [
    { newerId: newer.id, olderId: movement.id, result: "match" },
  ]);
  assert.equal(
    reviewVisibleMovementContinuity(
      [{ ...newer, balance_before: 8, balance_after: 6.75 }, movement],
      itemScope,
    )[0].result,
    "difference",
  );
  assert.equal(reviewVisibleMovementContinuity([newer, legacy], itemScope)[0].result, "legacy");
  assert.equal(
    reviewVisibleMovementContinuity([{ ...newer, unit_snapshot: "g" }, movement], itemScope)[0]
      .result,
    "unit-changed",
  );
  assert.deepEqual(reviewVisibleMovementContinuity([movement], itemScope), []);
});

test("uncertain time order and wrong-scope rows cannot imply continuity", () => {
  const itemScope = { ...scope, itemId: movement.stock_item_id };
  const tied = { ...adjustment, recorded_at: movement.recorded_at };
  assert.equal(
    reviewVisibleMovementContinuity([tied, movement], itemScope)[0].result,
    "time-ambiguous",
  );
  assert.throws(() => reviewVisibleMovementContinuity([movement, movement], itemScope));
  assert.throws(() => reviewVisibleMovementContinuity([movement], scope));
  assert.throws(() =>
    reviewVisibleMovementContinuity([{ ...movement, location_id: "wrong" }], itemScope),
  );
  assert.throws(() =>
    reviewVisibleMovementContinuity(
      [movement, { ...adjustment, recorded_at: "2026-12-04T11:00:00Z" }],
      itemScope,
    ),
  );
});

test("movement continuity is rendered only for an unfiltered selected stock item", () => {
  const view = read("../src/components/StockMovementRegister.tsx");
  assert.match(view, /itemId && filter === "all"/);
  assert.match(view, /reviewVisibleMovementContinuity\(rows, scope\)/);
  assert.match(view, /Differences to investigate/);
  assert.match(view, /this\s+page only/);
  assert.doesNotMatch(view, /\.(insert|update|delete)\(/);
});
