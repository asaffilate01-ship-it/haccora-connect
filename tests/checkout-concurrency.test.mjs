import assert from "node:assert/strict";
import test from "node:test";
import { simulation } from "./helpers/checkout-simulation.mjs";

// Pause exactly one provider call, leaving the other device free to run.
// No scheduling depends on a timer.
function pauseOnce(s, method, after = false) {
  const original = s.sessions[method];
  const reached = Promise.withResolvers();
  const resume = Promise.withResolvers();
  s.sessions[method] = async (...args) => {
    s.sessions[method] = original;
    const result = after ? original(...args) : undefined;
    reached.resolve();
    await resume.promise;
    return after ? result : original(...args);
  };
  return { reached: reached.promise, release: resume.resolve };
}
function blocked(result) {
  assert.ok(result.error, "expected a safe checkout error");
  assert.equal("clientSecret" in result, false);
}
function onlyOpen(s, plan) {
  assert.deepEqual(
    s.history.filter((x) => x.status === "open").map((x) => x.lookup),
    ["haccora_" + plan + "_monthly"],
  );
}
function complete(s, paid = true) {
  Object.assign(s.history[0], {
    status: "complete",
    payment_status: paid ? "paid" : "unpaid",
    subscription: paid ? "sub_1" : null,
  });
}
async function start(s) {
  assert.ok((await s.run("complete")).clientSecret);
  return { replaceSessionId: s.history[0].id };
}

test("racing first requests share one key, replay the same plan or stop on a conflict", async () => {
  for (const plan of ["complete", "group"]) {
    const s = simulation();
    const gate = pauseOnce(s, "create");
    const phone = s.run(plan);
    await gate.reached;
    const desktop = await s.run("complete");
    gate.release();
    const result = await phone;
    assert.equal(s.history.length, 1);
    assert.equal(s.attempts.length, 2);
    assert.equal(s.attempts[0], s.attempts[1]);
    assert.ok(desktop.clientSecret);
    if (plan === "complete") assert.equal(result.clientSecret, desktop.clientSecret);
    else {
      blocked(result);
      assert.match(result.error, /another checkout|checkout changed/i);
      blocked(await s.run("group"));
    }
    onlyOpen(s, "complete");
  }
});
test("a second tab must confirm the specific unpaid session it saw", async () => {
  const s = simulation();
  const old = await start(s);
  const prompt = await s.run("group");
  blocked(prompt);
  assert.equal(prompt.replaceSessionId, old.replaceSessionId);
  onlyOpen(s, "complete");
  assert.ok((await s.run("food_cart", old)).clientSecret);
  blocked(await s.run("group", old));
  onlyOpen(s, "food_cart");
  assert.equal(s.history.length, 2);
});
test("two confirmed switches can expire a shared predecessor only once", async () => {
  const s = simulation();
  const old = await start(s);
  const gate = pauseOnce(s, "expire");
  const phone = s.run("group", old);
  await gate.reached;
  assert.ok((await s.run("food_cart", old)).clientSecret);
  gate.release();
  blocked(await phone);
  onlyOpen(s, "food_cart");
  assert.equal(s.history.length, 2);
});
test("delayed create responses and cached replays cannot return a superseded secret", async () => {
  for (const after of [true, false]) {
    const s = simulation();
    const gate = pauseOnce(s, "create", after);
    const phone = s.run("complete");
    await gate.reached;
    const old = await start(s);
    assert.ok((await s.run("group", old)).clientSecret);
    gate.release();
    blocked(await phone);
    onlyOpen(s, "group");
    assert.equal(s.history.length, 2);
  }
});
test("a payment that finishes during resume or create prevents secret delivery", async () => {
  for (const method of ["listLineItems", "create"]) {
    const s = simulation();
    if (method === "listLineItems") await start(s);
    const gate = pauseOnce(s, method, true);
    const phone = s.run("complete");
    await gate.reached;
    complete(s);
    gate.release();
    blocked(await phone);
    assert.equal(s.history.length, 1);
  }
});
test("completed and processing sessions block another checkout before subscription sync", async () => {
  for (const paid of [false, true]) {
    const s = simulation();
    await start(s);
    complete(s, paid);
    blocked(await s.run("group"));
    assert.equal(s.attempts.length, 1);
    assert.equal(s.history[0].status, "complete");
  }
});
test("a payment between the latest and open listings cannot become a new generation", async () => {
  const s = simulation();
  const old = await start(s);
  const gate = pauseOnce(s, "list", true);
  const change = s.run("group", old);
  await gate.reached;
  complete(s);
  gate.release();
  blocked(await change);
  assert.equal(s.attempts.length, 1);
});
test("losing the response before or after a write recovers with one checkout", async () => {
  for (const method of ["expire", "create"]) {
    for (const after of [false, true]) {
      const s = simulation();
      const old = await start(s);
      const original = s.sessions[method];
      s.sessions[method] = (...args) => {
        s.sessions[method] = original;
        if (after) original(...args);
        throw Error("connection lost");
      };
      blocked(await s.run("group", old));
      let retry = await s.run("group");
      if (method === "expire" && !after) {
        blocked(retry);
        onlyOpen(s, "complete");
        retry = await s.run("group", old);
      }
      assert.ok(retry.clientSecret, retry.error);
      onlyOpen(s, "group");
      assert.equal(s.history.length, 2);
    }
  }
});
test("an in-flight key never causes a fallback key or automatic plan switch", async () => {
  const s = simulation();
  const create = s.sessions.create;
  let key;
  s.sessions.create = (_, opts) => {
    key = opts.idempotencyKey;
    s.sessions.create = create;
    throw Object.assign(Error("internal provider detail"), { code: "idempotency_key_in_use" });
  };
  const result = await s.run("group");
  blocked(result);
  assert.match(result.error, /another checkout|checkout changed/i);
  assert.equal(s.history.length, 0);
  assert.ok((await s.run("group")).clientSecret);
  assert.deepEqual(s.attempts, [key]);
});
test("owner loss during line verification blocks resume and expiry", async () => {
  for (const plan of ["complete", "group"]) {
    const s = simulation();
    const old = await start(s);
    const gate = pauseOnce(s, "listLineItems", true);
    const phone = s.run(plan, old);
    await gate.reached;
    s.profile.role = "staff";
    gate.release();
    blocked(await phone);
    onlyOpen(s, "complete");
  }
});
test("a mismatched old line price is never replaced", async () => {
  const s = simulation();
  const old = await start(s);
  const line = s.sessions.listLineItems;
  s.sessions.listLineItems = (id) => {
    const result = line(id);
    result.data[0].price.unit_amount = 1;
    return result;
  };
  blocked(await s.run("group", old));
  onlyOpen(s, "complete");
});

test("focus checks cannot create a missing session or replace a different plan", async () => {
  const s = simulation();
  const verify = { verifySessionId: "cs_1" };
  blocked(await s.run("complete", verify));
  assert.equal(s.attempts.length, 0);
  await start(s);
  assert.equal((await s.run("complete", verify)).sessionId, "cs_1");
  const result = await s.run("group", verify);
  blocked(result);
  assert.equal(result.replaceSessionId, undefined);
  s.sessions.expire("cs_1");
  blocked(await s.run("complete", verify));
  assert.equal(s.attempts.length, 1);
});

test("invalid confirmations, ambiguous actions and foreign return URLs fail before mutations", async () => {
  const s = simulation();
  const old = await start(s);
  for (const options of [
    { replaceSessionId: "" },
    { replaceSessionId: 42 },
    { ...old, verifySessionId: old.replaceSessionId },
  ])
    await assert.rejects(s.run("group", options), /Invalid checkout/);
  blocked(await s.run("group", { ...old, returnUrl: "https://elsewhere.test/app/billing" }));
  onlyOpen(s, "complete");
  assert.equal(s.attempts.length, 1);
});

test("payment winning the expiry race blocks switching before and after local sync", async () => {
  const s = simulation();
  const old = await start(s);
  const gate = pauseOnce(s, "expire");
  const change = s.run("group", old);
  await gate.reached;
  complete(s);
  gate.release();
  blocked(await change);
  blocked(await s.run("group"));
  s.provider.push({ id: "sub_1", status: "active" });
  blocked(await s.run("group"));
  s.contract.provider_subscription_id = "sub_1";
  s.provider.length = 0;
  blocked(await s.run("group"));
  assert.equal(s.attempts.length, 1);
  assert.equal(s.history[0].status, "complete");
});

test("multiple open checkouts require review without expiring either", async () => {
  const s = simulation();
  const old = await start(s);
  s.history.push({ ...s.history[0], id: "cs_2" });
  blocked(await s.run("group", old));
  blocked(await s.run("complete"));
  assert.deepEqual(
    s.history.map((x) => x.status),
    ["open", "open"],
  );
});

test("a historical completion needs a matching ended subscription to start again", async () => {
  const s = simulation();
  await start(s);
  complete(s);
  s.provider.push({ id: "sub_other", status: "canceled" });
  blocked(await s.run("group"));
  s.provider.push({ id: "sub_1", status: "canceled" });
  assert.ok((await s.run("group")).clientSecret);
  onlyOpen(s, "group");
});

test("loss of an established customer link stops the switch before expiry", async () => {
  const s = simulation();
  const old = await start(s);
  const gate = pauseOnce(s, "listLineItems", true);
  const change = s.run("group", old);
  await gate.reached;
  s.contract.provider_customer_id = null;
  gate.release();
  blocked(await change);
  onlyOpen(s, "complete");
});
