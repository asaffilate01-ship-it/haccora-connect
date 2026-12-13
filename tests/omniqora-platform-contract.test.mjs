import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const migration = await readFile(
  new URL("../supabase/migrations/20261004013000_omniqora_platform_bridge.sql", import.meta.url),
  "utf8",
);
const fn = await readFile(
  new URL("../supabase/functions/omniqora-platform/index.ts", import.meta.url),
  "utf8",
);

test("Omniqora connector secrets are server-only and projections are review gated", () => {
  assert.match(migration, /encrypted_control_plane_key/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  assert.match(
    migration,
    /REVOKE ALL ON public\.omniqora_connections FROM PUBLIC,anon,authenticated/,
  );
  assert.match(migration, /status text NOT NULL DEFAULT 'received'/);
  assert.match(fn, /OMNIQORA_PROVISIONING_SECRET/);
  assert.match(fn, /OMNIQORA_SYNC_SECRET/);
  assert.match(fn, /decryptSecret/);
  assert.match(fn, /reviewRequired:true/);
  assert.doesNotMatch(fn, /VITE_OMNIQORA.*KEY/);
});

test("AI calls are tenant scoped, entitled and do not send raw Haccora records", () => {
  assert.match(fn, /haccora\.ai-copilot/);
  assert.match(fn, /productKey:"haccora"/);
  assert.match(fn, /internalTenantId/);
  assert.match(fn, /evidence\(/);
  assert.doesNotMatch(fn, /select\("\*"\).*checks/);
  assert.match(fn, /never certify legal compliance or a hygiene rating/);
});

test("Dishbee projection contract supports a non-persisting live validation probe", () => {
  assert.match(fn, /action:z\.literal\("validate_projection"\)/);
  assert.match(fn, /persisted:false/);
  assert.match(fn, /reviewRequired:true/);
  assert.match(fn, /x-omniqora-sync-secret/);
  const validateBlock = fn.slice(
    fn.indexOf('if(i.action==="validate_projection")'),
    fn.indexOf('if(i.action==="sync_projection")'),
  );
  assert.doesNotMatch(validateBlock, /omniqora_projection_inbox/);
  assert.doesNotMatch(validateBlock, /\.insert\(/);
  assert.doesNotMatch(validateBlock, /\.update\(/);
});

const refreshSource = fn.slice(
  fn.indexOf("class OmniqoraNotConnected"),
  fn.indexOf("async function evidence("),
);
const refreshCode = ts.transpileModule(
  `const COUNTRY_CODE = "GB";
   let snapshots = 0;
   async function snapshot(row) {
     snapshots += 1;
     if (row.failSnapshot) throw new Error("provider failed");
     return { s: { generatedAt: "2026-12-12T12:00:00Z", entitlements: {} }, key: "fixture" };
   }
   ${refreshSource}
   export { refresh, OmniqoraNotConnected, snapshots };`,
  { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } },
).outputText;
const runtime = await import(
  "data:text/javascript;base64," + Buffer.from(refreshCode).toString("base64")
);

const organization = "fixture-organisation";
const connection = {
  organization_id: organization,
  country_code: "GB",
  status: "connected",
  updated_at: "2026-12-12T11:00:00Z",
};

function fakeDatabase(read, saved = { data: { organization_id: organization }, error: null }) {
  const calls = [];
  const db = {
    from(table) {
      assert.equal(table, "omniqora_connections");
      return {
        select() {
          return {
            eq(key, value) {
              assert.equal(key, "organization_id");
              assert.equal(value, organization);
              return { maybeSingle: async () => read };
            },
          };
        },
        update(values) {
          const filters = [];
          calls.push({ values, filters });
          const builder = {
            eq(key, value) {
              filters.push([key, value]);
              return builder;
            },
            select() {
              return { maybeSingle: async () => saved };
            },
          };
          return builder;
        },
      };
    },
  };
  return { db, calls };
}

test("disabled connections and missing rows never invoke the control plane", async () => {
  const count = runtime.snapshots;
  for (const data of [null, { ...connection, status: "disabled" }]) {
    const { db, calls } = fakeDatabase({ data, error: null });
    await assert.rejects(runtime.refresh(db, organization), runtime.OmniqoraNotConnected);
    assert.equal(calls.length, 0);
  }
  const { db, calls } = fakeDatabase({ data: null, error: { code: "42P01" } });
  await assert.rejects(runtime.refresh(db, organization), /omniqora_connection_unavailable/);
  assert.equal(calls.length, 0);
  assert.equal(runtime.snapshots, count);
});

test("late or unsuccessful entitlement persistence cannot authorise an AI run", async () => {
  const { db, calls } = fakeDatabase(
    { data: connection, error: null },
    { data: null, error: null },
  );
  await assert.rejects(runtime.refresh(db, organization), /snapshot_persistence_unverified/);
  assert.deepEqual(calls[0].filters, [
    ["organization_id", organization],
    ["status", "connected"],
    ["updated_at", connection.updated_at],
  ]);
  const healthy = fakeDatabase({ data: connection, error: null });
  assert.equal((await runtime.refresh(healthy.db, organization)).connection.status, "connected");
});

test("unavailable status is separate from confirmed inactive and requires an active actor", async () => {
  const actor = fn.indexOf("const a=await actor(r);");
  const status = fn.indexOf('if(i.action==="status")', actor);
  const guard = fn.indexOf('a.serviceStatus!=="active"', actor);
  assert.ok(actor >= 0 && guard > actor && guard < status);
  assert.match(fn, /e instanceof OmniqoraNotConnected/);
  assert.match(fn, /error:"omniqora_status_unavailable"\},503/);
  const ui = await readFile(new URL("../src/routes/app.ai-assistant.tsx", import.meta.url), "utf8");
  assert.match(ui, /Omniqora status could not be verified/);
  assert.match(ui, /Connection mode unverified/);
});
