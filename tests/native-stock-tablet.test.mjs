import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("native stock uses the same validated evidence contract as web", () => {
  assert.equal(read("../mobile/lib/stock-evidence.ts"), read("../src/lib/stock-evidence.ts"));
  const native = read("../mobile/app/stock.tsx");
  assert.match(native, /\.from\("stock_items"\)/);
  assert.match(native, /\.eq\("organization_id", organizationId\)/);
  assert.match(native, /\.eq\("location_id", locationId\)/);
  assert.match(native, /verifyStockPage\(/);
  assert.match(native, /useFocusedEvidence\(load\)/);
  assert.match(native, /rows.length !== expected/);
  assert.match(native, /No\s+stock totals are available/);
  assert.doesNotMatch(native, /\.insert\(|\.update\(|\.delete\(|enqueue\(/);
});

test("native stock is reachable only through a tenant workspace", () => {
  const native = read("../mobile/app/stock.tsx");
  const layout = read("../mobile/app/_layout.tsx");
  const more = read("../mobile/app/more.tsx");
  assert.match(native, /!locationId/);
  assert.match(native, /serviceStatus !== "active"/);
  assert.match(native, /\["owner", "manager", "chef", "staff"\]\.includes\(role\)/);
  assert.match(native, /JSON.stringify\(\[session.user.id, organizationId, locationId, role\]\)/);
  assert.match(layout, /<Stack.Screen name="stock"/);
  assert.match(more, /"Stock & replenishment", "\/stock", ALL_TENANT_ROLES/);
});

test("tablet and desktop shell breakpoints remain aligned", () => {
  const shell = read("../src/routes/app.tsx");
  assert.match(shell, /hidden xl:flex w-64/);
  assert.match(shell, /xl:hidden fixed inset-x-0 bottom-0/);
  assert.match(shell, /xl:hidden fixed inset-0 z-\[60\]/);
  assert.match(shell, /pb-tabbar xl:pb-0/);
  assert.match(shell, /hidden xl:flex items-center gap-2 flex-1 min-w-0/);
  assert.match(shell, /xl:hidden inline-flex h-11 w-11/);
  assert.match(shell, /sm:grid-cols-3/);
  const stock = read("../src/routes/app.stock.tsx");
  assert.match(stock, /sm:grid-cols-2 lg:grid-cols-12/);
  assert.match(read("../mobile/app/stock.tsx"), /useWindowDimensions\(\)/);
});

test("par updates use the scoped compare-and-set contract and leave quantity unchanged", () => {
  const route = read("../src/routes/app.stock.tsx");
  const start = route.indexOf("const saveTarget = async () =>");
  const end = route.indexOf("const saveCount = async () =>", start);
  assert.ok(start >= 0 && end > start);
  const save = route.slice(start, end);
  assert.match(save, /!canEdit\s*\|\|\s*!ready/);
  assert.match(save, /!targetUnchanged/);
  assert.match(save, /\.update\(\{ par: targetPar \}\)/);
  assert.match(save, /\.eq\("organization_id", organizationId\)/);
  assert.match(save, /\.eq\("location_id", locationId\)/);
  assert.match(save, /\.eq\("qty", target.qty\)/);
  assert.match(save, /\.eq\("unit", target.unit\)/);
  assert.match(save, /\.eq\("par", target.par\)/);
  assert.match(save, /\.eq\("updated_at", target.updated_at\)/);
  assert.match(save, /confirmsStockWrite\(/);
  assert.match(save, /qty: target.qty/);
  assert.doesNotMatch(save, /\.update\(\{ qty:/);
  assert.match(route, /aria-label="Edit replenishment target"/);
});
