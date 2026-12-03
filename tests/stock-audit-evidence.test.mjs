import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = ts.transpileModule(read("../src/lib/stock-audit-evidence.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { STOCK_HISTORY_PAGE_SIZE, verifyStockHistory, stockAuditLabel } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);
const scope = { organizationId: "company-a", locationId: "kitchen-a" };
const itemId = "item-a";
const snapshot = {
  id: itemId,
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  qty: 8,
  par: 10,
  unit: "kg",
  supplier: "Do not project this",
};
const event = {
  id: "event-a",
  actor_id: "actor-a",
  action: "UPDATE",
  entity: "stock_items",
  entity_id: itemId,
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  occurred_at: "2026-12-03T12:00:00Z",
  before_data: snapshot,
  after_data: { ...snapshot, qty: 5 },
};
const verify = (rows, count = rows.length, page = 0) =>
  verifyStockHistory(rows, count, page, scope, itemId);

test("audit history projects only quantities, targets and units from matching snapshots", () => {
  const [row] = verify([event]);
  assert.deepEqual(row.before, { qty: 8, par: 10, unit: "kg" });
  assert.deepEqual(row.after, { qty: 5, par: 10, unit: "kg" });
  assert.equal(stockAuditLabel(row), "Balance changed");
});

test("old kitchen snapshots are redacted rather than displayed in the selected site", () => {
  const [row] = verify([
    { ...event, before_data: { ...snapshot, location_id: "other", qty: 999 } },
  ]);
  assert.equal(row.before, "outside");
  assert.equal(stockAuditLabel(row), "Kitchen assignment changed");
  assert.ok(!JSON.stringify(row).includes("999"));
});

test("stock audit rejects mismatched tenant, site, entity and malformed evidence", () => {
  for (const patch of [
    { organization_id: "other" },
    { location_id: null },
    { entity: "documents" },
    { entity_id: "other" },
    { occurred_at: "bad" },
    { before_data: { ...snapshot, organization_id: "other" } },
    { after_data: { ...snapshot, id: "other" } },
    { after_data: { ...snapshot, qty: "5" } },
    { before_data: null },
    { action: "INSERT" },
  ]) {
    assert.throws(() => verify([{ ...event, ...patch }]));
  }
});

test("audit pages require exact counts and distinct identities", () => {
  const first = Array.from({ length: STOCK_HISTORY_PAGE_SIZE }, (_, i) => ({
    ...event,
    id: String(i),
  }));
  assert.equal(verify(first, 26).length, 25);
  assert.equal(verify([event], 26, 1).length, 1);
  assert.throws(() => verify(first.slice(1), 26));
  assert.throws(() => verify([event, event]));
  assert.throws(() => verify([], null));
});

test("audit actions distinguish creation, deletion, quantity, par and unit changes", () => {
  const label = (patch) => stockAuditLabel(verify([{ ...event, ...patch }])[0]);
  assert.equal(label({ action: "INSERT", before_data: null }), "Item created");
  assert.equal(label({ action: "DELETE", after_data: null }), "Item deleted");
  assert.equal(label({ after_data: { ...snapshot, unit: "g" } }), "Unit changed");
  assert.equal(label({ after_data: { ...snapshot, par: 12 } }), "Par changed");
  assert.equal(label({ after_data: snapshot }), "Item updated");
});

test("history uses the protected audit source with exact scoped reads and explicit limits", () => {
  const component = read("../src/components/StockHistory.tsx");
  const page = read("../src/routes/app.stock.tsx");
  assert.match(component, /\.from\("audit_events"\)/);
  assert.match(component, /\.eq\("organization_id", organizationId\)/);
  assert.match(component, /\.eq\("location_id", locationId\)/);
  assert.match(component, /\.eq\("entity_id", itemId\)/);
  assert.match(component, /verifyStockHistory\(/);
  assert.match(component, /complete audit hash chain/);
  assert.doesNotMatch(component, /\.insert\(|\.update\(|\.delete\(/);
  assert.match(page, /<StockHistory/);
});
