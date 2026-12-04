import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const source = read("../src/lib/goods-in-evidence.ts");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { validateDelivery, confirmsDeliveryWrite, validDeliveryDate } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

const today = "2026-12-03";
const input = {
  supplier: "Supplier A",
  product: "Chilled food",
  quantity: "2.5",
  unit: "kg",
  delivery_temp_c: "5",
  use_by: today,
  best_before: "",
  delivery_reference: "REF-1",
  packaging_ok: true,
  condition_ok: true,
  allergen_label_ok: true,
  corrective_action: "",
};
const check = (patch = {}, status = "accepted") =>
  validateDelivery({ ...input, ...patch }, status, today);

test("web and native use identical delivery validation", () => {
  assert.equal(read("../mobile/lib/goods-in-evidence.ts"), source);
});

test("receiving requires explicit successful checks and does not infer safety from blanks", () => {
  assert.equal(check().ok, true);
  assert.equal(check({ delivery_temp_c: "" }).tempOk, null);
  for (const field of ["packaging_ok", "condition_ok", "allergen_label_ok"]) {
    assert.equal(check({ [field]: false }).ok, false);
  }
  assert.equal(check({ delivery_temp_c: "8.01" }).ok, false);
});

test("numeric inputs distinguish blank, zero and invalid values", () => {
  assert.equal(check({ delivery_temp_c: "0" }).temperature, 0);
  assert.equal(check({ quantity: "2,5" }).quantity, 2.5);
  assert.equal(check({ quantity: "" }).quantity, null);
  for (const quantity of ["0", "-1", "Infinity", "1e3", "2kg", "1,2,3"]) {
    assert.equal(check({ quantity }).ok, false);
  }
  assert.equal(check({ unit: "" }).ok, false);
  for (const delivery_temp_c of ["8C", "1e1", "NaN", "-101", "301"]) {
    assert.equal(check({ delivery_temp_c }).ok, false);
  }
});

test("calendar dates must exist; expired use-by dates block acceptance only", () => {
  assert.equal(validDeliveryDate("2028-02-29"), true);
  assert.equal(validDeliveryDate("2026-02-29"), false);
  assert.equal(check({ use_by: "2026-12-02" }).ok, false);
  assert.equal(check({ use_by: "2026-12-03" }).ok, true);
  assert.equal(check({ best_before: "2026-02-30" }).ok, false);
  assert.equal(
    check({ use_by: "2026-12-02", corrective_action: "Returned to supplier" }, "rejected").ok,
    true,
  );
});

test("failed and partial receipts retain corrective action without guessing stock quantities", () => {
  assert.equal(check({ condition_ok: false }, "rejected").ok, false);
  assert.equal(check({ corrective_action: "  " }, "partial").ok, false);
  const result = check({ condition_ok: false, corrective_action: " Quarantined " }, "rejected");
  assert.equal(result.ok, true);
  assert.equal(result.correctiveAction, "Quarantined");
  assert.equal(check({ delivery_reference: "x".repeat(161) }).ok, false);
});

test("receipt save confirmation checks the exact scope, actor and recorded values", () => {
  const record = {
    id: "receipt-a",
    organization_id: "company-a",
    location_id: "site-a",
    user_id: "user-a",
    status: "accepted",
    quantity: 2.5,
  };
  assert.equal(confirmsDeliveryWrite(record, record), true);
  for (const patch of [
    { id: "other" },
    { organization_id: "other" },
    { location_id: "other" },
    { user_id: "other" },
    { status: "rejected" },
    { quantity: 3 },
  ]) {
    assert.equal(confirmsDeliveryWrite({ ...record, ...patch }, record), false);
  }
  assert.equal(confirmsDeliveryWrite(null, record), false);
});

test("receiving is scoped, retries preserve receipt identity and offline upload rechecks access", () => {
  const web = read("../src/routes/app.goodsin.tsx");
  const native = read("../mobile/app/goods-in.tsx");
  const queue = read("../mobile/lib/offline-queue.ts");
  assert.match(web, /\.eq\("organization_id", organizationId\)/);
  assert.match(web, /\.eq\("location_id", locationId\)/);
  assert.match(web, /confirmsDeliveryWrite\(saved, values\)/);
  assert.match(web, /expiredRetry/);
  assert.match(web, /finally \{/);
  assert.match(native, /validateDelivery\(input/);
  assert.match(native, /writeLock\.current/);
  assert.match(queue, /job.table === "goods_in_logs"/);
  assert.match(queue, /workspace.location_id !== job.payload.location_id/);
  assert.match(queue, /workspace.action_permissions.includes\("purchasing.receive"\)/);
});
