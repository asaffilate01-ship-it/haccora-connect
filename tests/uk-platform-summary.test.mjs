import test from "node:test";
import assert from "node:assert/strict";
import { platformSummary } from "../mobile/lib/platform-summary.ts";
const sample = {
  generated_at: "2026-12-28T10:25:00Z",
  tenants_active: 12,
  tenants_frozen: 0,
  locations_active: 14,
  subscriptions_active: 11,
  trials_active: 1,
  subscriptions_past_due: 0,
  checks_30d: 323,
  asset_scans_30d: 34,
  temperature_logs_30d: 129,
  mrr_pence: 200000,
  email: "private@example.test",
};
for (const [role, expected] of Object.entries({
  platform_owner: [12, 14, 11, 1, 0, 0],
  platform_support: [0, 0, 1, 12],
  platform_auditor: [323, 129, 34, 14],
})) {
  test(role + " only projects permitted metrics and verified totals", () => {
    const scope = { role, status: "active" };
    const result = platformSummary(role, scope, sample);
    assert.deepEqual(
      result.metrics.map((m) => m.value),
      expected,
    );
    assert.doesNotMatch(JSON.stringify(result), /private|email|mrr_pence|200000/);
    for (const invalid of [null, { ...scope, status: "revoked" }, { ...scope, role: "staff" }])
      assert.throws(() => platformSummary(role, invalid, sample));
    for (const invalid of [
      {},
      null,
      { ...sample, generated_at: "bad" },
      { ...sample, tenants_active: null, checks_30d: -1 },
    ])
      assert.throws(() => platformSummary(role, scope, invalid));
  });
}
test("workspace roles cannot use platform summaries", () => {
  for (const role of ["owner", "manager", "chef", "staff", "inspector", "constructor", "__proto__"])
    assert.throws(() => platformSummary(role, { role, status: "active" }, sample));
});

import { inspectorDestination, evidenceScopes } from "../mobile/lib/inspector-access.ts";
test("inspection sessions need separate live grants for equipment and documents", () => {
  const scopes = evidenceScopes(["documents", null, 1, "documents"]);
  assert.deepEqual(scopes, ["documents"]);
  assert.deepEqual(evidenceScopes("equipment"), []);
  assert.equal(inspectorDestination("/documents", scopes, null), true);
  assert.equal(inspectorDestination("/documents", [], null), false);
  for (const path of ["/assets", "/assets/item"]) {
    assert.equal(inspectorDestination(path, scopes, "a"), false);
    assert.equal(inspectorDestination(path, ["equipment"], null), false);
    assert.equal(inspectorDestination(path, ["equipment"], "a"), true);
  }
  for (const path of ["/billing", "/orders", "/suppliers", "/assets-other"])
    assert.equal(inspectorDestination(path, ["equipment", "documents"], "a"), false);
});
