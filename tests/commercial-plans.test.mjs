import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");
const compile = async (file) => {
  const source = await read(file);
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
};
const { COMMERCIAL_PLANS, CHECKOUT_PLANS, commercialPlanName, hasPlannedStandardRate } =
  await compile("src/lib/commercial-plans.ts");

test("commercial catalogue preserves authorised prices and distinguishes planned standard rates", async () => {
  assert.deepEqual(
    COMMERCIAL_PLANS.map((p) => p.name),
    ["Essentials", "Complete", "Group", "Franchise", "Enterprise"],
  );
  assert.deepEqual(
    COMMERCIAL_PLANS.map((p) => p.standardPence),
    [999, 2999, 7999, 14999, null],
  );
  assert.deepEqual(
    CHECKOUT_PLANS.map((p) => p.pricePence),
    [999, 2499, 5999],
  );
  assert.deepEqual(
    COMMERCIAL_PLANS.filter(hasPlannedStandardRate).map((p) => p.code),
    ["complete", "group"],
  );
  for (const code of ["essential", "essentials", "solo"]) {
    assert.equal(commercialPlanName(code), "Essentials");
  }
  const { BILLING_PRICES } = await compile("src/lib/billing-boundary.ts");
  assert.deepEqual(
    Object.values(BILLING_PRICES).map((p) => [p.plan, p.pence]),
    CHECKOUT_PLANS.map((p) => [p.code, p.pricePence]),
  );
  const { FRANCHISE_BASE_PENCE } = await compile("src/lib/franchise-pricing.ts");
  assert.equal(
    COMMERCIAL_PLANS.find((p) => p.code === "franchise").pricePence,
    FRANCHISE_BASE_PENCE,
  );
});

test("public pricing, owner billing and platform labels use the reviewed commercial catalogue", async () => {
  for (const path of [
    "src/routes/index.tsx",
    "src/routes/app.billing.tsx",
    "src/components/marketing/PricingPlans.tsx",
  ]) {
    const source = await read(path);
    assert.match(source, /COMMERCIAL_PLANS\.map/);
    assert.match(source, /hasPlannedStandardRate/);
  }
  const billing = await read("src/routes/app.billing.tsx");
  assert.match(billing, /plan\.checkout && checkoutEnabled/);
  assert.match(billing, /checkoutEnabled = canManageBilling && paymentsConfigured\(\)/);
  const sql = await read("scripts/reconcile-commercial-catalogue.sql");
  assert.match(sql, /name = 'Essentials', included_seats = 7/);
  assert.match(sql, /'franchise','Franchise',14999,included_seats,5/);
  assert.match(sql, /enabled_modules,false,35/);
  assert.doesNotMatch(sql, /(?:UPDATE|DELETE FROM|INSERT INTO)\s+public\.subscriptions/i);
});
