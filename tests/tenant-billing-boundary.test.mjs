import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/billing-boundary.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { approvedCheckoutPrice, billingOwnerScope, stripeCustomerMatches, stripePriceMatches } =
  await import(
    "data:text/javascript;base64," + Buffer.from(js).toString("base64")
  );

const organization = "d1000000-0000-4000-8000-000001000001";
const context = {
  organization_id: organization,
  role: "owner",
  membership_status: "active",
  service_status: "active",
};

test("billing is scoped to the selected active owner membership", () => {
  assert.equal(billingOwnerScope(context), organization);
  assert.equal(billingOwnerScope({ ...context, service_status: "frozen" }), organization);
  for (const patch of [
    { role: "manager" },
    { role: "inspector" },
    { membership_status: "revoked" },
    { service_status: "closed" },
    { organization_id: "invalid" },
  ]) {
    assert.equal(billingOwnerScope({ ...context, ...patch }), null);
  }
});

test("Stripe ownership and recurring GBP catalogue must match exactly", () => {
  const customer = { id: "cus_123", metadata: { organization_id: organization } };
  assert.equal(stripeCustomerMatches(customer, organization), true);
  assert.equal(stripeCustomerMatches({ ...customer, deleted: true }, organization), false);
  assert.equal(stripeCustomerMatches({ ...customer, metadata: {} }, organization), false);
  const price = {
    active: true,
    lookup_key: "haccora_complete_monthly",
    currency: "gbp",
    unit_amount: 2499,
    type: "recurring",
    recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
  };
  assert.equal(stripePriceMatches(price, price.lookup_key), true);
  assert.equal(stripePriceMatches({ ...price, unit_amount: 2999 }, price.lookup_key), false);
  assert.equal(stripePriceMatches({ ...price, currency: "usd" }, price.lookup_key), false);
});

test("both checkout and recovery portal use the selected company and one provider runtime", async () => {
  const [payments, recovery, edge] = await Promise.all(
    [
      "src/utils/payments.functions.ts",
      "src/routes/account-status.tsx",
      "supabase/functions/billing/index.ts",
    ].map((file) => readFile(new URL("../" + file, import.meta.url), "utf8")),
  );
  assert.match(payments, /rpc\("get_my_context"\)/);
  assert.match(payments, /\.eq\("organization_id", organizationId\)/);
  assert.doesNotMatch(payments, /customers\.list\(|metadata\['userId'\]/);
  assert.match(payments, /subscriptions\.list/);
  assert.match(payments, /checkout\.sessions\.list/);
  assert.match(payments, /idempotencyKey/);
  assert.match(recovery, /createPortalSession/);
  assert.match(edge, /direct_billing_disabled/);
});

test("approved zero-price trials can convert but negotiated contracts cannot be overwritten", () => {
  const key = "haccora_complete_monthly";
  assert.equal(approvedCheckoutPrice({ status: "trialing", contract_mrr_pence: 0 }, key), true);
  assert.equal(approvedCheckoutPrice({ plan: "complete", contract_mrr_pence: 2499 }, key), true);
  assert.equal(approvedCheckoutPrice({ plan: "group", contract_mrr_pence: 5999 }, key), false);
  assert.equal(approvedCheckoutPrice({ plan: "complete", contract_mrr_pence: 1999 }, key), false);
  assert.equal(approvedCheckoutPrice({ status: "active", contract_mrr_pence: 0 }, key), false);
  assert.equal(approvedCheckoutPrice({ contract_mrr_pence: null }, key), true);
});
