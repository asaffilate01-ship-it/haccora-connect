import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const origin = "https://haccora.co.uk";
const cookieName = "__Host-haccora-training";
const roles = [
  "owner",
  "manager",
  "chef",
  "staff",
  "inspector",
  "platform_owner",
  "platform_support",
  "platform_auditor",
];
const scenarios = JSON.parse(
  await readFile(new URL("../shared/uk-demo-scenarios.json", import.meta.url), "utf8"),
).filter((item) => item.id !== "new-business");
const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2qkAAAAASUVORK5CYII=";

function requireCheck(condition, label) {
  if (!condition) throw new Error("Hosted training check failed: " + label);
}

export async function verifyHostedTraining({ code, releaseSha, request = fetch }) {
  requireCheck(typeof code === "string" && code.length >= 16 && code.length <= 128, "private code");
  requireCheck(/^[a-f0-9]{40}$/.test(releaseSha ?? ""), "expected release SHA");

  const sessions = [];
  const checks = [];
  let scopes = 0;
  function requirePrivateRelease(response, label) {
    requireCheck(response.headers.get("x-haccora-release") === releaseSha, label + " release");
    requireCheck(
      /\bno-store\b/i.test(response.headers.get("cache-control") ?? ""),
      label + " cache",
    );
    requireCheck(
      /\bnoindex\b/i.test(response.headers.get("x-robots-tag") ?? ""),
      label + " robots",
    );
    requireCheck(response.headers.get("referrer-policy") === "no-referrer", label + " referrer");
  }

  async function call(session, input, expected = 200) {
    const response = await request(origin + "/api/training-sandbox", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        ...(session.cookie ? { Cookie: session.cookie } : {}),
        ...(input.attachment ? { "X-Haccora-Training-Media": "1" } : {}),
      },
      body: JSON.stringify({
        ...(session.snapshot ? { revision: session.snapshot.revision } : {}),
        ...input,
      }),
    });
    requireCheck(response.status === expected, input.action + " HTTP " + response.status);
    requirePrivateRelease(response, "practice API");
    const value = await response.json();
    if (expected !== 200) return value;
    if (input.action === "login") {
      const header = response.headers.get("set-cookie") ?? "";
      const cookie = header.split(";")[0];
      requireCheck(
        new RegExp("^" + cookieName + "=[a-f0-9]{64}$").test(cookie) &&
          /;\s*Secure(?:;|$)/i.test(header) &&
          /;\s*HttpOnly(?:;|$)/i.test(header) &&
          /;\s*SameSite=Strict(?:;|$)/i.test(header),
        "private session cookie",
      );
      session.cookie = cookie;
    }
    if (value.snapshot) {
      requireCheck(Number.isSafeInteger(value.snapshot.revision), "revision");
      session.snapshot = value.snapshot;
    }
    return value;
  }
  async function login() {
    const session = {};
    sessions.push(session);
    await call(session, { action: "login", code });
    requireCheck(Boolean(session.snapshot), "login snapshot");
    return session;
  }
  async function choose(session, business, site, role) {
    await call(session, { action: "switch", business, site, role });
    const state = session.snapshot;
    requireCheck(
      state.business === business && state.site === site && state.role === role,
      "confirmed role and premises",
    );
    requireCheck(Array.isArray(state.modules) && state.modules.length > 0, "visible lessons");
    requireCheck(
      [...state.records, ...state.assets, ...state.openIssues].every(
        (row) => row.business === business && row.site === site,
      ),
      "record scope",
    );
    if (role === "inspector" || role === "platform_auditor") {
      requireCheck(
        state.modules.every((item) => !item.writable),
        "read-only role",
      );
    }
    if (role === "manager" || role === "platform_support") {
      requireCheck(!state.modules.some((item) => item.id === "billing"), "billing boundary");
    }
  }

  const health = await request(origin + "/health.json", {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  requireCheck(health.ok, "canonical health HTTP " + health.status);
  const healthBody = await health.json();
  requireCheck(
    healthBody.status === "ok" &&
      healthBody.service === "haccora-web" &&
      healthBody.release === releaseSha &&
      health.headers.get("x-haccora-release") === releaseSha,
    "canonical deployed release identity",
  );
  const entries = [
    ["/practice", "practice entry"],
    ["/demo", "demo entry"],
    ["/training", "training alias entry"],
  ];
  for (const [pathname, label] of entries) {
    const entry = await request(origin + pathname, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    requirePrivateRelease(entry, label);
    const policy = entry.headers.get("content-security-policy") ?? "";
    const connect = policy.split(";").find((value) => value.trim().startsWith("connect-src "));
    requireCheck(connect?.trim() === "connect-src 'self'", label + " connection policy");
    requireCheck(
      entry.status === 200 && entry.headers.get("content-type")?.startsWith("text/html"),
      label + " HTML response",
    );
    const page = await entry.text();
    requireCheck(page.includes('id="login-form"'), label + " login form");
    requireCheck(
      page.includes('id="entry-kind"') && page.includes("simulated operational workspace"),
      label + " labelled simulation",
    );
  }
  checks.push("same-project-demo-and-practice-entry");

  try {
    await call({}, { action: "load" }, 401);
    const a = await login();
    const b = await login();
    requireCheck(a.cookie !== b.cookie, "independent sessions");
    checks.push("private-login-and-session-isolation");
    requireCheck(a.snapshot.businesses.length === scenarios.length, "seeded business count");
    requireCheck(
      roles.every((role) => a.snapshot.roles.includes(role)) &&
        a.snapshot.roles.length === roles.length,
      "all eight roles",
    );
    for (const business of scenarios) {
      for (const site of business.sites) {
        for (const role of roles) {
          await choose(a, business.id, site, role);
          scopes++;
        }
      }
    }
    checks.push("all-seeded-business-premises-role-scopes");

    const first = scenarios[0];
    await choose(a, first.id, first.sites[0], "owner");
    const marker = "Hosted practice acceptance";
    const oldRevision = a.snapshot.revision;
    const check = {
      action: "record",
      module: "checks",
      title: marker,
      result: "recorded",
      note: "Fictional acceptance evidence only.",
    };
    await call(a, check);
    await call(a, { action: "load" });
    requireCheck(
      a.snapshot.records.some((row) => row.title === marker),
      "saved practice record",
    );
    await call(a, { action: "reset", revision: oldRevision }, 409);
    await call(b, { action: "load" });
    requireCheck(!b.snapshot.records.some((row) => row.title === marker), "second session scope");
    await choose(a, first.id, first.sites[0], "inspector");
    await call(a, check, 400);
    checks.push("persisted-record-stale-write-and-inspector-denial");

    await choose(a, first.id, first.sites[0], "staff");
    await call(a, {
      action: "record",
      module: "goods-in",
      title: "Hosted fictional delivery",
      note: "Synthetic accepted delivery.",
      result: "recorded",
      batch: "HOSTED-TRAINING-BATCH",
      quantity: 12,
    });
    const delivery = a.snapshot.records.find((row) => row.title === "Hosted fictional delivery");
    requireCheck(Boolean(delivery?.id), "accepted delivery");
    requireCheck(
      a.snapshot.records.some(
        (row) => row.module === "stock" && row.sourceId === delivery.id && row.quantity === 12,
      ),
      "linked stock receipt",
    );
    await call(a, {
      action: "record",
      module: "traceability",
      title: "Trace fictional batch",
      note: "Matched the synthetic receipt.",
      result: "recorded",
      sourceId: delivery.id,
    });
    const trace = a.snapshot.records.at(-1);
    requireCheck(trace.module === "traceability" && trace.sourceId === delivery.id, "batch trace");
    await choose(a, first.id, first.sites[0], "manager");
    await call(a, {
      action: "record",
      module: "recalls",
      title: "Mock recall",
      note: "Fictional containment only. No notification.",
      result: "recorded",
      sourceId: delivery.id,
    });
    const recall = a.snapshot.records.at(-1);
    requireCheck(
      recall.sourceId === trace.id &&
        recall.module === "recalls" &&
        a.snapshot.openIssues.some((row) => row.id === recall.id),
      "linked mock recall",
    );
    await call(a, { action: "resolve", id: recall.id, note: "Synthetic follow-up complete." });
    requireCheck(!a.snapshot.openIssues.some((row) => row.id === recall.id), "recall closure");
    await choose(a, first.id, first.sites[0], "inspector");
    requireCheck(
      a.snapshot.records.some((row) => row.id === trace.id) &&
        a.snapshot.records.some((row) => row.id === recall.id),
      "inspector sees linked recall evidence",
    );
    checks.push("delivery-stock-trace-recall-inspector");

    await choose(a, first.id, first.sites[0], "staff");
    await call(a, { ...check, title: "Hosted learner exercise" });
    const learner = a.snapshot.records.at(-1);
    const assessment = {
      action: "assess-practice",
      id: learner.id,
      outcome: "demonstrated",
      note: "Synthetic supervisor feedback.",
    };
    await call(a, assessment, 400);
    await choose(a, first.id, first.sites[0], "manager");
    await call(a, assessment);
    const decision = a.snapshot.records.at(-1);
    requireCheck(
      decision.sourceId === learner.id && decision.assessmentOutcome === "demonstrated",
      "linked supervisor assessment",
    );
    await call(a, assessment, 400);
    await choose(a, first.id, first.sites[0], "staff");
    requireCheck(
      a.snapshot.records.some((row) => row.id === decision.id),
      "learner receives assessment",
    );
    checks.push("supervisor-assessment-and-role-boundary");

    await choose(a, first.id, first.sites[0], "owner");
    const recipeInput = {
      action: "record",
      module: "menu",
      title: "Hosted fictional recipe",
      note: "First fictional ingredient version.",
      result: "recorded",
    };
    await call(a, recipeInput);
    const recipe = a.snapshot.records.at(-1);
    const allergen = {
      ...recipeInput,
      module: "allergens",
      sourceId: recipe.id,
      note: "Fictional supplier information reviewed.",
    };
    const labelInput = { ...allergen, module: "labels" };
    await call(a, labelInput, 400);
    await call(a, { ...allergen, result: "review" });
    const discrepancy = a.snapshot.records.at(-1);
    requireCheck(
      discrepancy.sourceId === recipe.id && a.snapshot.recipeSources.labels.length === 0,
      "flagged allergen blocks labels",
    );
    await call(a, {
      action: "resolve",
      id: discrepancy.id,
      note: "Fictional discrepancy investigated.",
    });
    requireCheck(a.snapshot.recipeSources.labels.length === 0, "closure is not label approval");
    await call(a, allergen);
    const review = a.snapshot.records.at(-1);
    await call(a, { ...labelInput, sourceId: review.id });
    requireCheck(a.snapshot.records.at(-1).sourceId === review.id, "linked fictional label review");
    await call(a, { ...recipeInput, note: "Revised fictional ingredients." });
    await call(a, allergen, 400);
    await call(a, { ...labelInput, sourceId: review.id }, 400);
    requireCheck(a.snapshot.recipeSources.labels.length === 0, "stale label source rejected");
    checks.push("recipe-allergen-ppds-version-boundary");

    const asset = a.snapshot.assets[0];
    requireCheck(Boolean(asset?.id), "seeded equipment");
    const label = await call(a, { action: "asset-label", assetId: asset.id });
    requireCheck(label.label?.value?.startsWith("HACCORA-TRAINING:"), "training QR identity");
    await call(a, { action: "asset-scan", code: label.label.value, scanSource: "manual" });
    const scan = a.snapshot.records.at(-1);
    await call(a, {
      action: "asset-event",
      assetId: asset.id,
      eventKind: "check",
      result: "recorded",
      note: "Synthetic practice photo.",
      scanId: scan.id,
      attachment: { mime: "image/png", base64: png },
    });
    const media = a.snapshot.records.at(-1).attachment;
    const hash = createHash("sha256").update(Buffer.from(png, "base64")).digest("hex");
    requireCheck(media?.sha256 === hash, "private attachment checksum");
    const fetched = await call(a, { action: "media-get", mediaId: media.id });
    requireCheck(fetched.media?.base64 === png, "private attachment persistence");
    await call(b, { action: "media-get", mediaId: media.id }, 404);
    checks.push("qr-and-private-media-isolation");

    await call(a, {
      action: "add-business",
      name: "Hosted practice business",
      site: "Test kitchen",
    });
    requireCheck(a.snapshot.businesses.length === scenarios.length + 1, "additional business");
    await call(b, { action: "load" });
    requireCheck(b.snapshot.businesses.length === scenarios.length, "additional business isolated");
    await call(a, { action: "reset" });
    requireCheck(a.snapshot.businesses.length === scenarios.length, "reset");
    await call(a, { action: "media-get", mediaId: media.id }, 404);
    await call(a, { action: "logout" });
    await call(a, { action: "load" }, 401);
    a.cookie = null;
    await call(b, { action: "load" });
    checks.push("additional-business-reset-and-logout");
  } finally {
    for (const session of sessions) {
      if (session.cookie) {
        await call(session, { action: "logout" });
        session.cookie = null;
      }
    }
  }

  return { releaseSha, origin, checkedAt: new Date().toISOString(), scopes, checks };
}

async function main() {
  try {
    const report = await verifyHostedTraining({
      code: process.env.HACCORA_HOSTED_TRAINING_CODE,
      releaseSha: process.env.EXPECTED_RELEASE_SHA,
    });
    const directory = path.resolve(process.env.HACCORA_EVIDENCE_DIR ?? "release-evidence");
    await mkdir(directory, { recursive: true });
    await writeFile(
      path.join(directory, "hosted-training-acceptance.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
    console.log("Hosted training acceptance passed: " + report.scopes + " role/site scopes.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error(
      message.startsWith("Hosted training check failed:")
        ? message
        : "Hosted training acceptance failed. Check the canonical deployment and private setup.",
    );
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
