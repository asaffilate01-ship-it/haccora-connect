import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  checkProductionConfiguration,
  productionBackend,
  productionRef,
} from "../scripts/check-production-configuration.mjs";

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");
const common = {
  GITHUB_REF: "refs/heads/main",
  SUPABASE_URL: productionBackend,
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_validation_only_1234567890",
};
const repository = {
  ...common,
  PRODUCTION_URL: "https://haccora.co.uk",
  OPERATIONS_HEALTH_URL: productionBackend + "/functions/v1/operations-health",
  CRON_SECRET: "c".repeat(32),
  OPERATIONS_MONITOR_SECRET: "m".repeat(32),
  PRODUCTION_PUBLIC_LAUNCH: "false",
};
const protectedEnv = {
  ...common,
  PRODUCTION_SUPABASE_PROJECT_REF: productionRef,
  PRODUCTION_DATABASE_MANAGER: "lovable-cloud",
  ROLE_ACCEPTANCE_PASSWORD: "p".repeat(32),
  HACCORA_HOSTED_TRAINING_CODE: "t".repeat(64),
  ...Object.fromEntries(
    [
      "PLATFORM_OWNER",
      "PLATFORM_SUPPORT",
      "PLATFORM_AUDITOR",
      "OWNER",
      "MANAGER",
      "CHEF",
      "STAFF",
      "INSPECTOR",
      "ISOLATION_OWNER",
    ].map((role) => ["ROLE_ACCEPTANCE_" + role + "_EMAIL", role.toLowerCase() + "@example.test"]),
  ),
};

test("managed Lovable preflight never requires direct database deployment credentials", () => {
  assert.equal(checkProductionConfiguration("repository", repository).ready, true);
  assert.equal(checkProductionConfiguration("protected", protectedEnv).ready, true);
  const direct = checkProductionConfiguration("protected", {
    ...protectedEnv,
    PRODUCTION_DATABASE_MANAGER: "direct-supabase",
  });
  assert.deepEqual(
    direct.issues.map((item) => item.name),
    ["SUPABASE_ACCESS_TOKEN", "PRODUCTION_SUPABASE_DB_PASSWORD"],
  );
});

test("repository and protected preflights reject unsafe targets and missing configuration", () => {
  for (const changes of [
    { GITHUB_REF: "refs/heads/feature" },
    { SUPABASE_URL: "https://ebzinvoxundsdubczqfg.supabase.co" },
    { SUPABASE_PUBLISHABLE_KEY: "sb_secret_forbidden" },
    { OPERATIONS_HEALTH_URL: "https://untrusted.test/functions/v1/operations-health" },
    { CRON_SECRET: "" },
    { OPERATIONS_MONITOR_SECRET: repository.CRON_SECRET },
    { PRODUCTION_RELEASE_SHA: "short" },
  ]) {
    assert.equal(
      checkProductionConfiguration("repository", { ...repository, ...changes }).ready,
      false,
    );
  }
  for (const changes of [
    { HACCORA_HOSTED_TRAINING_CODE: "" },
    { ROLE_ACCEPTANCE_PLATFORM_SUPPORT_EMAIL: "" },
    { ROLE_ACCEPTANCE_PLATFORM_AUDITOR_EMAIL: protectedEnv.ROLE_ACCEPTANCE_PLATFORM_OWNER_EMAIL },
    { ROLE_ACCEPTANCE_OWNER_EMAIL: "real-customer@other.test" },
  ]) {
    assert.equal(
      checkProductionConfiguration("protected", { ...protectedEnv, ...changes }).ready,
      false,
    );
  }
  const report = checkProductionConfiguration("repository", {
    ...repository,
    OPERATIONS_MONITOR_SECRET: "DO_NOT_PRINT_SENTINEL",
  });
  assert.doesNotMatch(JSON.stringify(report), /DO_NOT_PRINT_SENTINEL/);
});

test("legacy JWT acceptance checks role and project without claiming signature verification", () => {
  const key = (claims) =>
    "header." + Buffer.from(JSON.stringify(claims)).toString("base64url") + ".sig";
  assert.equal(
    checkProductionConfiguration("repository", {
      ...repository,
      SUPABASE_PUBLISHABLE_KEY: key({ role: "anon", ref: productionRef }),
    }).ready,
    true,
  );
  for (const claims of [
    { role: "service_role", ref: productionRef },
    { role: "anon", ref: "other" },
  ]) {
    assert.equal(
      checkProductionConfiguration("repository", {
        ...repository,
        SUPABASE_PUBLISHABLE_KEY: key(claims),
      }).ready,
      false,
    );
  }
});

test("production configuration checks both secret scopes without contacting providers", async () => {
  const [workflow, documentation] = await Promise.all([
    read(".github/workflows/production-configuration-preflight.yml"),
    read("docs/github-production-configuration.md"),
  ]);
  assert.match(workflow, /repository-configuration:/);
  assert.match(workflow, /protected-configuration:/);
  assert.equal((workflow.match(/github.ref == 'refs\/heads\/main'/g) ?? []).length, 2);
  assert.match(workflow, /environment: production/);
  assert.match(workflow, /direct-supabase' && secrets\.SUPABASE_ACCESS_TOKEN/);
  assert.match(workflow, /check-production-configuration\.mjs repository/);
  assert.match(workflow, /check-production-configuration\.mjs protected/);
  assert.doesNotMatch(workflow, /service[_-]role|curl|supabase db push/i);
  for (const key of [
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "OPERATIONS_HEALTH_URL",
    "OPERATIONS_MONITOR_SECRET",
    "PRODUCTION_SUPABASE_PROJECT_REF",
    "PRODUCTION_DATABASE_MANAGER",
    "SUPABASE_ACCESS_TOKEN",
    "PRODUCTION_SUPABASE_DB_PASSWORD",
    "CRON_SECRET",
    "ROLE_ACCEPTANCE_PASSWORD",
    "HACCORA_HOSTED_TRAINING_CODE",
    ...Object.keys(protectedEnv).filter((key) => key.endsWith("_EMAIL")),
  ]) {
    assert.ok(workflow.includes(key), key);
    assert.ok(documentation.includes(`\`${key}\``), key);
  }
});
