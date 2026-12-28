import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as guards from "../../src/lib/billing-boundary.ts";
import * as switching from "../../src/lib/checkout-switch.ts";

// Responses are snapshots. A replay returns the original POST body even if
// the underlying checkout has since expired or completed.
export function simulation() {
  const org = "11111111-1111-4111-b111-111111111111",
    customer = "cus_123";
  const profile = {
    organization_id: org,
    role: "owner",
    membership_status: "active",
    service_status: "active",
  };
  const contract = {
    provider_customer_id: customer,
    provider_subscription_id: null,
    plan: "complete",
    status: "trialing",
    contract_mrr_pence: 0,
  };
  const history = [],
    keys = new Map(),
    attempts = [],
    provider = [];
  const supabase = {
    rpc: () => ({ data: profile }),
    from: (table) => {
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: () => ({ data: table === "subscriptions" ? contract : profile }),
      };
      return q;
    },
  };
  const price = (k) => ({
    id: "price_" + k,
    lookup_key: k,
    active: true,
    currency: "gbp",
    unit_amount: guards.BILLING_PRICES[k].pence,
    type: "recurring",
    recurring: { interval: "month", interval_count: 1, usage_type: "licensed" },
  });
  const sessions = {
    list: ({ status, limit }) => {
      const found = history.filter((i) => !status || i.status === status);
      return { data: structuredClone(found.slice(0, limit)), has_more: found.length > limit };
    },
    retrieve: (id) => structuredClone(history.find((i) => i.id === id)),
    listLineItems: (id) => ({
      has_more: false,
      data: [{ quantity: 1, price: price(history.find((i) => i.id === id).lookup) }],
    }),
    expire: (id) => {
      const s = history.find((i) => i.id === id);
      assert.equal(s.status, "open");
      s.status = "expired";
      return structuredClone(s);
    },
    create: (data, { idempotencyKey }) => {
      attempts.push(idempotencyKey);
      const saved = keys.get(idempotencyKey);
      const params = JSON.stringify(data);
      if (saved) {
        if (saved.params !== params)
          throw Object.assign(Error("Different parameters"), { type: "StripeIdempotencyError" });
        return structuredClone(saved.response);
      }
      const s = {
        ...data,
        lookup: data.line_items[0].price.slice(6),
        id: "cs_" + (keys.size + 1),
        status: "open",
        payment_status: "unpaid",
        subscription: null,
        client_secret: "synthetic-" + (keys.size + 1),
      };
      history.unshift(s);
      keys.set(idempotencyKey, { params, response: structuredClone(s) });
      return structuredClone(s);
    },
  };
  const stripe = {
    checkout: { sessions },
    subscriptions: { list: () => ({ data: provider, has_more: false }) },
    customers: { retrieve: () => ({ id: customer, metadata: { organization_id: org } }) },
    prices: { list: ({ lookup_keys }) => ({ data: [price(lookup_keys[0])], has_more: false }) },
  };
  const wrapper = {
    middleware: () => wrapper,
    validator: (validate) => ({
      handler:
        (handler) =>
        async ({ data, context }) =>
          handler({ data: validate(data), context }),
    }),
  };
  const modules = {
    "@/lib/billing-boundary": guards,
    "@/lib/checkout-switch": switching,
    "@tanstack/react-start": { createServerFn: () => wrapper },
    "@/lib/stripe.server": {
      createStripeClient: () => stripe,
      getConfiguredStripeEnvironment: () => "sandbox",
    },
  };
  const exports = {};
  const code = ts.transpileModule(readFileSync("src/utils/payments.functions.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, {
    URL,
    exports,
    process: { env: { PUBLIC_APP_URL: "https://example.test" } },
    require: (n) => modules[n] ?? {},
  });
  return {
    attempts,
    history,
    profile,
    contract,
    provider,
    sessions,
    run: (plan, options = {}) =>
      exports.createCheckoutSession({
        context: { supabase, userId: "owner" },
        data: {
          priceId: "haccora_" + plan + "_monthly",
          returnUrl: "https://example.test/app/billing",
          ...options,
        },
      }),
  };
}
