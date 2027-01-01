import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { replayDecision } from "../src/lib/dishbee-receipt.ts";

const code = ts.transpileModule(
  readFileSync(new URL("../src/routes/api/integrations/dishbee.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
function receiver({ loseReceipt = false } = {}) {
  const tenant = crypto.randomUUID();
  const tables = {
    dishbee_runtime_connections: [
      {
        id: "connection",
        status: "live",
        organization_id: "org",
        actor_user_id: "actor",
        dishbee_tenant_id: tenant,
      },
    ],
    dishbee_runtime_locations: [
      {
        connection_id: "connection",
        active: true,
        dishbee_location_id: crypto.randomUUID(),
        haccora_location_id: "site",
      },
    ],
    dishbee_runtime_events: [],
    temperature_logs: [],
  };
  const db = {
    from(table) {
      const rows = tables[table];
      const filters = [];
      let insert, update;
      function execute() {
        if (loseReceipt && table === "dishbee_runtime_events" && update?.status === "processed")
          return { error: { message: "lost acknowledgement" } };
        const row = insert
          ? { ...insert, id: crypto.randomUUID() }
          : rows.find((r) => filters.every(([k, v]) => r[k] === v));
        if (insert) rows.push(row);
        if (row && update) Object.assign(row, update);
        return { data: row ? { ...row } : null, error: null };
      }
      return {
        eq(k, v) {
          filters.push([k, v]);
          return this;
        },
        insert(value) {
          insert = value;
          return this;
        },
        update(value) {
          update = value;
          return this;
        },
        select() {
          return this;
        },
        single: execute,
        maybeSingle: execute,
        then(resolve) {
          resolve(execute());
        },
      };
    },
  };
  const token = "synthetic-test-credential".repeat(2);
  const modules = {
    "@/lib/dishbee-receipt": { replayDecision },
    "@tanstack/react-router": { createFileRoute: () => (v) => v },
    zod: { z },
    "@/integrations/supabase/client.server": { supabaseAdmin: db },
  };
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: (name) => modules[name],
    crypto,
    TextEncoder,
    URL,
    Response,
    console: { error() {} },
  });
  const event = {
    eventKey: "reading-1",
    eventType: "dishbee.compliance.temperature.recorded",
    dishbeeTenantId: tenant,
    dishbeeLocationId: tables.dishbee_runtime_locations[0].dishbee_location_id,
    subjectId: "unit",
    subjectType: "asset",
    payload: { reading: 10, targetMax: 7, inRange: true },
  };
  return {
    tables,
    async send(patch = {}) {
      tables.dishbee_runtime_connections[0].token_hash = Buffer.from(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
      ).toString("hex");
      return exports.Route.server.handlers.POST({
        request: new Request("https://example.invalid/api/integrations/dishbee", {
          method: "POST",
          headers: { authorization: "Bearer " + token },
          body: JSON.stringify({ ...event, ...patch }),
        }),
      });
    },
  };
}
test("Dishbee receiver rejects tenant and payload changes and acknowledges one projected reading", async () => {
  const { tables, send } = receiver();
  assert.equal((await send({ dishbeeTenantId: crypto.randomUUID() })).status, 403);
  assert.equal(tables.dishbee_runtime_events.length, 0);
  assert.equal((await send()).status, 200);
  assert.equal((await (await send()).json()).duplicate, true);
  assert.equal((await send({ payload: { reading: 5, targetMax: 7 } })).status, 409);
  assert.equal(tables.temperature_logs.length, 1);
  assert.equal(tables.temperature_logs[0].status, "alert");
});
test("lost confirmation cannot trigger another projection", async () => {
  const { tables, send } = receiver({ loseReceipt: true });
  assert.equal((await send()).status, 503);
  assert.equal((await send()).status, 503);
  assert.equal(tables.temperature_logs.length, 1);
  assert.equal(tables.dishbee_runtime_events[0].status, "received");
});
