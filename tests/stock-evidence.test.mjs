import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = ts.transpileModule(read("../src/lib/stock-evidence.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  STOCK_FETCH_SIZE,
  STOCK_MAX_ROWS,
  parseStockQuantity,
  stockBand,
  stockShortfall,
  verifyStockPage,
  confirmsStockWrite,
} = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const scope = { organizationId: "company-a", locationId: "kitchen-a" };
const row = {
  id: "stock-a",
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  created_by: "user-a",
  name: "Flour",
  category: "Dry goods",
  supplier: null,
  qty: 8,
  par: 10,
  unit: "kg",
  updated_at: "2026-12-03T12:00:00Z",
};

test("stock input distinguishes zero from blank and rejects invalid quantities", () => {
  assert.equal(parseStockQuantity("0"), 0);
  assert.equal(parseStockQuantity(" 2.50 "), 2.5);
  for (const input of ["", " ", "-1", "NaN", "Infinity", "1e3", "0x10", "1.234", "1000000001"]) {
    assert.equal(parseStockQuantity(input), null);
  }
});

test("replenishment begins below par, and negative balances need attention", () => {
  assert.equal(stockBand(row), "below");
  assert.equal(stockBand({ qty: 10, par: 10 }), "ok");
  assert.equal(stockBand({ qty: 0, par: 0 }), "empty");
  assert.equal(stockBand({ qty: -2, par: 10 }), "empty");
  assert.equal(stockBand({ qty: 1, par: 0 }), "ok");
  assert.equal(stockShortfall(row), 2);
  assert.equal(stockShortfall({ qty: -2, par: 10 }), 12);
  assert.equal(stockShortfall({ qty: 8, par: 0 }), null);
});

test("stock evidence rejects wrong kitchens, missing scope and malformed records", () => {
  assert.deepEqual(verifyStockPage([row], 1, 1, 0, scope, new Set()), [row]);
  for (const patch of [
    { organization_id: "company-b" },
    { location_id: "kitchen-b" },
    { location_id: null },
    { qty: "8" },
    { par: -1 },
    { updated_at: "invalid" },
    { unit: "" },
  ]) {
    assert.throws(() => verifyStockPage([{ ...row, ...patch }], 1, 1, 0, scope, new Set()));
  }
});

test("complete stock paging rejects inconsistent totals, duplicates and unsafe volume", () => {
  assert.equal(STOCK_FETCH_SIZE, 250);
  const seen = new Set();
  const first = Array.from({ length: 250 }, (_, i) => ({ ...row, id: String(i) }));
  assert.equal(verifyStockPage(first, 251, 251, 0, scope, seen).length, 250);
  assert.equal(verifyStockPage([row], 251, 251, 250, scope, seen).length, 1);
  assert.throws(() => verifyStockPage([row], 251, 251, 250, scope, seen));
  assert.throws(() => verifyStockPage(first.slice(1), 251, 251, 0, scope, new Set()));
  assert.throws(() => verifyStockPage(first, 251, 252, 0, scope, new Set()));
  assert.throws(() =>
    verifyStockPage(first, STOCK_MAX_ROWS + 1, STOCK_MAX_ROWS + 1, 0, scope, new Set()),
  );
});

test("stock writes require the returned item identity, selected site and exact quantity", () => {
  assert.equal(confirmsStockWrite(row, { id: row.id, qty: 8 }, scope), true);
  assert.equal(confirmsStockWrite(row, { id: row.id, qty: 9 }, scope), false);
  assert.equal(confirmsStockWrite(row, { id: row.id, qty: 8, name: "Sugar" }, scope), false);
  assert.equal(
    confirmsStockWrite({ ...row, location_id: "other" }, { id: row.id, qty: 8 }, scope),
    false,
  );
  assert.equal(confirmsStockWrite(null, { id: row.id, qty: 8 }, scope), false);
});

test("web stock uses bounded scoped reads and permission-aware compare-and-set writes", () => {
  const page = read("../src/routes/app.stock.tsx");
  assert.match(page, /can\(user.role, "purchasing.receive", user.actionPermissions\)/);
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /\.eq\("location_id", locationId\)/);
  assert.match(page, /verifyStockPage\(/);
  assert.match(page, /\.eq\("qty", counting.qty\)/);
  assert.match(page, /\.eq\("updated_at", counting.updated_at\)/);
  assert.match(page, /confirmsStockWrite\(/);
  assert.match(page, /pendingId \?\? crypto.randomUUID\(\)/);
  assert.doesNotMatch(page, /\.delete\(/);
});
