import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  reconcileManagedEvidence,
  requirementsFromSql,
} from "../scripts/managed-reconciliation-evidence.mjs";

const version = "20261201120000";
const other = "20261202220000";
const remoteOnly = "20260803173722";
const name = "public.corrective_action_events";
const fn = "public.transition_corrective_action(uuid,text,text,jsonb)";
const requirements = requirementsFromSql(
  "VALUES ('corrective-action-transition', '" +
    version +
    "', 'rls-table', '" +
    name +
    "'), ('corrective-action-transition', '" +
    version +
    "', 'function', '" +
    fn +
    "')",
);

function fixture() {
  return [
    {
      feature: "corrective-action-transition",
      version,
      required_objects: 2,
      present_objects: 2,
      catalogue_ready: true,
      missing_objects: [],
      absent_objects: [],
      security_or_type_mismatches: [],
      object_diagnostics: [
        {
          object: name,
          kind: "rls-table",
          present: true,
          absent: false,
          rls_enabled: true,
          anonymous_select: false,
          policy_count: 2,
        },
        {
          object: fn,
          kind: "function",
          present: true,
          absent: false,
          anonymous_execute: false,
          security_definer: true,
        },
      ],
    },
  ];
}

test("production catalogue requirements include all current advanced groups", async () => {
  const sql = await readFile(
    new URL("../scripts/audit-production-schema.sql", import.meta.url),
    "utf8",
  );
  const groups = requirementsFromSql(sql);
  assert.equal(groups.size, 18);
  assert.equal(groups.get("dishbee-runtime").objects.size, 5);
  assert.equal(groups.get("omniqora-evidence").objects.size, 4);
  assert.match(sql, /pg_catalog\.has_function_privilege/);
  assert.match(sql, /pg_catalog\.has_table_privilege/);
  assert.match(sql, /security_or_type_mismatches/);
});

test("catalogue completeness and ledger alignment never establish production readiness", () => {
  const result = reconcileManagedEvidence([version], [{ version }], fixture(), requirements);
  assert.equal(result.reconciliationRequired, false);
  assert.equal(result.productionReady, false);
  assert.equal(result.catalogueComplete, 1);
});

test("unrecorded and remote-only versions remain separate from catalogue evidence", () => {
  const result = reconcileManagedEvidence(
    [version, other],
    [{ version: remoteOnly }],
    fixture(),
    requirements,
  );
  assert.deepEqual(result.unrecorded, [version, other]);
  assert.deepEqual(result.remoteOnly, [remoteOnly]);
  assert.equal(result.groups[0].catalogueComplete, true);
  assert.equal(result.groups[0].recorded, false);
  assert.equal(result.reconciliationRequired, true);
});

test("missing object and disabled RLS remain distinct reconciliation blockers", () => {
  const data = fixture();
  const row = data[0];
  row.present_objects = 0;
  row.catalogue_ready = false;
  row.missing_objects = [name, fn];
  row.absent_objects = [fn];
  row.security_or_type_mismatches = [name];
  Object.assign(row.object_diagnostics[0], { rls_enabled: false, present: false });
  Object.assign(row.object_diagnostics[1], { present: false, absent: true });
  const result = reconcileManagedEvidence([version], [{ version }], data, requirements);
  assert.deepEqual(result.groups[0].absent, [fn]);
  assert.deepEqual(result.groups[0].mismatch, [name]);
  assert.equal(result.reconciliationRequired, true);
});

test("unexpected anonymous access is review evidence even with all objects present", () => {
  const data = fixture();
  data[0].object_diagnostics[1].anonymous_execute = true;
  const result = reconcileManagedEvidence([version], [{ version }], data, requirements);
  assert.deepEqual(result.groups[0].anonymousGrantReview, [fn]);
  assert.equal(result.reconciliationRequired, true);
});

test("missing, duplicate, malformed and inconsistent evidence fails closed", () => {
  const check = (data, ledger = [{ version }], local = [version]) =>
    assert.throws(
      () => reconcileManagedEvidence(local, ledger, data, requirements),
      /Invalid or incomplete reconciliation evidence/,
    );
  check([]);
  check([...fixture(), ...fixture()]);
  check(fixture(), []);
  check(fixture(), [{ version }, { version }]);
  check(fixture(), [{ version }], [version, version]);
  const malformed = fixture();
  malformed[0].object_diagnostics[0].present = false;
  check(malformed);
  const wrongCount = fixture();
  wrongCount[0].present_objects = 1;
  check(wrongCount);
  const wrongName = fixture();
  wrongName[0].object_diagnostics[0].object = "public.unrelated";
  check(wrongName);
});
