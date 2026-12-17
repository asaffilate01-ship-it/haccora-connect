import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const transpile = (path) =>
  ts.transpileModule(read(path), {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
const url = (code) => "data:text/javascript;base64," + Buffer.from(code).toString("base64");
const { verifyWasteStockReview, verifyWasteStockMovement, wastePostingArgs } = await import(
  url(
    transpile("../src/lib/waste-stock-posting.ts").replace(
      "./stock-movement-review",
      url(transpile("../src/lib/stock-movement-review.ts")),
    ),
  )
);
const scope = { organization_id: "company", location_id: "kitchen" };
const row = {
  ...scope,
  id: "waste",
  item: "Flour",
  qty: 2,
  unit: "kg",
  logged_at: "2026-12-17T08:00:00Z",
};
const item = {
  ...scope,
  id: "stock",
  name: " flour ",
  unit: "KG",
  qty: 5,
  supplier: null,
  updated_at: "2026-12-17T08:05:00Z",
};
const review = { status: "review", source: row, candidates: [item], count: 1 };
const movement = {
  ...scope,
  id: "movement",
  stock_item_id: item.id,
  movement_type: "waste",
  quantity: -2,
  balance_before: 5,
  balance_after: 3,
  unit_snapshot: "kg",
  recorded_at: row.logged_at,
  recorded_by: "actor",
  reference_table: "waste_entries",
  reference_id: row.id,
};
test("review verifies source and exact product, unit, tenant and balance", () => {
  assert.deepEqual(verifyWasteStockReview(review, row), { status: "review", candidates: [item] });
  for (const patch of [
    { organization_id: "other" },
    { location_id: "other" },
    { qty: 1 },
    { logged_at: "2026-12-17T08:01:00Z" },
  ])
    assert.throws(() => verifyWasteStockReview({ ...review, source: { ...row, ...patch } }, row));
  for (const patch of [
    { organization_id: "other" },
    { location_id: "other" },
    { name: "Sugar" },
    { unit: "g" },
    { qty: -1 },
    { qty: 1.001 },
    { updated_at: "invalid" },
  ])
    assert.throws(() =>
      verifyWasteStockReview({ ...review, candidates: [{ ...item, ...patch }] }, row),
    );
  assert.throws(() =>
    verifyWasteStockReview({ ...review, candidates: [item, item], count: 2 }, row),
  );
  assert.throws(() => verifyWasteStockReview({ ...review, count: 2 }, row));
  assert.deepEqual(verifyWasteStockReview({ status: "reconcile", source: row }, row), {
    status: "reconcile",
  });
});
test("only exact source-specific signed movement confirms deduction", () => {
  assert.deepEqual(verifyWasteStockMovement(movement, row, item.id), movement);
  assert.deepEqual(verifyWasteStockReview({ status: "posted", source: row, movement }, row), {
    status: "posted",
    movement,
  });
  for (const patch of [
    { quantity: 2 },
    { quantity: -1 },
    { reference_id: "other" },
    { reference_table: "goods_in_logs" },
    { movement_type: "adjustment" },
    { balance_before: null },
    { balance_after: 4 },
    { unit_snapshot: "g" },
    { location_id: "other" },
    { stock_item_id: "other" },
  ])
    assert.throws(() => verifyWasteStockMovement({ ...movement, ...patch }, row, item.id));
});
test("posting retains reviewed source and compare-and-set balance with confirmation", () => {
  assert.deepEqual(wastePostingArgs(row, item), {
    p_waste_id: row.id,
    p_stock_item_id: item.id,
    p_expected_balance: 5,
    p_expected_updated_at: item.updated_at,
    p_confirm_not_deducted: true,
    p_expected_waste_qty: 2,
    p_expected_waste_name: "Flour",
    p_expected_waste_unit: "kg",
  });
});
test("web and native use the same verification contract and explicit review", () => {
  assert.equal(
    read("../src/lib/waste-stock-posting.ts"),
    read("../mobile/lib/waste-stock-posting.ts"),
  );
  for (const path of [
    "../src/components/WasteStockPosting.tsx",
    "../mobile/components/WasteStockPosting.tsx",
  ]) {
    const component = read(path);
    assert.match(component, /get_waste_stock_review/);
    assert.match(component, /post_waste_to_stock/);
    assert.match(component, /verifyWasteStockMovement/);
    assert.match(component, /!confirm/);
    assert.match(component, /candidate.qty < row.qty/);
    assert.match(component, /Deduction not confirmed/);
    assert.doesNotMatch(component, /\.from\("stock_items"\)/);
  }
});
