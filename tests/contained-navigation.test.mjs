import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { panelPolicy } from "../mobile/lib/panel-policy.ts";
const read = (path) => readFileSync(path, "utf8");
test("Workspace destinations stay inside the app and checkout is billing-specific", () => {
  const page = panelPolicy("/app/rota", "workspace");
  assert.equal(page.uri, "https://app.haccora.co.uk/app/rota");
  assert.ok(page.allows("https://haccora.co.uk/login"));
  for (const v of [
    "http://haccora.co.uk",
    "https://haccora.co.uk.example.org",
    "intent://test",
    "mailto:test",
    "javascript:void(0)",
    "https://x@y.example",
    "https://checkout.stripe.com",
    "https://x@haccora.co.uk",
  ]) {
    assert.equal(page.allows(v), false);
    assert.throws(() => panelPolicy(v, "workspace"));
  }
  assert.ok(panelPolicy("/app/billing", "workspace").allows("https://billing.stripe.com/session"));
  const staged = panelPolicy("/platform", "workspace", "https://staging.haccora.co.uk");
  assert.ok(!staged.allows(page.uri));
});
test("SkillFinch and signed document pages cannot redirect to another host", () => {
  const url = "https://skillfinch.co.uk/verify/" + "e".repeat(32);
  assert.throws(() => panelPolicy(url + "?foo", "issuer"));
  assert.equal(panelPolicy(url, "issuer").allows("https://haccora.co.uk"), false);
  assert.throws(() => panelPolicy("/local", "evidence"));
  const file = panelPolicy("https://files.example/signed?token=fixture", "evidence");
  assert.ok(file.allows(file.uri));
  assert.ok(!file.allows("https://other.example"));
});
test("Native screens keep tasks inside Haccora and use known module routes", () => {
  for (const dir of ["mobile/app", "mobile/components", "mobile/lib"]) {
    for (const file of readdirSync(dir, { recursive: true }).filter((x) => /\.tsx?$/.test(x)))
      assert.doesNotMatch(read(dir + "/" + file), /\b(?:openURL|openBrowserAsync)\s*\(/, file);
  }
  const more = read("mobile/app/more.tsx");
  const paths = [...more.matchAll(/"(\/app\/[a-z-]+)"/g)].map((m) => m[1]);
  assert.ok(new Set(paths).size >= 30);
  const routes = read("src/routeTree.gen.ts");
  for (const path of paths) assert.ok(routes.includes("'" + path + "'"), path);
  assert.match(read("mobile/app/alerts.tsx"), /operations\?view=recalls/);
  const panel = read("mobile/components/panel.tsx");
  assert.match(panel, /page\?\.scope === scope/);
  assert.doesNotMatch(panel, /injectedJavaScript|access_token|refresh_token/);
});
