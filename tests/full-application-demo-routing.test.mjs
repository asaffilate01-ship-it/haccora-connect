import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (name) => readFile(new URL("../" + name, import.meta.url), "utf8");
function compile(source, require, process) {
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("require", "exports", "process", js)(require, exports, process);
  return exports;
}
const host = compile(await read("src/lib/training-host.ts"), () => {
  throw new Error("Unexpected host import");
});
const source = await read("src/server.ts");
const production = "https://abcdefghijklmnopqrst.supabase.co";
const isolated = "https://uvwxyzabcdefghijklmn.supabase.co";
const canonical = "https://haccora.co.uk";
const demo = "https://demo.haccora.co.uk";

function fixture(enabled, url = isolated) {
  const calls = { app: [], sandbox: 0 };
  const env = { HACCORA_FULL_DEMO_ENABLED: enabled ? "true" : "false" };
  const config = {
    enabled: "true",
    url,
    publishableKey: "sb_publishable_test_example_123456789",
    productionRef: "abcdefghijklmnopqrst",
    emailDomain: "demo.example.test",
  };
  const server = compile(
    source,
    (name) => {
      if (name === "./lib/training-host") return host;
      if (name === "./lib/error-capture") return { consumeLastCapturedError: () => null };
      if (name === "./lib/error-page") return { renderErrorPage: () => "Error" };
      if (name === "./lib/release") return { RELEASE_SHA: "a".repeat(40), RELEASE_VERIFIED: true };
      if (name === "./integrations/supabase/config") {
        return {
          getPublicSupabaseConfig: (hostname) => {
            assert.equal(hostname, "demo.haccora.co.uk");
            return host.trainingConnection(config, [production]);
          },
        };
      }
      if (name === "./lib/training-sandbox.server") {
        return {
          handleTrainingSandbox: async () => {
            calls.sandbox++;
            return Response.json({});
          },
        };
      }
      if (name.endsWith("?raw")) return { default: "Supplementary practice material" };
      if (name === "@tanstack/react-start/server-entry") {
        return {
          default: {
            fetch: async (request) => {
              calls.app.push(new URL(request.url).pathname);
              return new Response("Real application router");
            },
          },
        };
      }
      throw new Error("Unexpected import " + name);
    },
    { env },
  ).default;
  return {
    calls,
    request: (url, method = "GET") => server.fetch(new Request(url, { method }), {}, {}),
  };
}

test("same-site simulation is available while explicit full application stays gated", async () => {
  for (const runtime of [fixture(false), fixture(true, production)]) {
    for (const path of ["/demo", "/training", "/demo/", "/training/"]) {
      const response = await runtime.request(canonical + path);
      assert.equal(response.status, 200);
      assert.equal(await response.text(), "Supplementary practice material");
      assert.match(response.headers.get("content-security-policy"), /connect-src 'self';/);
      assert.equal(response.headers.get("referrer-policy"), "no-referrer");
      assert.equal((await runtime.request(canonical + path, "POST")).status, 403);
      assert.equal((await runtime.request(canonical + path, "HEAD")).status, 200);
    }
    for (const url of [canonical + "/full-demo", demo + "/app"]) {
      const response = await runtime.request(url);
      assert.equal(response.status, 503);
      const body = await response.text();
      assert.match(body, /not activated/);
      assert.match(body, /https:\/\/haccora\.co\.uk\/contact\?access=demo/);
      assert.match(body, /no access is granted automatically/);
    }
    assert.deepEqual(runtime.calls.app, []);
    assert.equal(runtime.calls.sandbox, 0);
  }

  const runtime = fixture(true);
  for (const path of ["/demo", "/training", "/full-demo"]) {
    const response = await runtime.request(canonical + path);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), demo + "/login");
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  for (const path of ["/login", "/app", "/app/temperature", "/platform"]) {
    const response = await runtime.request(demo + path);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "Real application router");
    const csp = response.headers.get("content-security-policy");
    assert.ok(csp.includes(isolated));
    assert.ok(!csp.includes(production));
    assert.ok(!csp.includes("stripe.com"));
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  assert.deepEqual(runtime.calls.app, ["/login", "/app", "/app/temperature", "/platform"]);
  assert.equal(runtime.calls.sandbox, 0);
});

test("demo host cannot reach production API, server function or practice handlers", async () => {
  const runtime = fixture(true);
  for (const path of [
    "/api/training-sandbox",
    "/_serverFn/abc",
    "/functions/billing",
    "/practice",
  ]) {
    assert.equal((await runtime.request(demo + path)).status, 404);
    assert.equal((await runtime.request(demo + path, "POST")).status, 403);
  }
  assert.equal((await runtime.request(demo + "/app", "POST")).status, 403);
  assert.equal((await runtime.request("http://demo.haccora.co.uk/login")).status, 403);
  assert.deepEqual(runtime.calls.app, []);
  assert.equal(runtime.calls.sandbox, 0);
  const practice = await runtime.request(canonical + "/practice");
  assert.equal(practice.status, 200);
  assert.equal(await practice.text(), "Supplementary practice material");
});
