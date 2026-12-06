import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../mobile/app/incidents.tsx", import.meta.url), "utf8");

test("native incident review reads complete scoped evidence and refreshes on focus", () => {
  assert.match(source, /readEvidencePages<ReviewIncident>/);
  assert.match(source, /count: "exact"/);
  assert.match(source, /\.eq\("organization_id", organizationId\)/);
  assert.match(source, /\.eq\("location_id", locationId\)/);
  assert.match(source, /\.neq\("status", "closed"\)/);
  assert.match(source, /\.order\("id"\)/);
  assert.match(source, /\.range\(from, to\)/);
  assert.match(source, /useFocusedEvidence\(load\)/);
  assert.doesNotMatch(source, /\.limit\(50\)/);
});

test("native incident review suppresses unavailable counts and prioritises urgent records", () => {
  assert.match(source, /status === "ready" \? data : \[\]/);
  assert.match(source, /record\.severity === "critical" \|\| record\.severity === "high"/);
  assert.match(source, /filter === "urgent" \? urgent : ordered/);
  assert.match(source, /filtered\.slice\(0, limit\)/);
  assert.match(source, /Refresh before making decisions/);
  assert.match(source, /accessibilityState=\{\{ selected: filter === "urgent" \}\}/);
  assert.match(source, /page: \{ \.\.\.screen, gap: 12 \}/);
});
