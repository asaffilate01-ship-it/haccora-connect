import { pathToFileURL } from "node:url";

export const productionRef = "dbjbhemmtdkzulsxfvmi";
export const productionBackend = "https://" + productionRef + ".supabase.co";
export const productionOrigin = "https://haccora.co.uk";

const roles = [
  "PLATFORM_OWNER",
  "PLATFORM_SUPPORT",
  "PLATFORM_AUDITOR",
  "OWNER",
  "MANAGER",
  "CHEF",
  "STAFF",
  "INSPECTOR",
  "ISOLATION_OWNER",
];

function publishable(value) {
  if (/^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(value)) return true;
  try {
    const parts = value.split(".");
    if (parts.length !== 3) return false;
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return claims.role === "anon" && claims.ref === productionRef;
  } catch {
    return false;
  }
}

export function checkProductionConfiguration(scope, env = process.env) {
  if (scope !== "repository" && scope !== "protected") {
    throw new Error("Unknown production configuration scope");
  }
  const issues = [];
  const check = (name, passed, requirement) => {
    if (!passed) issues.push({ name, requirement });
  };
  const get = (name) => String(env[name] ?? "");
  const secret = (name, length) =>
    check(name, get(name).length >= length && !/\s/.test(get(name)), "Missing or invalid secret");
  const exact = (name, expected) =>
    check(name, get(name) === expected, "Set the authorised production value");

  exact("GITHUB_REF", "refs/heads/main");
  exact("SUPABASE_URL", productionBackend);
  check(
    "SUPABASE_PUBLISHABLE_KEY",
    publishable(get("SUPABASE_PUBLISHABLE_KEY")),
    "Use the production publishable or legacy anon key",
  );
  if (scope === "repository") {
    exact("PRODUCTION_URL", productionOrigin);
    exact("OPERATIONS_HEALTH_URL", productionBackend + "/functions/v1/operations-health");
    secret("CRON_SECRET", 32);
    secret("OPERATIONS_MONITOR_SECRET", 32);
    check(
      "OPERATIONS_MONITOR_SECRET",
      !get("OPERATIONS_MONITOR_SECRET") || get("OPERATIONS_MONITOR_SECRET") !== get("CRON_SECRET"),
      "Use a separate monitoring credential",
    );
    const release = get("PRODUCTION_RELEASE_SHA");
    check("PRODUCTION_RELEASE_SHA", !release || /^[a-f0-9]{40}$/.test(release), "Use a full SHA");
    check(
      "PRODUCTION_PUBLIC_LAUNCH",
      ["", "false", "true"].includes(get("PRODUCTION_PUBLIC_LAUNCH")),
      "Use false until all production acceptance gates have passed",
    );
  } else {
    exact("PRODUCTION_SUPABASE_PROJECT_REF", productionRef);
    const manager = get("PRODUCTION_DATABASE_MANAGER");
    check(
      "PRODUCTION_DATABASE_MANAGER",
      ["lovable-cloud", "direct-supabase"].includes(manager),
      "Declare the actual database manager",
    );
    if (manager === "direct-supabase") {
      secret("SUPABASE_ACCESS_TOKEN", 16);
      secret("PRODUCTION_SUPABASE_DB_PASSWORD", 12);
    }
    secret("ROLE_ACCEPTANCE_PASSWORD", 16);
    secret("HACCORA_HOSTED_TRAINING_CODE", 16);
    check(
      "HACCORA_HOSTED_TRAINING_CODE",
      get("HACCORA_HOSTED_TRAINING_CODE").length <= 128,
      "Maximum length is 128 characters",
    );
    const seen = new Set();
    for (const role of roles) {
      const name = "ROLE_ACCEPTANCE_" + role + "_EMAIL";
      const email = get(name).trim().toLowerCase();
      check(name, /^[^@\s]+@example\.test$/.test(email), "Use a designated example.test account");
      check(name, !email || !seen.has(email), "Each role must have a distinct identity");
      if (email) seen.add(email);
    }
  }
  return { scope, ready: issues.length === 0, issues };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = checkProductionConfiguration(process.argv[2]);
  for (const item of report.issues) {
    console.error(item.name + ": " + item.requirement);
  }
  console.log(
    report.scope + " configuration: " + (report.ready ? "shape-valid" : "action required"),
  );
  console.log("No provider, authentication or hosted workflow acceptance is implied.");
  if (!report.ready) process.exitCode = 1;
}
