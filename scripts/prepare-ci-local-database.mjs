import { randomUUID } from "node:crypto";
import {
  appendFile,
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const dishbeeBaseline = "20261004013000";
export const cleaningBoundaryVersion = "20261202233000";
export const stockLedgerVersion = "20261203151000";

export function selectMigrationFiles(files, mode) {
  if (!["full", "dishbee", "cleaning", "stock"].includes(mode))
    throw new Error("Invalid CI database mode");
  const ordered = files.filter((file) => /^\d{14}_.+\.sql$/.test(file)).sort();
  if (
    ordered.length === 0 ||
    files.some((file) => file.endsWith(".sql") && !ordered.includes(file))
  ) {
    throw new Error("Invalid migration inventory");
  }
  if (mode === "full") return ordered;
  if (mode === "cleaning" || mode === "stock") {
    const boundary = mode === "cleaning" ? cleaningBoundaryVersion : stockLedgerVersion;
    if (!ordered.some((file) => file.startsWith(boundary + "_"))) {
      throw new Error("Historical boundary migration missing");
    }
    return ordered.filter((file) => file.slice(0, 14) < boundary);
  }
  if (!ordered.some((file) => file.startsWith(dishbeeBaseline + "_"))) {
    throw new Error("Historical baseline missing");
  }
  return ordered.filter((file) => file.slice(0, 14) <= dishbeeBaseline);
}

export function localConfig(project, port, shadowPort) {
  if (
    !/^haccora_ci_[a-f0-9]{24}$/.test(project) ||
    ![port, shadowPort].every(
      (value) => Number.isInteger(value) && value >= 1024 && value <= 65535,
    ) ||
    port === shadowPort
  ) {
    throw new Error("Invalid isolated local database configuration");
  }
  return `project_id = "${project}"\n\n[db]\nport = ${port}\nshadow_port = ${shadowPort}\n`;
}

async function reservePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "0.0.0.0", resolve);
  });
  return { port: server.address().port, server };
}

async function main() {
  if (
    process.env.GITHUB_ACTIONS !== "true" ||
    process.env.RUNNER_OS !== "Linux" ||
    !process.env.RUNNER_TEMP ||
    !process.env.GITHUB_ENV
  ) {
    throw new Error("This preparer is restricted to disposable Linux GitHub Actions jobs");
  }
  const mode = process.argv[2];
  if (process.argv.length !== 3 || !["full", "dishbee", "cleaning", "stock"].includes(mode)) {
    throw new Error("Expected full, dishbee, cleaning or stock CI database mode");
  }
  const source = path.resolve("supabase");
  const files = selectMigrationFiles(await readdir(path.join(source, "migrations")), mode);
  const runnerTemp = await realpath(process.env.RUNNER_TEMP);
  const work = await mkdtemp(path.join(runnerTemp, "haccora-ci-db-"));
  if (/[\r\n]/.test(work)) throw new Error("Invalid disposable path");
  const project = "haccora_ci_" + randomUUID().replaceAll("-", "").slice(0, 24);
  const target = path.join(work, "supabase");
  await mkdir(path.join(target, "migrations"), { recursive: true });
  for (const file of files) {
    await copyFile(path.join(source, "migrations", file), path.join(target, "migrations", file));
  }
  await copyFile(path.join(source, "roles.sql"), path.join(target, "roles.sql"));
  if (mode === "full") {
    await cp(path.join(source, "tests"), path.join(target, "tests"), { recursive: true });
    try {
      await copyFile(path.join(source, "seed.sql"), path.join(target, "seed.sql"));
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  } else if (mode === "cleaning" || mode === "stock") {
    const tests = path.join(target, "tests", "database");
    await mkdir(tests, { recursive: true });
    const fixture =
      mode === "cleaning"
        ? "cleaning_kitchen_permissions.test.sql"
        : "stock_adjustment_ledger.test.sql";
    await copyFile(path.join(source, "tests/database", fixture), path.join(tests, fixture));
  } else {
    const tests = path.join(target, "tests", "database");
    await mkdir(tests, { recursive: true });
    const fixture = await readFile(
      "scripts/managed-repairs/dishbee-foundation-acceptance.sql",
      "utf8",
    );
    await writeFile(
      path.join(tests, "dishbee-foundation-acceptance.test.sql"),
      "set haccora.disposable_repair_test = 'yes';\n" + fixture,
    );
  }
  const first = await reservePort();
  try {
    const second = await reservePort();
    try {
      await writeFile(
        path.join(target, "config.toml"),
        localConfig(project, first.port, second.port),
        { flag: "wx" },
      );
    } finally {
      second.server.close();
    }
  } finally {
    first.server.close();
  }
  await appendFile(
    process.env.GITHUB_ENV,
    `HACCORA_CI_DB_DIR=${work}\nHACCORA_CI_DB_CONTAINER=supabase_db_${project}\n`,
  );
  console.log(`Prepared isolated ${mode} database from ${files.length} migration files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
