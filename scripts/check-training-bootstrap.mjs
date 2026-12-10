import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { validateTrainingTarget } from "./training-demo-config.mjs";

const API = "https://api.supabase.com/v1";
const PROJECT_NAME = "Haccora Training UK";
const CONFIRMATION = "HACCORA_FRESH_TRAINING_SCHEMA_ONLY";

const inventory = `
select
  (select count(*)::int from auth.users) as auth_users,
  (select count(*)::int from storage.objects) as storage_objects,
  (select count(*)::int from storage.buckets) as storage_buckets,
  (select count(*)::int from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r','p','v','m','f','S')
      and not exists (select 1 from pg_catalog.pg_depend d
        where d.classid = 'pg_catalog.pg_class'::regclass and d.objid = c.oid
          and d.deptype = 'e')) as public_relations,
  (select count(*)::int from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not exists (select 1 from pg_catalog.pg_depend d
        where d.classid = 'pg_catalog.pg_proc'::regclass and d.objid = p.oid
          and d.deptype = 'e')) as public_routines,
  (select count(*)::int from pg_catalog.pg_namespace n
    where n.nspname not like 'pg\\_%' escape '\\'
      and n.nspname not in ('information_schema','public','auth','storage','realtime',
        '_realtime','extensions','graphql','graphql_public','vault','net','cron',
        'supabase_functions','supabase_migrations','supabase_vault','pgbouncer',
        'pgsodium','pgsodium_masks')) as custom_schemas,
  pg_catalog.to_regclass('supabase_migrations.schema_migrations') is not null as ledger_present,
  pg_catalog.to_regclass('cron.job') is not null as cron_present
`;

const builtInSecrets = new Set([
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_DB_URL",
  "SUPABASE_PUBLISHABLE_KEYS",
  "SUPABASE_SECRET_KEYS",
]);

export function bootstrapConfiguration(env) {
  const ref = env.TRAINING_PROJECT_REF;
  const url = env.TRAINING_SUPABASE_URL;
  if (
    env.HACCORA_ENV !== "training" ||
    env.TRAINING_BOOTSTRAP_CONFIRM !== CONFIRMATION ||
    !/^[a-z0-9]{20}$/.test(ref ?? "") ||
    env.CONFIRMED_PROJECT_REF !== ref ||
    url !== "https://" + ref + ".supabase.co" ||
    !validateTrainingTarget(url, env.PRODUCTION_SUPABASE_PROJECT_REF)
  ) {
    throw Error("Explicit isolated Haccora training project confirmation is required.");
  }
  if (!env.TRAINING_MANAGEMENT_TOKEN?.trim()) {
    throw Error("Missing protected training management token.");
  }
  return { ref, token: env.TRAINING_MANAGEMENT_TOKEN };
}

function zero(value) {
  return value === 0 || value === "0";
}

export async function verifyFreshTrainingProject(env, request = fetch) {
  const { ref, token } = bootstrapConfiguration(env);
  async function api(endpoint, query) {
    let response;
    try {
      response = await request(API + endpoint, {
        method: query ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + token,
          ...(query ? { "Content-Type": "application/json" } : {}),
        },
        ...(query ? { body: JSON.stringify({ query, read_only: true }) } : {}),
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw Error("Request failed");
      const value = await response.json();
      if (!Array.isArray(value)) throw Error("Unexpected response");
      return value;
    } catch {
      throw Error("Training management preflight could not verify the requested resource.");
    }
  }
  const projects = await api("/projects");
  const project = projects.find((item) => item.ref === ref);
  if (
    project?.name !== PROJECT_NAME ||
    project.status !== "ACTIVE_HEALTHY" ||
    (project.id && project.id !== ref)
  ) {
    throw Error("The confirmed project must be an active Haccora Training UK project.");
  }

  const prefix = "/projects/" + ref;
  const rows = await api(prefix + "/database/query", inventory);
  if (rows.length !== 1) throw Error("Training catalogue inventory is unavailable.");
  const row = rows[0];
  for (const field of [
    "auth_users",
    "storage_objects",
    "storage_buckets",
    "public_relations",
    "public_routines",
    "custom_schemas",
  ]) {
    if (!zero(row[field])) throw Error("Training target is not empty: " + field);
  }
  if (typeof row.ledger_present !== "boolean" || typeof row.cron_present !== "boolean") {
    throw Error("Training catalogue inventory is incomplete.");
  }
  if (row.ledger_present) {
    const ledger = await api(
      prefix + "/database/query",
      "select count(*)::int as total from supabase_migrations.schema_migrations",
    );
    if (ledger.length !== 1 || !zero(ledger[0].total)) {
      throw Error("Existing migration history requires manual reconciliation.");
    }
  }
  if (row.cron_present) {
    const jobs = await api(
      prefix + "/database/query",
      "select count(*)::int as total from cron.job",
    );
    if (jobs.length !== 1 || !zero(jobs[0].total)) {
      throw Error("Existing scheduled jobs are not permitted on a fresh training target.");
    }
  }
  const functions = await api(prefix + "/functions");
  if (functions.length) throw Error("Existing Edge Functions require manual review.");
  const secrets = await api(prefix + "/secrets");
  if (secrets.some((secret) => !builtInSecrets.has(secret.name))) {
    throw Error("Existing nonstandard runtime secrets require manual review.");
  }
  return {
    projectName: PROJECT_NAME,
    checkedAt: new Date().toISOString(),
    targetVerified: true,
    freshCatalogueVerified: true,
    noExistingFunctions: true,
    noNonstandardSecrets: true,
    writesPerformed: false,
  };
}

async function main() {
  try {
    const report = await verifyFreshTrainingProject(process.env);
    const directory = path.resolve(process.env.HACCORA_EVIDENCE_DIR ?? "release-evidence");
    await mkdir(directory, { recursive: true });
    await writeFile(
      path.join(directory, "training-fresh-project.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log("Fresh isolated training target verified. No writes performed.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Training preflight failed.");
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
