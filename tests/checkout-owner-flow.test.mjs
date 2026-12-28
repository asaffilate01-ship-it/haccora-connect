import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as guards from "../src/lib/billing-boundary.ts";
import * as switching from "../src/lib/checkout-switch.ts";

function simulation() {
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
    keys = new Set(),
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
      return { data: found.slice(0, limit), has_more: found.length > limit };
    },
    listLineItems: (id) => ({
      has_more: false,
      data: [{ quantity: 1, price: price(history.find((i) => i.id === id).lookup) }],
    }),
    expire: (id) => {
      const s = history.find((i) => i.id === id);
      assert.equal(s.status, "open");
      s.status = "expired";
      return s;
    },
    create: (data, { idempotencyKey }) => {
      assert.equal(keys.has(idempotencyKey), false);
      keys.add(idempotencyKey);
      const s = {
        ...data,
        lookup: data.line_items[0].price.slice(6),
        id: "cs_" + keys.size,
        status: "open",
        payment_status: "unpaid",
        subscription: null,
        client_secret: "synthetic-" + keys.size,
      };
      history.unshift(s);
      return s;
    },
  };
  const stripe = {
    checkout: { sessions },
    subscriptions: { list: () => ({ data: provider, has_more: false }) },
    customers: { retrieve: () => ({ id: customer, metadata: { organization_id: org } }) },
    prices: { list: ({ lookup_keys }) => ({ data: [price(lookup_keys[0])], has_more: false }) },
  };
  const wrapper = { middleware: () => wrapper, validator: () => wrapper, handler: (f) => f };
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
    history,
    profile,
    contract,
    provider,
    sessions,
    run: (plan) =>
      exports.createCheckoutSession({
        context: { supabase, userId: "owner" },
        data: {
          priceId: "haccora_" + plan + "_monthly",
          returnUrl: "https://example.test/app/billing",
        },
      }),
  };
}
test("owner starts, resumes and changes plans twice on one day", async () => {
  const sim = simulation();
  for (const [plan, n] of [
    ["complete", 1],
    ["complete", 1],
    ["group", 2],
    ["complete", 3],
  ]) {
    const result = await sim.run(plan);
    assert.equal(result.clientSecret, "synthetic-" + n, result.error);
    assert.equal(sim.history.filter((s) => s.status === "open").length, 1);
  }
});
test("completion while switching, foreign metadata and lost owner access stop replacement", async () => {
  for (const failure of ["payment", "metadata", "owner", "contract", "timeout", "active"]) {
    const s = simulation();
    await s.run("complete");
    if (failure === "payment")
      s.sessions.expire = () => {
        s.provider.push({ status: "active" });
        return { ...s.history[0], status: "expired" };
      };
    if (failure === "metadata") s.history[0].metadata.organization_id = "foreign";
    if (failure === "owner") s.profile.role = "staff";
    if (failure === "contract") s.contract.contract_mrr_pence = 1841;
    if (failure === "timeout")
      s.sessions.expire = () => {
        throw Error("timeout");
      };
    if (failure === "active") s.provider.push({ status: "active" });
    assert.ok((await s.run("group")).error, failure);
    assert.equal(s.history.length, 1);
  }
});

test("permission loss during price verification preserves the original checkout", async () => {
  const s = simulation();
  await s.run("complete");
  const read = s.sessions.listLineItems;
  s.sessions.listLineItems = (id) => {
    s.profile.role = "staff";
    return read(id);
  };
  assert.ok((await s.run("group")).error);
  assert.equal(s.history.length, 1);
  assert.equal(s.history[0].status, "open");
});
test("competing browser tabs leave one checkout and a retry can recover", async () => {
  const s = simulation();
  await s.run("complete");
  const results = await Promise.all([s.run("group"), s.run("group")]);
  assert.ok(results.some((x) => x.clientSecret));
  assert.equal(s.history.filter((x) => x.status === "open").length, 1);
  const current = await s.run("group");
  assert.equal(current.clientSecret, s.history[0].client_secret);
  assert.equal(s.history.length, 2);
});
test("an interrupted response after expiration allows immediate retry", async () => {
  const s = simulation();
  await s.run("complete");
  const expire = s.sessions.expire;
  s.sessions.expire = (id) => {
    expire(id);
    throw Error("response lost");
  };
  assert.ok((await s.run("group")).error);
  assert.ok((await s.run("group")).clientSecret);
  assert.equal(s.history.filter((x) => x.status === "open").length, 1);
});

test("two devices choosing different plans can recover after an idempotency conflict", async () => {
  const s = simulation();
  const create = s.sessions.create;
  const used = new Set();
  s.sessions.create = (data, opts) => {
    if (used.has(opts.idempotencyKey))
      throw Object.assign(new Error("Concurrent request"), { code: "idempotency_key_in_use" });
    used.add(opts.idempotencyKey);
    return create(data, opts);
  };
  const results = await Promise.all([s.run("complete"), s.run("group")]);
  assert.equal(results.filter((x) => x.clientSecret).length, 1);
  assert.equal(s.history.length, 1);
  const wanted = results[0].clientSecret ? "group" : "complete";
  const retry = await s.run(wanted);
  assert.ok(retry.clientSecret);
  assert.equal(s.history[0].lookup, "haccora_" + wanted + "_monthly");
  assert.equal(s.history.filter((x) => x.status === "open").length, 1);
});
test("lost checkout response resumes the existing unpaid session", async () => {
  const s = simulation();
  const create = s.sessions.create;
  s.sessions.create = (...args) => {
    create(...args);
    throw Error("lost");
  };
  assert.ok((await s.run("complete")).error);
  assert.equal((await s.run("complete")).clientSecret, s.history[0].client_secret);
  assert.equal(s.history.length, 1);
});
