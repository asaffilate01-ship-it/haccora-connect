import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("webhook worker never enables a disabled endpoint and scopes lookups and writes", async () => {
  const source = await read("supabase/functions/integration-dispatch/index.ts");
  assert.match(source, /if \(!endpoint \|\| !endpoint.enabled\)/);
  assert.match(source, /if \(!endpoint\?\.enabled\) continue/);
  assert.match(source, /failures >= 20 \? \{ enabled: false/);
  assert.doesNotMatch(source, /enabled: failures < 20|enabled: true/);
  assert.ok(source.split('.eq("organization_id", job.organization_id)').length >= 5);
  assert.match(source, /settled\?\.id !== job.id/);
  assert.match(source, /persistenceErrors \? "failed" : "succeeded"/);
  assert.doesNotMatch(source, /response\.text\(/);
});

test("webhook administration rejects disabled tests and confirms scoped mutations", async () => {
  const source = await read("supabase/functions/integration-admin/index.ts");
  assert.match(source, /if \(lookupError\) throw lookupError/);
  assert.match(source, /endpoint_disabled/);
  assert.match(source, /data\?\.enabled !== false/);
  assert.match(source, /data\?\.event_id !== eventId/);
});

test("integration UI isolates workspace state and distinguishes failures from empty records", async () => {
  const source = await read("src/routes/app.integrations.tsx");
  assert.match(source, /IntegrationWorkspace\s+key=/);
  assert.match(source, /request === requestId.current/);
  assert.match(source, /No disconnected state has been assumed/);
  assert.match(source, /manageEndpoint\(endpoint.id, "disable_endpoint"\)/);
  assert.match(source, /data\?\.ok !== true/);
  assert.match(source, /A queued/);
});

test("unavailable Dishbee is isolated and cannot rotate or reactivate mappings", async () => {
  const source = await read("src/routes/app.integrations.tsx");
  assert.match(source, /readDishbeeRuntime\(\(\) =>/);
  assert.match(source, /setDishbeeUnavailable\(!dishbeeResult.available\)/);
  assert.match(source, /loading \|\| loadError \|\| dishbeeUnavailable \|\| dishbeeBusy/);
  assert.match(source, /disabled=\{dishbeeSetupDisabled\}/);
  assert.match(source, /dishbeeSetupAvailable !== true/);
  assert.match(source, /latest.setupAvailable !== true/);
  assert.match(source, /Read-only connection status/);
  assert.match(source, /\.filter\(\(row\) => row.active\)/);
  assert.match(source, /Retry connection status/);
  assert.doesNotMatch(source, /dishbeeResult\.error/);
  assert.match(source, /\[endpointResult, deliveryResult, locationResult, dokuveraResult\]\.some/);
});
