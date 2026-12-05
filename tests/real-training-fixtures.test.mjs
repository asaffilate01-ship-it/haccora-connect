import assert from "node:assert/strict";
import test from "node:test";
import { seedTrainingSupplyChain } from "../scripts/training-demo-fixtures.mjs";

async function seed(site) {
  const tables = new Map();
  await seedTrainingSupplyChain({
    insertOnce: async (table, rows, conflict = "id") => {
      const existing = tables.get(table) ?? { rows: [], conflict };
      existing.rows.push(...rows);
      tables.set(table, existing);
    },
    id: (suffix) => site + "-" + suffix,
    organizationId: "fictional-organization",
    locationId: site,
    users: { manager: { id: "manager" }, staff: { id: "staff" } },
    isoDaysFromNow: (days) => new Date(Date.UTC(2026, 11, 5 + days)).toISOString(),
    dateDaysFromNow: (days) => new Date(Date.UTC(2026, 11, 5 + days)).toISOString().slice(0, 10),
  });
  return tables;
}

test("real demo supply-chain fixtures join supplier, purchase order, receipt and stock", async () => {
  const tables = await seed("site-a");
  const order = tables.get("purchase_orders").rows[0];
  const line = tables.get("purchase_order_lines").rows[0];
  const receipt = tables.get("goods_in_logs").rows[0];
  const stock = tables.get("stock_items").rows[0];
  assert.equal(order.status, "sent");
  assert.equal(line.purchase_order_id, order.id);
  assert.equal(line.quantity, receipt.quantity);
  assert.equal(line.description, receipt.product);
  assert.equal(order.supplier, receipt.supplier);
  assert.equal(stock.supplier, receipt.supplier);
  assert.equal(stock.name, receipt.product);
  assert.equal(stock.unit, receipt.unit);
  assert.ok(Date.parse(order.created_at) < Date.parse(receipt.received_at));
  assert.equal(receipt.stock_posting_eligible, true);
  assert.equal(stock.qty, 0);
  assert.equal(tables.has("stock_movements"), false);
  assert.equal(tables.has("purchase_order_receipt_links"), false);
});

test("fictional recipes use actual ingredient relationships and require label review", async () => {
  const tables = await seed("site-a");
  const other = await seed("site-b");
  const recipe = tables.get("recipes").rows[0];
  const ingredients = tables.get("ingredients").rows;
  const links = tables.get("recipe_ingredients");
  assert.equal(links.conflict, "recipe_id,ingredient_id");
  for (const row of links.rows) {
    assert.equal(row.recipe_id, recipe.id);
    assert.ok(ingredients.some((ingredient) => ingredient.id === row.ingredient_id));
  }
  assert.deepEqual(recipe.allergens, ["gluten", "milk"]);
  assert.equal(recipe.flagged, true);
  assert.equal(tables.has("ppds_label_versions"), false);
  assert.notEqual(recipe.id, other.get("recipes").rows[0].id);
  for (const { rows } of tables.values()) {
    assert.ok(rows.every((row) => row.organization_id === "fictional-organization"));
    assert.ok(rows.every((row) => !row.location_id || row.location_id === "site-a"));
  }
});
