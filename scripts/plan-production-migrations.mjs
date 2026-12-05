import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** A direct deployment may append only a contiguous suffix of the committed history. */
export function assessMigrationPlan(files, ledger) {
  const versions = files.filter((file) => /^\d{14}_.+\.sql$/.test(file)).map((f) => f.slice(0, 14));
  versions.sort();
  const local = new Set();
  const remote = new Set();
  const duplicateRows = [];
  const divergentRows = [];
  for (const line of ledger.replace(/\u001b\[[0-9;]*m/g, "").split("\n")) {
    const match = line.match(/^\s*(\d{14})?\s*[│|]\s*(\d{14})?\s*[│|]/);
    if (!match || (!match[1] && !match[2])) continue;
    const [, left, right] = match;
    if ((left && local.has(left)) || (right && remote.has(right))) duplicateRows.push(line.trim());
    if (left) local.add(left);
    if (right) remote.add(right);
    if (left && right && left !== right) divergentRows.push({ local: left, remote: right });
  }
  const expected = new Set(versions);
  const missingLocalRows = versions.filter((version) => !local.has(version));
  const unexpectedLocal = [...local].filter((version) => !expected.has(version));
  const remoteOnly = [...remote].filter((version) => !expected.has(version)).sort();
  const pending = versions.filter((version) => !remote.has(version));
  const latestRemote = [...remote].sort().at(-1) ?? "";
  const historicalGaps = pending.filter((version) => version < latestRemote);
  const safe =
    versions.length > 0 &&
    expected.size === versions.length &&
    remote.size > 0 &&
    missingLocalRows.length === 0 &&
    unexpectedLocal.length === 0 &&
    remoteOnly.length === 0 &&
    historicalGaps.length === 0 &&
    duplicateRows.length === 0 &&
    divergentRows.length === 0;
  return {
    safe,
    expected: versions.length,
    remote: remote.size,
    pending,
    historicalGaps,
    remoteOnly,
    missingLocalRows,
    unexpectedLocal,
    duplicateRows: duplicateRows.length,
    divergentRows,
  };
}

async function main() {
  const files = await readdir("supabase/migrations");
  const ledger = process.env.MIGRATION_LIST_FILE;
  if (!ledger) throw new Error("MIGRATION_LIST_FILE is required");
  const plan = assessMigrationPlan(files, await readFile(ledger, "utf8"));
  const directory = path.resolve(process.env.HACCORA_EVIDENCE_DIR ?? "release-evidence");
  await mkdir(directory, { recursive: true });
  await writeFile(
    path.join(directory, "production-migration-plan.json"),
    JSON.stringify({ checkedAt: new Date().toISOString(), ...plan }, null, 2) + "\n",
  );
  if (!plan.safe) {
    console.error("Migration history diverges or is unverified. Reconcile before deploying.");
    process.exitCode = 1;
    return;
  }
  console.log("Verified append-only migration plan: " + plan.pending.length + " pending.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
