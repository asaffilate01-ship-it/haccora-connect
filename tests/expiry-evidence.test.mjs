import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const code = ts.transpileModule(read("../src/lib/expiry-evidence.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  EXPIRY_PAGE_SIZE,
  validExpiryDate,
  expiryDays,
  expiryBand,
  expiryQuantity,
  verifyExpiryPage,
  confirmsExpiryWrite,
} = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const scope = { organizationId: "company-a", locationId: "kitchen-a" };
const today = "2026-12-03";
const row = {
  id: "item-a",
  user_id: "user-a",
  organization_id: scope.organizationId,
  location_id: scope.locationId,
  name: "Prepared food",
  location: "Fridge 1",
  batch: "LOT-1",
  qty: 2,
  unit: "kg",
  expires_on: today,
  status: "active",
};

test("use-by dates have strict calendar validity and inclusive three-day bands", () => {
  assert.equal(validExpiryDate("2028-02-29"), true);
  for (const date of ["2026-02-29", "2026-04-31", "2026-2-3", "bad", null]) {
    assert.equal(validExpiryDate(date), false);
  }
  assert.equal(expiryBand("2026-12-02", today), "expired");
  assert.equal(expiryBand(today, today), "soon");
  assert.equal(expiryBand("2026-12-06", today), "soon");
  assert.equal(expiryBand("2026-12-07", today), "ok");
  assert.equal(expiryDays("2026-03-30", "2026-03-28"), 2);
  assert.equal(expiryDays("2026-10-26", "2026-10-24"), 2);
});

test("blank quantity stays absent and invalid decimals are not silently coerced", () => {
  assert.equal(expiryQuantity(""), null);
  assert.equal(expiryQuantity(" 2.50 "), 2.5);
  for (const input of ["-1", "0", "NaN", "Infinity", "1e3", "0x10", "1,2", "1.2.3"]) {
    assert.equal(expiryQuantity(input), undefined);
  }
});

test("selected kitchen evidence rejects other sites, missing scope and wrong filters", () => {
  assert.deepEqual(verifyExpiryPage([row], 1, scope, "soon", today, 0), [row]);
  for (const patch of [
    { organization_id: "company-b" },
    { location_id: null },
    { location_id: "kitchen-b" },
    { status: "removed" },
    { expires_on: "invalid" },
    { expires_on: "2026-12-07" },
    { id: "" },
    { qty: NaN },
  ]) {
    assert.throws(() => verifyExpiryPage([{ ...row, ...patch }], 1, scope, "soon", today, 0));
  }
});

test("exact counts and stable paging reject truncated and duplicate evidence", () => {
  assert.equal(EXPIRY_PAGE_SIZE, 50);
  const first = Array.from({ length: 50 }, (_, i) => ({ ...row, id: String(i) }));
  assert.equal(verifyExpiryPage(first, 201, scope, "all", today, 0).length, 50);
  assert.equal(verifyExpiryPage([row], 201, scope, "all", today, 4).length, 1);
  assert.throws(() => verifyExpiryPage(first.slice(1), 201, scope, "all", today, 0));
  assert.throws(() => verifyExpiryPage([row, row], 2, scope, "all", today, 0));
  assert.throws(() => verifyExpiryPage([], null, scope, "all", today, 0));
});

test("write confirmation requires the exact identity, scope and resulting state", () => {
  assert.equal(confirmsExpiryWrite(row, row.id, scope, "active"), true);
  assert.equal(confirmsExpiryWrite(row, row.id, scope, "removed"), false);
  assert.equal(confirmsExpiryWrite({ ...row, status: "removed" }, row.id, scope, "removed"), true);
  assert.equal(
    confirmsExpiryWrite({ ...row, location_id: "other" }, row.id, scope, "active"),
    false,
  );
  assert.equal(confirmsExpiryWrite(null, row.id, scope, "active"), false);
});

test("web register uses selected-site counts, read-only inspections and confirmed archives", () => {
  const page = read("../src/routes/app.expiry.tsx");
  assert.match(page, /operationalDate\(new Date\(\), "Europe\/London"\)/);
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /\.eq\("location_id", locationId\)/);
  assert.match(page, /count: "exact"/);
  assert.match(page, /verifyExpiryPage\(/);
  assert.match(page, /readOnly=\{user.role === "inspector"\}/);
  assert.match(page, /confirmsExpiryWrite\(result.data, row.id, scope, "removed"\)/);
  assert.match(page, /pendingId \?\? crypto.randomUUID\(\)/);
  assert.doesNotMatch(page, /\.limit\(200\)|\.delete\(/);
});
