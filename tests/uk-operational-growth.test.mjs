import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  parseCheckDraft,
  verifyCheckRecord,
  mayCompleteCheck,
  matchesCheckSubmission,
} from "../shared/check-evidence.ts";
import { orderBatchReview, batchExpiryLabel } from "../shared/batch-review.ts";
import { SOLUTIONS, getSolution, worksheetCsv } from "../src/lib/solution-catalog.ts";
import { pilotMappingEvidence, pilotReviewText } from "../src/lib/partner-pilots.ts";

const scope = { organizationId: "org", locationId: "site" };
const row = {
  id: "check",
  organization_id: "org",
  location_id: "site",
  user_id: "actor",
  title: "Open",
  kind: "opening",
  status: "pending",
  note: null,
  created_at: "2026-12-17T12:00:00Z",
  completed_at: null,
  idempotency_key: "check",
};
test("check drafts reject malformed formats, scope and false completion", () => {
  assert.deepEqual(parseCheckDraft(" Open ", "opening", "  "), {
    title: "Open",
    kind: "opening",
    note: null,
  });
  for (const args of [
    ["", "daily", ""],
    ["x", "bad", ""],
    ["x".repeat(161), "daily", ""],
    ["x", "daily", "x".repeat(501)],
  ])
    assert.throws(() => parseCheckDraft(...args));
  assert.deepEqual(verifyCheckRecord(row, scope), row);
  for (const bad of [
    { ...row, location_id: "foreign-site" },
    { ...row, organization_id: "foreign" },
    { ...row, status: "completed" },
  ])
    assert.throws(() => verifyCheckRecord(bad, scope));
  assert.equal(mayCompleteCheck(row, scope, "actor", true), true);
  assert.equal(mayCompleteCheck(row, scope, "other", true), false);
  assert.equal(mayCompleteCheck(row, scope, "actor", false), false);
  assert.equal(matchesCheckSubmission(null, scope, { status: "completed" }), false);
  assert.equal(
    matchesCheckSubmission(
      { ...row, status: "completed", completed_at: "2026-12-17T12:05:00Z" },
      scope,
      { id: "check", status: "completed" },
    ),
    true,
  );
});
test("expiry priority preserves historical associations and does not alter evidence", () => {
  const rows = [
    {
      id: "late",
      linked: true,
      product_name: "Flour",
      batch_code: "A",
      expires_on: "2026-12-22",
      unit_snapshot: "kg",
    },
    {
      id: "old",
      linked: false,
      product_name: "Flour",
      batch_code: "B",
      expires_on: "2026-12-15",
      unit_snapshot: "kg",
    },
    {
      id: "early",
      linked: true,
      product_name: "Flour",
      batch_code: "C",
      expires_on: "2026-12-17",
      unit_snapshot: "kg",
    },
  ];
  assert.deepEqual(
    orderBatchReview(rows, "assigned", "flour kg").map((v) => v.id),
    ["early", "late"],
  );
  assert.deepEqual(
    orderBatchReview(rows, "historical", "B").map((v) => v.id),
    ["old"],
  );
  assert.equal(batchExpiryLabel(rows[1], "2026-12-17", "2026-12-24"), "Historical association");
  assert.equal(batchExpiryLabel(rows[2], "2026-12-17", "2026-12-24"), "Recorded date is today");
  assert.equal(rows[0].id, "late");
});
test("public solution catalog is unique and worksheets contain blank headers only", () => {
  assert.equal(SOLUTIONS.length, 12);
  assert.equal(new Set(SOLUTIONS.map((item) => item.slug)).size, 12);
  assert.equal(getSolution("__proto__"), undefined);
  for (const item of SOLUTIONS) {
    assert.equal(getSolution(item.slug), item);
    assert.equal(worksheetCsv(item).trim().split("\n").length, 1);
    assert.equal(worksheetCsv(item).split(",").length, item.fields.length);
    assert.ok(item.caveat.length > 20);
  }
});
test("pilot review never confuses an active mapping with a verified partner", () => {
  const runtime = {
    status: "live",
    lastError: null,
    locations: [{ haccoraLocationId: "site", active: true }],
  };
  assert.equal(pilotMappingEvidence(false, runtime, "site"), "Mapping status unavailable");
  assert.match(pilotMappingEvidence(true, runtime, "site"), /partner delivery not verified/);
  assert.match(pilotMappingEvidence(true, runtime, "other"), /No mapping reported/);
  const doc = pilotReviewText("dulcis", "Kitchen", pilotMappingEvidence(true, runtime, "site"));
  assert.match(doc, /No activation, customer data or credentials/);
  assert.match(doc, /specification versions/);
});
test("both check writers scope mutations and look for an actual acknowledgement", async () => {
  for (const file of ["src/routes/app.checks.tsx", "mobile/components/PendingChecks.tsx"]) {
    const source = await readFile(new URL("../" + file, import.meta.url), "utf8");
    assert.match(source, /\.eq\("organization_id", organizationId\)/);
    assert.match(source, /\.eq\("location_id", locationId\)/);
    assert.match(source, /\.eq\("user_id", actor\)/);
    assert.match(source, /\.eq\("status", "pending"\)/);
    assert.match(source, /matchesCheckSubmission\(/);
  }
});
test("Metro-local evidence helpers match their web counterparts byte for byte", async () => {
  for (const name of ["check-evidence.ts", "batch-review.ts"]) {
    assert.equal(
      await readFile(new URL("../shared/" + name, import.meta.url), "utf8"),
      await readFile(new URL("../mobile/lib/" + name, import.meta.url), "utf8"),
    );
  }
});
