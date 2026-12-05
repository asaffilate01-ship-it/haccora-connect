import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("native waste shares the web quantity and cost evidence contract", () => {
  assert.equal(read("../mobile/lib/waste-evidence.ts"), read("../src/lib/waste-evidence.ts"));
  const route = read("../mobile/app/waste.tsx");
  assert.match(route, /parseWasteForm\(form\)/);
  assert.match(route, /verifyWastePeriod\(/);
  assert.match(route, /summarizeWaste\(rows\)/);
  assert.match(route, /readEvidencePages<WasteRow>/);
  assert.match(route, /\.eq\("organization_id", organizationId\)/);
  assert.match(route, /\.eq\("location_id", locationId\)/);
  assert.match(route, /Europe\/London/);
});

test("native waste requires live actor, kitchen and membership before submission", () => {
  const route = read("../mobile/app/waste.tsx");
  assert.match(route, /supabase.auth.getUser\(\)/);
  assert.match(route, /workspace.organization_id !== organizationId/);
  assert.match(route, /workspace.location_id !== locationId/);
  assert.match(route, /workspace.membership_status !== "active"/);
  assert.match(route, /workspace.service_status !== "active"/);
  assert.match(route, /current.data.session\?\.user.id !== userId/);
  assert.match(route, /pending \?\?/);
  assert.match(route, /Crypto.randomUUID\(\)/);
  assert.match(route, /confirmsWasteWrite\(saved, values, scope\)/);
  assert.match(route, /Stock balances have not changed/);
  assert.doesNotMatch(route, /enqueue\(|\.from\("stock_items"\)/);
});

test("native waste is reachable from quick log and inventory with responsive inputs", () => {
  const route = read("../mobile/app/waste.tsx");
  assert.match(read("../mobile/app/_layout.tsx"), /<Stack.Screen name="waste"/);
  assert.match(read("../mobile/app/quick-log.tsx"), /"\/waste", Trash2/);
  assert.match(read("../mobile/app/more.tsx"), /"\/waste", ALL_TENANT_ROLES/);
  assert.match(route, /useWindowDimensions\(\)/);
  assert.match(route, /width >= 700/);
  assert.match(route, /No period totals are shown/);
  assert.match(route, /pending entry is not stored offline/);
});
