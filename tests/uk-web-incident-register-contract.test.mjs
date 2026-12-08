import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../src/routes/app.incidents.tsx", import.meta.url), "utf8");

test("web incident register reads scoped complete evidence and retires stale requests", () => {
  assert.match(source, /readEvidencePages<Row>/);
  assert.match(source, /count: "exact"/);
  assert.match(source, /\.eq\("organization_id", organizationId\)/);
  assert.match(source, /\.eq\("location_id", locationId\)/);
  assert.match(source, /\.range\(from, to\)/);
  assert.match(source, /request === generation\.current/);
  assert.match(source, /generation\.current \+= 1/);
  assert.match(source, /available \? openItems\.length : null/);
  assert.match(source, /Incident evidence is unavailable/);
});

test("web incident writes require permission, premises and confirmed returned row", () => {
  assert.match(source, /can\(user\.role, "incidents.report", user\.actionPermissions\)/);
  assert.match(source, /can\(user\.role, "incidents.close", user\.actionPermissions\)/);
  assert.match(source, /organization_id: organizationId/);
  assert.match(source, /location_id: locationId/);
  assert.match(source, /writing\.current/);
  assert.match(source, /error \|\| !data\?\.id/);
  assert.match(source, /error \|\| data\?\.id !== id/);
  assert.match(source, /\.neq\("status", "closed"\)/);
});

test("web incident queue handles native categories and critical severity", () => {
  assert.match(source, /food_safety: \{ label: "Food safety" \}/);
  assert.match(source, /row\.severity === "high" \|\| row\.severity === "critical"/);
  assert.match(source, /CAT_META\[i\.kind as Kind\]\?\.label/);
  assert.match(source, /ordered\.slice\(0, limit\)/);
  assert.match(source, /aria-pressed=\{filter === value\}/);
  assert.match(source, /timeZone: "Europe\/London"/);
});
