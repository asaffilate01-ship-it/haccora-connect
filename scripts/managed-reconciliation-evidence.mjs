import { readFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const versionPattern = /^\d{14}$/;
const fail = () => {
  throw new Error("Invalid or incomplete reconciliation evidence");
};

function uniqueVersions(values) {
  if (
    !Array.isArray(values) ||
    values.length === 0 ||
    values.some((v) => typeof v !== "string" || !versionPattern.test(v)) ||
    new Set(values).size !== values.length
  ) {
    fail();
  }
  return new Set(values);
}

export function requirementsFromSql(sql) {
  const groups = new Map();
  for (const [, feature, version, kind, name] of sql.matchAll(
    /\('([a-z-]+)', '(\d{14})', '(rls-table|function)', '(public\.[^']+)'\)/g,
  )) {
    const group = groups.get(feature) ?? { version, objects: new Map() };
    if (group.version !== version || group.objects.has(name)) fail();
    group.objects.set(name, kind);
    groups.set(feature, group);
  }
  if (groups.size === 0) fail();
  return groups;
}

export function reconcileManagedEvidence(localVersions, ledger, audit, requirements) {
  const local = uniqueVersions(localVersions);
  const remote = uniqueVersions(ledger?.map?.((row) => row?.version));
  if (
    !(requirements instanceof Map) ||
    requirements.size === 0 ||
    !Array.isArray(audit) ||
    audit.length !== requirements.size
  ) {
    fail();
  }
  const seen = new Set();
  const groups = [];
  for (const row of audit) {
    const expected = requirements.get(row?.feature);
    if (
      !expected ||
      seen.has(row.feature) ||
      row.version !== expected.version ||
      !local.has(row.version) ||
      row.required_objects !== expected.objects.size ||
      !Array.isArray(row.object_diagnostics) ||
      row.object_diagnostics.length !== expected.objects.size
    ) {
      fail();
    }
    seen.add(row.feature);
    const names = new Set();
    const absent = [];
    const mismatch = [];
    const review = [];
    for (const object of row.object_diagnostics) {
      if (
        !object ||
        !expected.objects.has(object.object) ||
        expected.objects.get(object.object) !== object.kind ||
        names.has(object.object) ||
        typeof object.present !== "boolean" ||
        typeof object.absent !== "boolean" ||
        (object.absent && object.present)
      ) {
        fail();
      }
      names.add(object.object);
      if (object.absent) {
        absent.push(object.object);
      } else if (object.kind === "rls-table") {
        if (typeof object.rls_enabled !== "boolean" || object.present !== object.rls_enabled) {
          fail();
        }
        if (
          object.present &&
          (typeof object.anonymous_select !== "boolean" ||
            !Number.isSafeInteger(object.policy_count) ||
            object.policy_count < 0)
        ) {
          fail();
        }
      } else if (
        !object.present ||
        typeof object.anonymous_execute !== "boolean" ||
        typeof object.security_definer !== "boolean"
      ) {
        fail();
      }
      if (!object.absent && !object.present) mismatch.push(object.object);
      if (object.anonymous_select === true || object.anonymous_execute === true) {
        review.push(object.object);
      }
    }
    const missing = [...absent, ...mismatch];
    const present = expected.objects.size - missing.length;
    const sameNames = (actual, wanted) =>
      Array.isArray(actual) &&
      actual.length === wanted.length &&
      new Set(actual).size === wanted.length &&
      actual.every((name) => wanted.includes(name));
    if (
      row.present_objects !== present ||
      row.catalogue_ready !== (missing.length === 0) ||
      !sameNames(row.missing_objects, missing) ||
      !sameNames(row.absent_objects, absent) ||
      !sameNames(row.security_or_type_mismatches, mismatch)
    ) {
      fail();
    }
    groups.push({
      feature: row.feature,
      version: row.version,
      recorded: remote.has(row.version),
      catalogueComplete: missing.length === 0,
      absent,
      mismatch,
      anonymousGrantReview: review,
    });
  }
  const matched = [...local].filter((version) => remote.has(version)).sort();
  const unrecorded = [...local].filter((version) => !remote.has(version)).sort();
  const remoteOnly = [...remote].filter((version) => !local.has(version)).sort();
  return {
    schemaVersion: 1,
    repositoryMigrationCount: local.size,
    remoteMigrationCount: remote.size,
    matched,
    unrecorded,
    remoteOnly,
    groups: groups.sort((a, b) => a.feature.localeCompare(b.feature)),
    catalogueComplete: groups.filter((group) => group.catalogueComplete).length,
    reconciliationRequired:
      unrecorded.length > 0 ||
      remoteOnly.length > 0 ||
      groups.some((group) => !group.catalogueComplete || group.anonymousGrantReview.length > 0),
    // A catalogue/ledger check is never proof of deployment or behavioural acceptance.
    productionReady: false,
  };
}

async function main() {
  const [ledgerFile, auditFile] = process.argv.slice(2);
  if (!ledgerFile || !auditFile || process.argv.length !== 4) {
    throw new Error(
      "Usage: node scripts/managed-reconciliation-evidence.mjs ledger.json audit.json",
    );
  }
  const sql = await readFile("scripts/audit-production-schema.sql", "utf8");
  const files = (await readdir("supabase/migrations")).filter((file) => file.endsWith(".sql"));
  if (files.some((file) => !/^\d{14}_.+\.sql$/.test(file))) fail();
  const ledger = JSON.parse(await readFile(ledgerFile, "utf8"));
  const audit = JSON.parse(await readFile(auditFile, "utf8"));
  const report = reconcileManagedEvidence(
    files.map((file) => file.slice(0, 14)),
    ledger,
    audit,
    requirementsFromSql(sql),
  );
  console.log(JSON.stringify(report, null, 2));
  if (report.reconciliationRequired) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch {
    console.error("Reconciliation evidence invalid or unavailable; no release conclusion.");
    process.exitCode = 1;
  }
}
