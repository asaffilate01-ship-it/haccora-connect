import assert from "node:assert/strict";
import test from "node:test";
import { inspectHostedTraining } from "../scripts/check-hosted-training-entry.mjs";

const sha = "a".repeat(40);
const old = "b".repeat(40);
const origin = "https://haccora.co.uk";
const demo = "https://demo.haccora.co.uk";
const trainingBackend = "https://abcdefghijklmnopqrst.supabase.co";
const headers = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow",
  "x-haccora-release": sha,
  "referrer-policy": "no-referrer",
};
function request(overrides = {}) {
  const responses = {
    [origin + "/health.json"]: [
      JSON.stringify({ status: "ok", service: "haccora-web", release: sha }),
      { headers: { ...headers, "content-type": "application/json" } },
    ],
    [origin + "/practice"]: [
      '<form id="login-form"></form>',
      { headers: { ...headers, "content-security-policy": "connect-src 'self'" } },
    ],
    [origin + "/demo"]: [null, { status: 302, headers: { ...headers, location: demo + "/login" } }],
    [origin + "/training"]: [
      null,
      { status: 302, headers: { ...headers, location: demo + "/login" } },
    ],
    [demo + "/login"]: [
      "<title>Sign in — Haccora</title>",
      {
        headers: {
          ...headers,
          "content-security-policy":
            "default-src 'self'; connect-src 'self' " + trainingBackend + ";",
        },
      },
    ],
    ...overrides,
  };
  return async (url, options) => {
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "manual");
    assert.ok(responses[url]);
    return new Response(...responses[url]);
  };
}

test("entry diagnostics distinguish reachability from private acceptance", async () => {
  const result = await inspectHostedTraining({ releaseSha: sha, request: request() });
  assert.equal(result.releaseMatches, true);
  assert.equal(result.practice.entryVerified, true);
  assert.equal(result.fullDemo.entryVerified, true);
  assert.equal(result.privateAcceptanceVerified, false);
  assert.doesNotMatch(JSON.stringify(result), /abcdefghijklmnopqrst/);
});

test("stale releases and unavailable demo remain unverified", async () => {
  const result = await inspectHostedTraining({
    releaseSha: sha,
    request: request({
      [origin + "/health.json"]: [
        JSON.stringify({ status: "ok", service: "haccora-web", release: old }),
        { headers: { ...headers, "x-haccora-release": old } },
      ],
      [origin + "/demo"]: ["Full application demo unavailable", { status: 503, headers }],
    }),
  });
  assert.equal(result.releaseMatches, false);
  assert.equal(result.practice.entryVerified, false);
  assert.equal(result.fullDemo.explicitlyUnavailable, true);
  assert.equal(result.fullDemo.entryVerified, false);
});

test("demo policy must exclude production and wildcard backends", async () => {
  for (const backend of [
    "https://dbjbhemmtdkzulsxfvmi.supabase.co",
    "https://*.supabase.co",
    trainingBackend + " https://dbjbhemmtdkzulsxfvmi.supabase.co",
  ]) {
    const result = await inspectHostedTraining({
      releaseSha: sha,
      request: request({
        [demo + "/login"]: [
          "Sign in — Haccora",
          { headers: { ...headers, "content-security-policy": "connect-src 'self' " + backend } },
        ],
      }),
    });
    assert.equal(result.fullDemo.isolatedConnectionPolicy, false);
    assert.equal(result.fullDemo.entryVerified, false);
  }
});

test("unreachable origins are reported without inventing a readiness result", async () => {
  const result = await inspectHostedTraining({
    releaseSha: sha,
    request: async () => {
      throw Error("private network detail");
    },
  });
  assert.equal(result.practice.status, null);
  assert.equal(result.fullDemo.loginStatus, null);
  assert.equal(result.practice.entryVerified, false);
  assert.equal(result.fullDemo.entryVerified, false);
  assert.doesNotMatch(JSON.stringify(result), /private network detail/);
});

test("training alias must redirect to the isolated demo on the same verified release", async () => {
  for (const changes of [
    { location: origin + "/login" },
    { "x-haccora-release": old },
    { "cache-control": "public, max-age=60" },
    { "referrer-policy": "unsafe-url" },
  ]) {
    const result = await inspectHostedTraining({
      releaseSha: sha,
      request: request({
        [origin + "/training"]: [
          null,
          { status: 302, headers: { ...headers, location: demo + "/login", ...changes } },
        ],
      }),
    });
    assert.equal(result.practice.entryVerified, true);
    assert.equal(result.fullDemo.entryVerified, false);
  }
});

test("practice entry requires a private same-origin-only connection policy", async () => {
  for (const changes of [
    { "content-security-policy": "connect-src 'self' " + trainingBackend },
    { "content-security-policy": "default-src 'self'" },
    { "referrer-policy": "unsafe-url" },
  ]) {
    const result = await inspectHostedTraining({
      releaseSha: sha,
      request: request({
        [origin + "/practice"]: [
          '<form id="login-form"></form>',
          { headers: { ...headers, "content-security-policy": "connect-src 'self'", ...changes } },
        ],
      }),
    });
    assert.equal(result.practice.entryVerified, false);
    assert.equal(result.fullDemo.entryVerified, true);
  }
});

test("same-project demonstration is never reported as the independent full application", async () => {
  const body =
    '<p id="entry-kind">Private demo</p><form id="login-form"></form>simulated operational workspace';
  const page = [body, { headers: { ...headers, "content-security-policy": "connect-src 'self'" } }];
  const result = await inspectHostedTraining({
    releaseSha: sha,
    request: request({
      [origin + "/demo"]: page,
      [origin + "/training"]: page,
    }),
  });
  assert.equal(result.sameProjectDemo.simulationEntry, true);
  assert.equal(result.sameProjectDemo.entryVerified, true);
  assert.equal(result.fullDemo.entryVerified, false);
  assert.equal(result.privateAcceptanceVerified, false);
});
