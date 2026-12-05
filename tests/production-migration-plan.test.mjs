import assert from "node:assert/strict";
import test from "node:test";
import { assessMigrationPlan } from "../scripts/plan-production-migrations.mjs";

const versions = ["20260101000000", "20260102000000", "20260103000000", "20260104000000"];
const files = versions.map((version) => version + "_migration.sql");
const ledger = (rows) => rows.map(([a, b]) => (a ?? "") + " | " + (b ?? "") + " | time").join("\n");

test("only a contiguous forward suffix is eligible for direct production deployment", () => {
  const safe = assessMigrationPlan(
    files,
    ledger(versions.map((version, i) => [version, i < 2 ? version : null])),
  );
  assert.equal(safe.safe, true);
  assert.deepEqual(safe.pending, versions.slice(2));
  assert.equal(assessMigrationPlan(files, ledger(versions.map((v) => [v, v]))).safe, true);
  const gap = assessMigrationPlan(
    files,
    ledger(versions.map((version, i) => [version, i === 1 ? null : version])),
  );
  assert.equal(gap.safe, false);
  assert.deepEqual(gap.historicalGaps, [versions[1]]);
});

test("remote-only, duplicate, incomplete and uninitialised histories fail closed", () => {
  const full = versions.map((version) => [version, version]);
  for (const rows of [
    [...full, [null, "20260105000000"]],
    [...full, full[0]],
    full.slice(0, 2),
    versions.map((version) => [version, null]),
    [[versions[0], versions[1]], ...full.slice(1)],
  ]) {
    assert.equal(assessMigrationPlan(files, ledger(rows)).safe, false);
  }
  assert.equal(assessMigrationPlan(files, "not a ledger").safe, false);
});
