import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  bootstrapConfiguration,
  verifyFreshTrainingProject,
} from "../scripts/check-training-bootstrap.mjs";
import { HACCORA_UK_PRODUCTION_REF } from "../scripts/training-demo-config.mjs";

const ref = "abcdefghijklmnopqrst";
const env = {
  HACCORA_ENV: "training",
  TRAINING_BOOTSTRAP_CONFIRM: "HACCORA_FRESH_TRAINING_SCHEMA_ONLY",
  TRAINING_PROJECT_REF: ref,
  CONFIRMED_PROJECT_REF: ref,
  TRAINING_SUPABASE_URL: "https://" + ref + ".supabase.co",
  PRODUCTION_SUPABASE_PROJECT_REF: HACCORA_UK_PRODUCTION_REF,
  TRAINING_MANAGEMENT_TOKEN: "synthetic-test-token",
};
const fresh = {
  auth_users: 0,
  storage_objects: 0,
  storage_buckets: 0,
  public_relations: 0,
  public_routines: 0,
  custom_schemas: 0,
  ledger_present: false,
  cron_present: false,
};
const project = { ref, id: ref, name: "Haccora Training UK", status: "ACTIVE_HEALTHY" };
const prefix = "https://api.supabase.com/v1/projects/" + ref;

function mock(overrides = {}) {
  const calls = [];
  const request = async (url, options) => {
    calls.push(url);
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Authorization, "Bearer " + env.TRAINING_MANAGEMENT_TOKEN);
    if (url.endsWith("/database/query")) {
      const body = JSON.parse(options.body);
      assert.equal(options.method, "POST");
      assert.equal(body.read_only, true);
      assert.match(body.query.trim(), /^select/i);
      if (body.query.includes("as total")) return Response.json([{ total: overrides.total ?? 0 }]);
      return Response.json([overrides.inventory ?? fresh]);
    }
    assert.equal(options.method, "GET");
    if (url === "https://api.supabase.com/v1/projects") {
      return Response.json([overrides.project ?? project]);
    }
    if (url === prefix + "/functions") return Response.json(overrides.functions ?? []);
    if (url === prefix + "/secrets") return Response.json(overrides.secrets ?? []);
    throw Error("Unexpected request");
  };
  return { request, calls };
}

test("fresh bootstrap requires exact target, confirmation and genuine production exclusion", () => {
  assert.equal(bootstrapConfiguration(env).ref, ref);
  for (const changes of [
    { HACCORA_ENV: "production" },
    { CONFIRMED_PROJECT_REF: "uvwxyzabcdefghijklmn" },
    { TRAINING_SUPABASE_URL: env.TRAINING_SUPABASE_URL + "/" },
    { PRODUCTION_SUPABASE_PROJECT_REF: "uvwxyzabcdefghijklmn" },
    { TRAINING_BOOTSTRAP_CONFIRM: "" },
    { TRAINING_MANAGEMENT_TOKEN: "" },
    {
      TRAINING_PROJECT_REF: HACCORA_UK_PRODUCTION_REF,
      CONFIRMED_PROJECT_REF: HACCORA_UK_PRODUCTION_REF,
      TRAINING_SUPABASE_URL: "https://" + HACCORA_UK_PRODUCTION_REF + ".supabase.co",
    },
  ]) {
    assert.throws(() => bootstrapConfiguration({ ...env, ...changes }));
  }
});

test("fresh bootstrap verifies inventory and keeps tokens and project references out of evidence", async () => {
  const { request, calls } = mock({
    inventory: { ...fresh, ledger_present: true, cron_present: true },
    secrets: [{ name: "SUPABASE_URL" }],
  });
  const report = await verifyFreshTrainingProject(env, request);
  assert.equal(report.freshCatalogueVerified, true);
  assert.equal(report.writesPerformed, false);
  assert.equal(calls.length, 6);
  assert.doesNotMatch(JSON.stringify(report), /synthetic-test-token|abcdefghijklmnopqrst/);
});

test("fresh bootstrap rejects nonempty, wrong or unverified targets", async () => {
  for (const overrides of [
    { project: { ...project, name: "Dishbee" } },
    { project: { ...project, status: "INACTIVE" } },
    { inventory: { ...fresh, auth_users: 1 } },
    { inventory: { ...fresh, storage_buckets: 1 } },
    { inventory: { ...fresh, public_relations: 1 } },
    { inventory: { ...fresh, public_routines: 1 } },
    { inventory: { ...fresh, custom_schemas: 1 } },
    { inventory: { ...fresh, public_relations: null } },
    { inventory: { ...fresh, ledger_present: true }, total: 1 },
    { inventory: { ...fresh, cron_present: true }, total: 1 },
    { functions: [{ name: "dispatch" }] },
    { secrets: [{ name: "STRIPE_LIVE_API_KEY" }] },
  ]) {
    await assert.rejects(verifyFreshTrainingProject(env, mock(overrides).request));
  }
  await assert.rejects(
    verifyFreshTrainingProject(env, async () => new Response("untrusted detail", { status: 403 })),
    /could not verify/,
  );
});

test("bootstrap workflow is protected, defaults to read-only and verifies before migration", async () => {
  const workflow = await readFile(
    new URL("../.github/workflows/training-schema-bootstrap.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /pull_request:|schedule:|push:/);
  assert.match(workflow, /default: verify-only/);
  assert.match(workflow, /environment: training/);
  assert.match(workflow, /github.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /group: haccora-training-provision/);
  const verify = workflow.indexOf("node scripts/check-training-bootstrap.mjs");
  assert.ok(verify < workflow.indexOf("supabase link --project-ref"));
  assert.ok(verify < workflow.indexOf("supabase db push --dry-run"));
  assert.match(workflow, /supabase db push --linked --password "\$SUPABASE_DB_PASSWORD" --yes/);
  assert.match(workflow, /verify-remote-migration-ledger\.mjs/);
  assert.doesNotMatch(workflow, /--include-all|migration repair|functions deploy|demo:seed/);
});
