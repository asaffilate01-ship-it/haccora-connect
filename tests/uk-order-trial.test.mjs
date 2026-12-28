import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mayOrder, confirmedOrder, prepareOrder, purchaseArgs } from "../src/lib/order-builder.ts";
import { weekCalendar } from "../src/lib/first-week.ts";
import { enquiryDetails, SOLUTIONS } from "../src/lib/solution-catalog.ts";
import { operationalDate } from "../src/lib/operational-day.ts";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const line = { description: "Rice", unit: "kg", price: "1.03", quantity: "1.5" };
test("one calculation contract for both clients, with per-line penny rounding", () => {
  assert.equal(read("src/lib/order-builder.ts"), read("mobile/lib/order-builder.ts"));
  assert.equal(prepareOrder("A", [line, line]).total, 310);
  for (const change of [
    { quantity: "1e3" },
    { price: "1.012" },
    { quantity: "0" },
    { price: "-1" },
    { unit: " " },
    { description: "" },
    { quantity: "99999", price: "999999.99" },
  ])
    assert.equal(prepareOrder("A", [{ ...line, ...change }]), null);
  assert.equal(prepareOrder("A", Array(51).fill(line)), null);
});
test("role and effective permission are both required", () => {
  for (const r of [
    "staff",
    "inspector",
    "platform_owner",
    "platform_support",
    "platform_auditor",
    null,
  ])
    assert.equal(mayOrder(r, ["purchasing.receive", "purchasing.approvePO"]), false);
  for (const r of ["chef", "manager", "owner"]) {
    assert.equal(mayOrder(r, []), false);
    assert.equal(mayOrder(r, ["purchasing.receive"]), true);
  }
  assert.equal(mayOrder("chef", ["purchasing.approvePO"]), false);
});
test("foreign, incomplete and mismatched responses do not confirm a draft", () => {
  const args = purchaseArgs("o", "s", "u", "r", prepareOrder("A", [line]));
  const receipt = {
    org: "o",
    site: "s",
    actor: "u",
    request: "r",
    order: "id",
    number: "PO-r",
    pence: 155,
    count: 1,
  };
  assert.equal(confirmedOrder(receipt, args, 155), true);
  for (const k of Object.keys(receipt))
    assert.equal(confirmedOrder({ ...receipt, [k]: null }, args, 155), false);
});
test("trial, country guides and printable worksheets remain distinct", () => {
  assert.equal(enquiryDetails("trial").type, "sales");
  assert.equal(enquiryDetails("untrusted"), null);
  for (const slug of [
    "food-hygiene-england",
    "food-hygiene-wales",
    "food-hygiene-scotland",
    "food-hygiene-northern-ireland",
    "opening-checklist",
    "temperature-logs",
    "allergen-matrix",
  ])
    assert.ok(SOLUTIONS.some((s) => s.slug === slug));
  assert.match(read("src/routes/solutions.$slug.tsx"), /window.print\(\)/);
});
test("seven local reminders span UK summer time change", () => {
  const date = new Date("2027-03-26T23:00Z");
  const file = weekCalendar(
    date,
    Array.from({ length: 7 }, (_, i) => operationalDate(date, "Europe/London", i + 1)),
  );
  assert.equal(file.match(/BEGIN:VALARM/g).length, 7);
  assert.match(file, /DTSTART:20270402T090000/);
  assert.ok(file.split("\r\n").every((l) => l.length < 76));
});
import { trialTipPayload } from "../supabase/functions/_shared/trial-tips.ts";
test("only valid first-week days produce fixed service email content", () => {
  for (const invalid of [0, 8, 2.5, "1", null, {}, NaN])
    assert.equal(trialTipPayload(invalid), null);
  const messages = Array.from({ length: 7 }, (_, i) => trialTipPayload(i + 1).message);
  assert.equal(new Set(messages).size, 7);
  assert.match(messages[1], /QR/);
  for (const message of messages) assert.match(message, /Stop email tips/);
});
test("all three PDF downloads have a matching guide and a complete file", () => {
  for (const slug of ["opening-checklist", "allergen-matrix", "temperature-logs"]) {
    assert.ok(SOLUTIONS.some((guide) => guide.slug === slug));
    const pdf = read("public/downloads/haccora-" + slug + ".pdf");
    assert.ok(pdf.startsWith("%PDF-") && pdf.trimEnd().endsWith("%%EOF"));
  }
});
