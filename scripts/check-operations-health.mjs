import { assessOperationsEvidence } from "./operations-health-evidence.mjs";
import { productionBackend } from "./check-production-configuration.mjs";

const url = (process.env.OPERATIONS_HEALTH_URL ?? "").trim();
const secret = (process.env.OPERATIONS_MONITOR_SECRET ?? "").trim();

if (!url) throw new Error("OPERATIONS_HEALTH_URL is required");
if (secret.length < 32 || /\s/.test(secret)) {
  throw new Error("OPERATIONS_MONITOR_SECRET must contain at least 32 characters");
}

let endpoint;
try {
  endpoint = new URL(url);
} catch {
  throw new Error("OPERATIONS_HEALTH_URL is not a valid URL");
}
if (endpoint.protocol !== "https:") throw new Error("OPERATIONS_HEALTH_URL must use HTTPS");
if (endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
  throw new Error("OPERATIONS_HEALTH_URL must not contain credentials, query or fragment");
}
if (url !== productionBackend + "/functions/v1/operations-health") {
  throw new Error("OPERATIONS_HEALTH_URL must target the authorised Haccora UK operations-health");
}

let response;
try {
  response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    headers: { "x-monitor-secret": secret },
    signal: AbortSignal.timeout(15_000),
  });
} catch (error) {
  throw new Error(
    `Operations health request failed: ${error instanceof Error ? error.message : "unknown"}`,
  );
}

let result;
try {
  result = await response.json();
} catch {
  throw new Error(`Operations health returned non-JSON content (${response.status})`);
}

const evidence = assessOperationsEvidence(result);
const { missingJobs, invalidJobs, overdueJobs, deadLetters, queuesVerified } = evidence;

if (
  !response.ok ||
  result.status !== "ok" ||
  missingJobs.length ||
  invalidJobs.length ||
  overdueJobs.length ||
  !queuesVerified ||
  result.schema?.ready !== true ||
  deadLetters !== 0
) {
  throw new Error(
    `Operations health is degraded: ${JSON.stringify({
      status: result.status ?? "unknown",
      httpStatus: response.status,
      missingJobs,
      invalidJobs,
      overdueJobs,
      deadLetters,
      queuesVerified,
      schemaReady: result.schema?.ready === true,
    })}`,
  );
}

console.log("Production operations health passed (4 scheduler heartbeats).");
