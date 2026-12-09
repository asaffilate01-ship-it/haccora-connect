import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateSchemaReadiness,
  schemaRequirements,
} from "../supabase/functions/_shared/schema-readiness.ts";

test("read-only schema probes include actual Omniqora identifiers and critical supporting tables", () => {
  const columns = new Map(schemaRequirements.map(([, table, fields]) => [table, fields]));
  assert.equal(columns.get("omniqora_ai_runs"), "omniqora_run_id,organization_id,status");
  for (const table of [
    "franchise_invites",
    "cleaning_tasks",
    "cleaning_completions",
    "traceability_sale_allocations",
    "traceability_batch_events",
    "omniqora_connections",
    "omniqora_projection_inbox",
    "omniqora_entity_links",
    "omniqora_location_links",
    "dishbee_runtime_connections",
    "dishbee_runtime_locations",
    "dishbee_runtime_entity_maps",
    "dishbee_trace_order_lines",
    "dishbee_trace_batch_links",
  ]) {
    assert.ok(columns.has(table), table);
  }
  assert.equal(new Set(schemaRequirements.map(([key]) => key)).size, schemaRequirements.length);
});

test("schema readiness requires every probe to succeed and exposes only safe feature status", async () => {
  const good = await evaluateSchemaReadiness(async () => true);
  assert.equal(good.ready, true);
  assert.equal(good.availableCount, schemaRequirements.length);
  const incomplete = await evaluateSchemaReadiness(async (table) => {
    if (table === "omniqora_ai_runs") throw new Error("private provider details");
    return table !== "dishbee_runtime_locations";
  });
  assert.equal(incomplete.ready, false);
  assert.equal(incomplete.availableCount, incomplete.totalCount - 2);
  assert.deepEqual(
    incomplete.items.filter((item) => !item.available).map((item) => item.key),
    ["ai-evidence", "dishbee-location-maps"],
  );
  assert.doesNotMatch(JSON.stringify(incomplete), /private provider details/);
});
