import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/supplier-directory.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { supplierCertificateState, matchesSupplier } = await import(
  "data:text/javascript;base64," + Buffer.from(code).toString("base64")
);

test("supplier expiry review distinguishes calendar boundaries and missing evidence", () => {
  const state = (expiry) => supplierCertificateState(expiry, "2026-11-29", "2026-12-29");
  assert.equal(state(null), "missing");
  assert.equal(state("2026-02-30"), "invalid");
  assert.equal(state("2026-11-28"), "expired");
  assert.equal(state("2026-11-29"), "expiring");
  assert.equal(state("2026-12-29"), "expiring");
  assert.equal(state("2026-12-30"), "later");
});

test("supplier filters never confuse missing dates with current certificates", () => {
  const supplier = {
    name: "Fresh Produce",
    category: "Vegetables",
    contact: null,
    email: null,
    status: "pending",
    cert_expires_on: null,
  };
  const matches = (query, filter) =>
    matchesSupplier(supplier, query, filter, "2026-11-29", "2026-12-29");
  assert.equal(matches("fresh vegetables", "needs-review"), true);
  assert.equal(matches("fresh", "pending"), true);
  assert.equal(matches("meat", "all"), false);
  assert.equal(
    matchesSupplier(
      { ...supplier, cert_expires_on: "2027-01-01" },
      "",
      "needs-review",
      "2026-11-29",
      "2026-12-29",
    ),
    false,
  );
});

test("supplier directory uses bounded complete tenant evidence and confirmed pending creation", async () => {
  const page = await readFile(new URL("../src/routes/app.suppliers.tsx", import.meta.url), "utf8");
  assert.match(page, /readEvidencePages<unknown>/);
  assert.match(page, /\.eq\("organization_id", organizationId\)/);
  assert.match(page, /\.range\(from, to\)/);
  assert.match(page, /request === requestId.current/);
  assert.match(page, /Supplier evidence is unavailable/);
  assert.match(page, /status: "pending"/);
  assert.match(page, /Object.entries\(values\).every/);
  assert.doesNotMatch(page, /\.delete\(/);
});
