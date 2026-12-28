import { test } from "node:test";
import assert from "node:assert/strict";
import { checkoutDecision, checkoutKey } from "../src/lib/checkout-switch.ts";
const session = {
  id: "cs_1",
  customer: "cus_1",
  mode: "subscription",
  ui_mode: "embedded_page",
  status: "open",
  payment_status: "unpaid",
  subscription: null,
  client_secret: "fixture",
  client_reference_id: "one",
  metadata: { organization_id: "one", haccora_plan: "complete" },
};
test("an eligible checkout can switch Complete to Group, resume or return on the same day", () => {
  assert.equal(checkoutDecision(session, "one", "cus_1", "complete"), "resume");
  assert.equal(checkoutDecision(session, "one", "cus_1", "group"), "replace");
  assert.equal(
    checkoutDecision(
      { ...session, metadata: { ...session.metadata, haccora_plan: "group" } },
      "one",
      "cus_1",
      "complete",
    ),
    "replace",
  );
  assert.equal(
    new Set([undefined, "cs_1", "cs_2"].map((id) => checkoutKey("one", "cus_1", id))).size,
    3,
  );
});
test("checkout never replaces a payment or unrelated session", () => {
  for (const change of [
    { status: "complete" },
    { payment_status: "paid" },
    { subscription: "sub_1" },
    { customer: "cus_2" },
    { mode: "payment" },
    { ui_mode: "hosted" },
    { client_reference_id: "two" },
    { metadata: null },
    { metadata: { organization_id: "two", haccora_plan: "complete" } },
    { metadata: { organization_id: "one", haccora_plan: "custom" } },
  ])
    assert.equal(checkoutDecision({ ...session, ...change }, "one", "cus_1", "group"), "review");
});
