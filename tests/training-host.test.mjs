import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const code = ts.transpileModule(await read("src/lib/training-host.ts"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  trainingConnection,
  isTrainingHost,
  trainingServerRequestAllowed,
  isTrainingSandboxOrigin,
  isTrainingSandboxPath,
  isFullTrainingEntry,
  isSameProjectDemoEntry,
} = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));

const production = "https://abcdefghijklmnopqrst.supabase.co";
const settings = {
  enabled: "true",
  url: "https://uvwxyzabcdefghijklmn.supabase.co",
  publishableKey: "sb_publishable_test_example_123456789",
  productionRef: "abcdefghijklmnopqrst",
  emailDomain: "haccora.example.test",
};
test("only a distinct configured project may serve the training host", () => {
  assert.equal(isTrainingHost("demo.haccora.co.uk"), true);
  assert.equal(isTrainingHost("app.haccora.co.uk"), false);
  assert.equal(isTrainingHost("demo.haccora.co.uk.example.test"), false);
  assert.equal(trainingConnection(settings, [production]).configured, true);
  for (const override of [
    { enabled: "false" },
    { url: production },
    { productionRef: "" },
    { url: settings.url + "/path" },
    { publishableKey: "sb_secret_test_example_123456789" },
    { emailDomain: "haccora.co.uk" },
  ]) {
    assert.equal(trainingConnection({ ...settings, ...override }, [production]).configured, false);
  }
  assert.equal(trainingConnection(settings, []).configured, false);
  assert.equal(trainingConnection(settings, [production, settings.url]).configured, false);
});

test("the demo host cannot access production server function or API paths", () => {
  assert.equal(trainingServerRequestAllowed("GET", "/app/checks"), true);
  assert.equal(trainingServerRequestAllowed("GET", "/api/public/payments/webhook"), false);
  assert.equal(trainingServerRequestAllowed("GET", "/_serverFn/123"), false);
  assert.equal(trainingServerRequestAllowed("POST", "/app"), false);
  assert.equal(trainingServerRequestAllowed("GET", "/platform"), true);
  assert.equal(trainingServerRequestAllowed("GET", "/login"), true);
  assert.equal(trainingServerRequestAllowed("GET", "/assets/chunk.js"), true);
  assert.equal(trainingServerRequestAllowed("GET", "/api/training-sandbox"), false);
  assert.equal(trainingServerRequestAllowed("GET", "/practice"), false);
  assert.equal(trainingServerRequestAllowed("GET", "/app%2f../api"), false);
});

test("same-project entry remains restricted to exact HTTPS origins and dedicated paths", () => {
  assert.equal(isTrainingSandboxOrigin("https://haccora.co.uk"), true);
  assert.equal(isTrainingSandboxOrigin("https://demo.haccora.co.uk"), false);
  assert.equal(isTrainingSandboxOrigin("https://app.haccora.co.uk"), false);
  assert.equal(isTrainingSandboxOrigin("http://haccora.co.uk"), false);
  assert.equal(isTrainingSandboxPath("/training"), false);
  assert.equal(isTrainingSandboxPath("/practice"), true);
  assert.equal(isFullTrainingEntry("/training"), true);
  assert.equal(isFullTrainingEntry("/demo"), true);
  assert.equal(isFullTrainingEntry("/full-demo"), true);
  assert.equal(isSameProjectDemoEntry("/demo"), true);
  assert.equal(isSameProjectDemoEntry("/full-demo"), false);
  assert.equal(isTrainingSandboxPath("/api/training-sandbox"), true);
  assert.equal(isTrainingSandboxPath("/login"), false);
  assert.equal(isTrainingSandboxPath("/app"), false);
});

test("browser and server boundaries share the same fail-closed host policy", async () => {
  const [config, server, auth, stripe] = await Promise.all([
    read("src/integrations/supabase/config.ts"),
    read("src/server.ts"),
    read("src/integrations/supabase/haccora-auth-middleware.ts"),
    read("src/lib/stripe.ts"),
  ]);
  assert.match(config, /return trainingConnection\(getTrainingPublicSettings\(\)/);
  assert.match(server, /!isTrainingSandboxOrigin\(url.origin\)/);
  assert.match(auth, /isTrainingHost\(new URL\(request.url\).hostname\)/);
  assert.match(stripe, /if \(trainingHost\(\)\) return false/);
});
