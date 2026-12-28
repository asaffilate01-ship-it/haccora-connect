import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { documentValue, verifyStatement } from "../src/lib/supplier-record.ts";
test("document references, credits and header comparison use the same rules on both devices", () => {
  for (const f of ["supplier-record", "purchase-order-evidence"])
    assert.equal(
      readFileSync("src/lib/" + f + ".ts", "utf8"),
      readFileSync("mobile/lib/" + f + ".ts", "utf8"),
    );
  assert.equal(documentValue("invoice", "Invoice-1", "10.05"), 1005);
  for (const n of ["0", "0.001", "-1", "1e2", "10.001", ""])
    assert.equal(documentValue("credit", "Credit-1", n), null);
  assert.equal(documentValue("substitution", "alternate/1", ""), 0);
  assert.equal(documentValue("acknowledgement", "<script>", ""), null);
  const at = "2026-12-28T13:00:00Z";
  const invoice = { kind: "invoice", reference: "a", pence: 1005, at };
  const data = {
    org: "o",
    site: "k",
    actor: "a",
    order: "q",
    invoices: 1005,
    credits: 5,
    variance: 0,
    documents: [invoice, { kind: "credit", reference: "b", pence: 5, at }],
  };
  const check = (v) => verifyStatement(v, "o", "k", "a", "q", 10);
  assert.equal(check(data).variance, 0);
  for (const change of [
    { actor: "other" },
    { site: "other" },
    { variance: 5 },
    { documents: [invoice, invoice] },
    { credits: 0 },
    { invoices: null },
  ])
    assert.throws(() => check({ ...data, ...change }));
});
