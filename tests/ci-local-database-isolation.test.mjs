import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  cleaningBoundaryVersion,
  dishbeeBaseline,
  localConfig,
  selectMigrationFiles,
  stockLedgerVersion,
} from "../scripts/prepare-ci-local-database.mjs";

const files = [
  "20261004071500_dishbee_compliance_runtime.sql",
  "20260927090000_shared_core_tenant_setup.sql",
  "20261004013000_omniqora_platform_bridge.sql",
  "20261004200500_dishbee_runtime_owner_setup.sql",
  "20261205194452_training_private_media.sql",
];

test("historical repair CI retains predecessors but excludes Dishbee and later migrations", () => {
  assert.equal(dishbeeBaseline, "20261004013000");
  assert.deepEqual(selectMigrationFiles(files, "dishbee"), [files[1], files[2]]);
  assert.deepEqual(selectMigrationFiles(files, "full"), [...files].sort());
  assert.throws(() => selectMigrationFiles([files[0]], "dishbee"));
  assert.throws(() => selectMigrationFiles(["bad.sql", ...files], "full"));
  assert.throws(() => selectMigrationFiles(files, "production"));
});

test("disposable configuration rejects hosted identities and colliding ports", () => {
  const project = "haccora_ci_" + "a".repeat(24);
  assert.match(localConfig(project, 15432, 15433), /port = 15432\nshadow_port = 15433/);
  assert.throws(() => localConfig("dbjbhemmtdkzulsxfvmi", 15432, 15433));
  assert.throws(() => localConfig(project, 15432, 15432));
  assert.throws(() => localConfig(project, 0, 15433));
  assert.throws(() => localConfig(project, 65536, 15433));
});

test("all CI database jobs use disposable paths and preserve full migration and tenant checks", async () => {
  const workflow = await readFile(
    new URL("../.github/workflows/database.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /prepare-ci-local-database\.mjs full/);
  assert.match(workflow, /prepare-ci-local-database\.mjs dishbee/);
  assert.match(workflow, /prepare-ci-local-database\.mjs cleaning/);
  assert.match(workflow, /docker exec -i "\$HACCORA_CI_DB_CONTAINER" psql -X -v ON_ERROR_STOP=1/);
  assert.match(workflow, /Dishbee candidate blocked: existing relation/);
  assert.match(workflow, /Cleaning candidate blocked: existing site helper/);
  assert.match(workflow, /prepare-ci-local-database\.mjs stock/);
  assert.match(workflow, /Stock candidate blocked: existing helper or trigger routine/);
  assert.equal((workflow.match(/supabase test db/g) ?? []).length, 4);
  assert.doesNotMatch(workflow, /--linked|--db-url|supabase link/);
});

test("cleaning repair fixture excludes the boundary migration and all its successors", () => {
  const boundary = cleaningBoundaryVersion + "_cleaning_kitchen_permissions.sql";
  const source = [...files, boundary];
  assert.deepEqual(selectMigrationFiles(source, "cleaning"), [...files].sort().slice(0, 4));
  assert.throws(() => selectMigrationFiles(files, "cleaning"));
});

test("stock repair replay excludes the stock ledger and all successors", () => {
  const boundary = stockLedgerVersion + "_stock_adjustment_ledger.sql";
  const source = [...files, boundary];
  assert.deepEqual(selectMigrationFiles(source, "stock"), [...files].sort().slice(0, 4));
  assert.throws(() => selectMigrationFiles(files, "stock"));
});
