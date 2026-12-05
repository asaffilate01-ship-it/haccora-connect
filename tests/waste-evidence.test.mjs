import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = ts.transpileModule(read("../src/lib/waste-evidence.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { parseWasteForm, verifyWastePeriod, confirmsWasteWrite, summarizeWaste, recordedGbp } =
  await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const scope = { organizationId: "org-a", locationId: "kitchen-a" };
const period = { start: "2026-12-01T00:00:00Z", end: "2026-12-08T00:00:00Z" };
const row = {
  id: "waste-a",
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  user_id: "user-a",
  item: "Bread",
  qty: 1.5,
  unit: "kg",
  reason: "Over-prep",
  note: null,
  cost_gbp: 2.35,
  cost_eur: null,
  source_currency: "GBP",
  logged_at: "2026-12-04T10:00:00Z",
};
const form = {
  item: "Bread",
  qty: "1.50",
  unit: "kg",
  reason: "Over-prep",
  note: "",
  cost: "2.35",
};

test("waste capture rejects blank, nonpositive, malformed or excessive quantities", () => {
  for (const qty of ["", "0", "-1", "2kg", "1e3", "Infinity", "1.234", "100000000"]) {
    assert.equal(parseWasteForm({ ...form, qty }), null);
  }
  assert.equal(parseWasteForm({ ...form, unit: "" }), null);
  assert.equal(parseWasteForm({ ...form, reason: "" }), null);
  assert.equal(parseWasteForm({ ...form, reason: "Other" }), null);
  assert.equal(parseWasteForm({ ...form, reason: "Other", note: "Damaged pack" }).qty, 1.5);
});

test("optional costs distinguish recorded zero from missing and reject ambiguous values", () => {
  assert.equal(parseWasteForm({ ...form, cost: "" }).cost_gbp, null);
  assert.equal(parseWasteForm({ ...form, cost: "0" }).cost_gbp, 0);
  assert.equal(parseWasteForm({ ...form, cost: "2,35" }).cost_gbp, 2.35);
  assert.equal(parseWasteForm({ ...form, cost: "2.351" }), null);
  assert.equal(parseWasteForm({ ...form, cost: "-1" }), null);
  assert.equal(parseWasteForm(form).cost_eur, null);
  assert.equal(parseWasteForm(form).source_currency, "GBP");
});

test("period reads reject mismatched kitchens, duplicate IDs and invalid evidence", () => {
  assert.deepEqual(verifyWastePeriod([row], scope, period), [row]);
  for (const patch of [
    { organization_id: "other" },
    { location_id: "other" },
    { qty: -1 },
    { qty: "2" },
    { cost_gbp: NaN },
    { cost_gbp: 1.234 },
    { unit: "" },
    { logged_at: period.end },
  ]) {
    assert.throws(() => verifyWastePeriod([{ ...row, ...patch }], scope, period));
  }
  assert.throws(() => verifyWastePeriod([row, row], scope, period));
  assert.equal(verifyWastePeriod([{ ...row, logged_at: period.start }], scope, period).length, 1);
});

test("mixed units and currencies are never combined into misleading totals", () => {
  const rows = [
    row,
    { ...row, id: "b", unit: "litre", qty: 3, cost_gbp: 0 },
    { ...row, id: "c", qty: 2, cost_gbp: null, cost_eur: 10, source_currency: "EUR" },
    { ...row, id: "d", unit: "portions", qty: 4, cost_gbp: 99, source_currency: null },
    { ...row, id: "e", cost_gbp: null, reason: "Burnt" },
    { ...row, id: "f", qty: 0.5, cost_gbp: 0.65, reason: "Burnt" },
  ];
  const summary = summarizeWaste(verifyWastePeriod(rows, scope, period));
  assert.equal(summary.entries, 6);
  assert.equal(summary.recordedGbp, 3);
  assert.equal(summary.priced, 3);
  assert.equal(summary.unpriced, 3);
  assert.deepEqual(summary.units, [
    ["kg", 5.5],
    ["litre", 3],
    ["portions", 4],
  ]);
  assert.equal(summary.reasons[0].reason, "Over-prep");
  assert.equal(summary.reasons[0].cost, 2.35);
  assert.equal(recordedGbp(rows[3]), null);
});

test("write acknowledgement checks scope, actor and original payload", () => {
  const expected = { ...parseWasteForm(form), id: row.id, user_id: row.user_id };
  assert.equal(confirmsWasteWrite(row, expected, scope), true);
  assert.equal(confirmsWasteWrite({ ...row, qty: 3 }, expected, scope), false);
  assert.equal(confirmsWasteWrite({ ...row, user_id: "other" }, expected, scope), false);
  assert.equal(confirmsWasteWrite({ ...row, location_id: "other" }, expected, scope), false);
  assert.equal(confirmsWasteWrite(null, expected, scope), false);
});

test("waste UI uses exact scoped pages, UK periods and the same identity on retry", () => {
  const route = read("../src/routes/app.waste.tsx");
  assert.match(route, /readEvidencePages\(/);
  assert.match(route, /\.eq\("organization_id", organizationId\)/);
  assert.match(route, /\.eq\("location_id", locationId\)/);
  assert.match(route, /\.gte\("logged_at", window.start\)/);
  assert.match(route, /\.lt\("logged_at", window.end\)/);
  assert.match(route, /Europe\/London/);
  assert.match(route, /pending \?\?/);
  assert.match(route, /confirmsWasteWrite\(saved, values, scope\)/);
  assert.match(route, /Stock balances have not changed/);
  assert.match(route, /sm:grid-cols-2 lg:grid-cols-12/);
  assert.doesNotMatch(route, /\.from\("stock_items"\)/);
});
