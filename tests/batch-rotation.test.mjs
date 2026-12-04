import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = ts.transpileModule(read("../src/lib/batch-rotation.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { reviewRotation } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

const scope = { organizationId: "org-a", locationId: "kitchen-a" };
const lot = {
  id: "a",
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  ingredient_id: "ingredient-a",
  supplier_name: "Supplier",
  product_name: "Food",
  batch_code: "LOT-1",
  delivery_reference: "REF-1",
  received_at: "2026-12-01T10:00:00Z",
  use_by: "2026-12-08",
  status: "available",
};
const today = "2026-12-04";
const now = Date.parse("2026-12-04T12:00:00Z");
const review = (rows, mode = "fefo") => reviewRotation(rows, scope, today, now, mode);
const ids = (rows) => rows.map(({ lot }) => lot.id);

test("rotation isolates held, expired, invalid and missing dates from dated lots", () => {
  const rows = review([
    lot,
    { ...lot, id: "held", status: "quarantined", use_by: null },
    { ...lot, id: "past", use_by: "2026-12-03" },
    { ...lot, id: "invalid", use_by: "2026-02-30" },
    { ...lot, id: "missing", use_by: null },
    { ...lot, id: "today", use_by: today },
  ]);
  assert.deepEqual(ids(rows), ["held", "past", "invalid", "missing", "today", "a"]);
  assert.deepEqual(rows.map((row) => row.band), [
    "held",
    "expired",
    "date-review",
    "undated",
    "soon",
    "dated",
  ]);
  assert.equal(rows[4].days, 0);
});

test("FEFO and FIFO differ only within the same ingredient's dated records", () => {
  const rows = [
    lot,
    { ...lot, id: "b", received_at: "2026-12-02T10:00:00Z", use_by: "2026-12-05" },
    { ...lot, id: "c", ingredient_id: "ingredient-b", use_by: today },
    { ...lot, id: "d", use_by: "2026-12-07", received_at: "2026-11-30T10:00:00Z" },
  ];
  assert.deepEqual(ids(review(rows)), ["b", "d", "a", "c"]);
  assert.deepEqual(ids(review(rows, "fifo")), ["d", "a", "b", "c"]);
});

test("invalid and future receipt times never enter the dated rotation group", () => {
  for (const received_at of ["invalid", "2026-12-04T10:00:00", "2026-12-05T10:00:00Z"]) {
    assert.equal(review([{ ...lot, received_at }])[0].band, "date-review");
  }
  assert.equal(review([{ ...lot, use_by: "2026-12-07" }])[0].band, "soon");
});

test("cross-site or ambiguous lot identities fail the entire rotation review", () => {
  for (const patch of [
    { organization_id: "other" },
    { location_id: null },
    { status: "released" },
    { ingredient_id: "" },
    { delivery_reference: "" },
  ]) {
    assert.throws(() => review([{ ...lot, ...patch }]));
  }
  assert.throws(() => review([lot, lot]));
  assert.throws(() => reviewRotation([lot], scope, "2026-02-30", now, "fefo"));
});

test("rotation is read-only and opens existing lot investigation without stock promises", () => {
  const component = read("../src/components/traceability/BatchRotationReview.tsx");
  const route = read("../src/routes/app.traceability.tsx");
  assert.match(component, /Europe\/London/);
  assert.match(component, /not a live stock balance/);
  assert.doesNotMatch(component, /\.insert\(|\.update\(|\.rpc\(/);
  assert.match(route, /<BatchRotationReview/);
  assert.match(route, /id="lot-investigation"/);
  assert.match(route, /Discard the unsaved order or hold details/);
});
