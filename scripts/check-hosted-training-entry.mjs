import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const origin = "https://haccora.co.uk";
const demo = "https://demo.haccora.co.uk";
const productionBackend = "https://dbjbhemmtdkzulsxfvmi.supabase.co";
const shaPattern = /^[a-f0-9]{40}$/;

async function probe(request, url) {
  try {
    const response = await request(url, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    const body = await response.text();
    const header = (name) => response.headers.get(name) ?? "";
    const release = header("x-haccora-release").toLowerCase();
    return {
      status: response.status,
      body,
      location: header("location"),
      contentType: header("content-type"),
      privateCache: /\bno-store\b/i.test(header("cache-control")),
      noindex: /\bnoindex\b/i.test(header("x-robots-tag")),
      policy: header("content-security-policy"),
      noReferrer: header("referrer-policy") === "no-referrer",
      release: shaPattern.test(release) ? release : null,
    };
  } catch {
    return { status: null, body: "", location: "", contentType: "", policy: "" };
  }
}

export async function inspectHostedTraining({ releaseSha, request = fetch }) {
  if (!shaPattern.test(releaseSha ?? "")) throw Error("Expected full release SHA");
  const [health, practice, entry, alias, login] = await Promise.all([
    probe(request, origin + "/health.json"),
    probe(request, origin + "/practice"),
    probe(request, origin + "/demo"),
    probe(request, origin + "/training"),
    probe(request, demo + "/login"),
  ]);
  let healthRelease = null;
  let healthOK = false;
  try {
    const body = JSON.parse(health.body);
    healthOK = body.status === "ok" && body.service === "haccora-web";
    if (shaPattern.test(body.release ?? "")) healthRelease = body.release;
  } catch {
    // Missing or malformed responses remain unknown.
  }
  const releaseMatches =
    health.status === 200 &&
    healthOK &&
    health.release === releaseSha &&
    healthRelease === releaseSha;
  const practiceEntry =
    practice.status === 200 &&
    practice.contentType.startsWith("text/html") &&
    practice.body.includes('id="login-form"');
  const redirectsToLogin = (response) =>
    [301, 302, 303, 307, 308].includes(response.status) && response.location === demo + "/login";
  const sameProjectEntry = (response) =>
    response.status === 200 &&
    response.contentType.startsWith("text/html") &&
    response.body.includes('id="login-form"') &&
    response.body.includes('id="entry-kind"') &&
    response.body.includes("simulated operational workspace");
  const fullRedirect = redirectsToLogin(entry);
  const aliasRedirect = redirectsToLogin(alias);
  const privateResponse = (response) =>
    response.privateCache === true && response.noindex === true && response.noReferrer === true;
  const connectionPolicy = (response) =>
    response.policy.split(";").find((value) => value.trim().startsWith("connect-src "));
  const practicePolicy = connectionPolicy(practice)?.trim() === "connect-src 'self'";
  const unavailable = (response) =>
    response.status === 503 && response.body.includes("Full application demo unavailable");
  const connect = connectionPolicy(login);
  const sources = connect?.trim().split(/\s+/).slice(1) ?? [];
  const backend = sources.find((value) => /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(value));
  const isolatedPolicy =
    Boolean(backend) &&
    backend !== productionBackend &&
    sources.includes("'self'") &&
    sources.every(
      (value) =>
        value === "'self'" || value === backend || value === backend.replace("https:", "wss:"),
    );
  const loginEntry =
    login.status === 200 &&
    login.contentType.startsWith("text/html") &&
    /Sign in.{0,30}Haccora/i.test(login.body) &&
    isolatedPolicy;
  const practiceVerified =
    releaseMatches &&
    practice.release === releaseSha &&
    practiceEntry &&
    privateResponse(practice) &&
    practicePolicy;
  const simulationVerified =
    releaseMatches &&
    [entry, alias].every(
      (response) =>
        response.release === releaseSha &&
        sameProjectEntry(response) &&
        privateResponse(response) &&
        connectionPolicy(response)?.trim() === "connect-src 'self'",
    );
  const fullEntryVerified =
    releaseMatches &&
    entry.release === releaseSha &&
    alias.release === releaseSha &&
    login.release === releaseSha &&
    fullRedirect &&
    aliasRedirect &&
    loginEntry &&
    privateResponse(entry) &&
    privateResponse(alias) &&
    privateResponse(login);

  return {
    checkedAt: new Date().toISOString(),
    expectedRelease: releaseSha,
    canonicalRelease: healthRelease,
    releaseMatches,
    practice: {
      status: practice.status,
      loginForm: practiceEntry,
      privateCache: practice.privateCache === true,
      noindex: practice.noindex === true,
      noReferrer: practice.noReferrer === true,
      sameOriginConnectionPolicy: practicePolicy,
      entryVerified: practiceVerified,
    },
    sameProjectDemo: {
      entryStatus: entry.status,
      trainingAliasStatus: alias.status,
      simulationEntry: sameProjectEntry(entry) && sameProjectEntry(alias),
      privateEntryHeaders: privateResponse(entry) && privateResponse(alias),
      entryVerified: simulationVerified,
    },
    fullDemo: {
      entryStatus: entry.status,
      trainingAliasStatus: alias.status,
      loginStatus: login.status,
      explicitlyUnavailable: unavailable(entry) || unavailable(alias) || unavailable(login),
      correctRedirect: fullRedirect,
      correctTrainingAliasRedirect: aliasRedirect,
      privateEntryHeaders:
        privateResponse(entry) && privateResponse(alias) && privateResponse(login),
      isolatedConnectionPolicy: isolatedPolicy,
      loginPage: loginEntry,
      entryVerified: fullEntryVerified,
    },
    privateAcceptanceVerified: false,
  };
}

async function main() {
  const result = await inspectHostedTraining({ releaseSha: process.env.EXPECTED_RELEASE_SHA });
  const directory = path.resolve(process.env.HACCORA_EVIDENCE_DIR ?? "release-evidence");
  await mkdir(directory, { recursive: true });
  await writeFile(
    path.join(directory, "hosted-training-entry.json"),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result, null, 2));
  console.log(
    "Entry diagnostics only. Private-code and persistent workflow acceptance remain separate.",
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
