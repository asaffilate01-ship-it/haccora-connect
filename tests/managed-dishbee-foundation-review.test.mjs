import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const sql = await read("scripts/managed-repairs/dishbee-foundation-review.sql");

test("managed candidate is a guarded single transaction without ledger manipulation", () => {
  assert.equal((sql.match(/^begin;$/gm) ?? []).length, 1);
  assert.equal((sql.match(/^commit;$/gm) ?? []).length, 1);
  const guard = sql.indexOf("do $repair_guard$");
  const firstTable = sql.indexOf("create table if not exists");
  assert.ok(guard >= 0 && firstTable > guard);
  assert.match(sql, /existing relation/);
  assert.match(sql, /existing routine/);
  assert.match(sql, /missing dependency/);
  assert.match(sql, /audit entity type differs/);
  assert.doesNotMatch(sql, /(?:supabase_migrations|drizzle)\./i);
  assert.match(sql, /'integration.configure','dishbee_runtime_connection',\s*v_connection,null/);
  assert.match(sql, /encode\(extensions\.digest\(/);
});

test("runtime foundation preserves source uniqueness and denies client setup and raw tables", () => {
  for (const table of [
    "dishbee_runtime_connections",
    "dishbee_runtime_locations",
    "dishbee_runtime_entity_maps",
    "dishbee_runtime_events",
  ]) {
    assert.ok(sql.includes("alter table public." + table + " enable row level security"));
  }
  assert.match(sql, /unique\(connection_id,event_key\)/);
  const hardening = sql.slice(sql.indexOf("-- Do not expose tokens"));
  assert.match(hardening, /from public, anon, authenticated;/);
  assert.match(hardening, /has_column_privilege\('authenticated'.*'token_hash','SELECT'\)/);
  assert.match(hardening, /has_function_privilege\('authenticated'.*configure_my_dishbee_runtime/);
  assert.match(hardening, /grant execute on function public.get_my_dishbee_runtime\(uuid\)/);
  assert.match(hardening, /Dishbee candidate verification failed: privilege boundary/);
});

test("status RPC is scoped to the active authorised organisation and redacts provider errors", () => {
  const status = sql.slice(sql.indexOf("create or replace function public.get_my_dishbee_runtime"));
  assert.match(status, /p_organization is distinct from public.current_organization_id\(\)/);
  assert.match(status, /m.user_id=auth.uid\(\) and m.status='active'/);
  assert.match(status, /o.service_status='active'/);
  assert.match(status, /where c.organization_id=p_organization/);
  assert.match(status, /'lastError',case when c.last_error is not null/);
  assert.doesNotMatch(status, /'lastError',c.last_error/);
});
