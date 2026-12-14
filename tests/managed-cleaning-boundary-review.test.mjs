import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const sql = await read("scripts/managed-repairs/cleaning-boundary-review.sql");

test("cleaning repair is guarded, transactional and outside migration history", () => {
  assert.equal((sql.match(/^begin;$/gm) ?? []).length, 1);
  assert.equal((sql.match(/^commit;$/gm) ?? []).length, 1);
  const guard = sql.indexOf("do $cleaning_guard$");
  assert.ok(
    guard >= 0 && guard < sql.indexOf("create function public.cleaning_member_site_access"),
  );
  assert.match(sql, /partially installed policies/);
  assert.match(sql, /missing or changed column/);
  assert.match(sql, /legacy completion policy differs/);
  assert.doesNotMatch(sql, /(?:supabase_migrations|drizzle)\./i);
  assert.doesNotMatch(sql, /^\s*(?:delete from|update|truncate|drop table)\s+public\./im);
});

test("candidate preserves scoped inspector evidence and immutable completion history", () => {
  assert.match(sql, /m.user_id=auth.uid\(\)/);
  assert.match(sql, /m.default_location_id/);
  assert.match(sql, /o.service_status='active'/);
  assert.equal((sql.match(/as restrictive for/g) ?? []).length, 5);
  assert.match(sql, /has_valid_inspector_grant\(organization_id,'cleaning',location_id\)/);
  assert.match(
    sql,
    /revoke update,delete on public.cleaning_completions from public,anon,authenticated/,
  );
  assert.match(
    sql,
    /has_any_column_privilege\('authenticated','public.cleaning_completions','UPDATE'\)/,
  );
  assert.match(sql, /Cleaning candidate verification failed: privilege boundary/);
});
