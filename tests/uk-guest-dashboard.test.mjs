import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  entryRoute,
  shiftLinks,
  invitationUrl,
  templates,
  tools,
} from "../mobile/lib/public-home.ts";
import { unpack, choices } from "../mobile/lib/vendor-orders.ts";
import { COMMERCIAL_PLANS } from "../mobile/lib/commercial-plans.ts";
const read = (p) => readFileSync(p, "utf8");
const base = {
  session: {},
  loading: false,
  role: "owner",
  platformRole: null,
  workspaceReady: true,
  serviceStatus: "active",
};
test("guest, restoring, platform, inspector, blocked and signed-in routes stay distinct", () => {
  for (const role of ["owner", "manager", "chef", "staff", "inspector"]) {
    const s = { ...base, role };
    assert.equal(entryRoute({ ...s, session: null }), "public");
    assert.equal(entryRoute({ ...s, loading: true }), "loading");
    assert.equal(entryRoute({ ...s, workspaceReady: false }), "/onboarding");
    for (const serviceStatus of ["closed", "frozen"])
      assert.equal(entryRoute({ ...s, serviceStatus }), "/account-status");
    assert.equal(entryRoute(s), role === "inspector" ? "/inspection-readiness" : "/dashboard");
  }
  for (const platformRole of ["platform_owner", "platform_auditor", "platform_support"])
    assert.equal(entryRoute({ ...base, platformRole, workspaceReady: false }), "/platform-access");
});
test("dashboard tools follow ordering and delivery permissions", () => {
  for (const role of ["owner", "manager", "chef", "staff", "inspector", "unknown"]) {
    const paths = shiftLinks(role, false).map((x) => x[1]);
    assert.equal(paths.includes("/billing"), role === "owner");
    assert.equal(paths.includes("/orders"), false);
    assert.equal(paths.includes("/goods-in"), false);
    if (["inspector", "unknown"].includes(role)) assert.deepEqual(paths, []);
    for (const path of paths) assert.ok(read("mobile/app" + path + ".tsx").length);
  }
  assert.ok(shiftLinks("chef", true, ["purchasing.receive"]).some(([, to]) => to === "/goods-in"));
  assert.ok(shiftLinks("manager", true).some(([, to]) => to === "/orders"));
});
test("team and inspector invitations stay on the existing first party handler", () => {
  const token = "a".repeat(36);
  for (const key of ["invite", "inspectorInvite"])
    assert.equal(
      invitationUrl("https://app.haccora.co.uk/login?" + key + "=" + token),
      "https://haccora.co.uk/login?" + key + "=" + token,
    );
  for (const url of [
    "https://haccora.co.uk.invalid/login",
    "http://haccora.co.uk/login",
    "https://example.org/login",
    "https://x@haccora.co.uk/login",
    "https://haccora.co.uk/login?redirect=/app&x=",
  ])
    assert.equal(invitationUrl(url + "?invite=" + token), null);
  assert.equal(
    invitationUrl("https://haccora.co.uk/login?invite=" + token + "&inspectorInvite=" + token),
    null,
  );
});
test("website and native plans match; signed-out launch does not require a tenant", () => {
  assert.equal(read("mobile/lib/commercial-plans.ts"), read("src/lib/commercial-plans.ts"));
  assert.deepEqual(
    COMMERCIAL_PLANS.map((x) => x.pricePence),
    [999, 2499, 5999, 14999, null],
  );
  const manifest = JSON.parse(read("public/manifest.webmanifest"));
  assert.equal(manifest.id, "/app");
  assert.equal(manifest.start_url, "/?launch=pwa");
  assert.equal(templates.length, 3);
  assert.equal(tools.length, 5);
  const home = read("mobile/components/public-home.tsx");
  for (const label of [
    "Home",
    "Features",
    "Pricing",
    "Help",
    "Sign in",
    "Open invitation",
    "Request two-month trial",
  ])
    assert.ok(home.includes(label));
  assert.doesNotMatch(home, /supabase|\/practice|\/demo/);
});
test("vendor orders reject malformed data and constrain acknowledgements", () => {
  assert.equal(read("mobile/lib/vendor-orders.ts"), read("src/lib/vendor-orders.ts"));
  assert.throws(() => unpack([{}]));
  const order = {
    id: "1",
    number: "PO",
    customer: "Example",
    supplier: "Vendor",
    site: "North",
    state: "sent",
    total: 4,
    lines: [{ name: "Tea", qty: 1, unit: "kg" }],
    updates: [],
  };
  assert.deepEqual(choices(unpack([order])[0]), ["accepted", "issue"]);
  assert.deepEqual(choices({ ...order, updates: [{ event: "accepted" }] }), [
    "in_transit",
    "issue",
  ]);
  assert.deepEqual(choices({ ...order, updates: [{ event: "issue" }] }), []);
  assert.deepEqual(choices({ ...order, state: "received" }), []);
});
