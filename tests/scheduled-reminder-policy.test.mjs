import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  isScheduledReminder,
  queuedScopeMatches,
  reminderScope,
  reminderScopeAllows,
  reminderScopeKey,
  scheduledReminderAllowed,
  scheduledReminderPayload,
} from "../supabase/functions/_shared/scheduled-reminder-policy.mjs";

const member = { status: "active", role: "manager" };
const org = { service_status: "active", archived_at: null };
const pref = {
  email_enabled: true,
  push_enabled: true,
  critical_only: false,
  weekly_digest: true,
  start_of_day_enabled: true,
  issue_alerts_enabled: true,
  expiry_alerts_enabled: true,
};

const allowed = (template, channel, membership = member, organization = org, preference = pref) =>
  scheduledReminderAllowed(template, channel, membership, organization, preference);

test("scheduled delivery rejects revoked access and inactive companies", () => {
  assert.equal(allowed("open_issues", "email"), true);
  assert.equal(allowed("open_issues", "email", null), false);
  assert.equal(allowed("open_issues", "email", { ...member, status: "revoked" }), false);
  assert.equal(allowed("open_issues", "email", { ...member, role: "inspector" }), false);
  assert.equal(
    allowed("open_issues", "email", member, { ...org, service_status: "suspended" }),
    false,
  );
  assert.equal(
    allowed("open_issues", "email", member, { ...org, archived_at: "2026-12-03" }),
    false,
  );
  assert.equal(allowed("open_issues", "email", member, null), false);
  assert.equal(allowed("open_issues", "email", member, org, null), false);
});

test("current channel and category preferences are enforced at delivery", () => {
  assert.equal(
    allowed("compliance_expiry", "push", member, org, { ...pref, push_enabled: false }),
    false,
  );
  assert.equal(
    allowed("compliance_expiry", "email", member, org, { ...pref, email_enabled: false }),
    false,
  );
  const noExternalChannels = { ...pref, email_enabled: false, push_enabled: false };
  assert.equal(allowed("compliance_expiry", "in_app", member, org, noExternalChannels), true);
  const noExpiry = { ...pref, expiry_alerts_enabled: false };
  assert.equal(allowed("equipment_service_due", "in_app", member, org, noExpiry), false);
  assert.equal(
    allowed("open_issues", "in_app", member, org, { ...pref, issue_alerts_enabled: false }),
    false,
  );
  assert.equal(
    allowed("start_of_day", "in_app", member, org, { ...pref, start_of_day_enabled: false }),
    false,
  );
  assert.equal(
    allowed("weekly_digest", "email", member, org, { ...pref, weekly_digest: false }),
    false,
  );
  assert.equal(allowed("weekly_digest", "push"), false);
  assert.equal(allowed("open_issues", "sms"), false);
});

test("critical-only users receive critical manager reminders, not warnings or digests", () => {
  const critical = { ...pref, critical_only: true };
  for (const template of [
    "start_of_day",
    "open_issues",
    "rejected_delivery_review",
    "compliance_expiry",
    "equipment_service_due",
    "staff_induction_due",
    "weekly_digest",
  ]) {
    assert.equal(allowed(template, "email", member, org, critical), false);
  }
  assert.equal(allowed("fitness_to_work_review", "email", member, org, critical), true);
  assert.equal(
    allowed("fitness_to_work_review", "email", { ...member, role: "staff" }, org, critical),
    false,
  );
  assert.equal(allowed("rejected_delivery_review", "in_app", { ...member, role: "chef" }), false);
});

test("qualification reminders and transactional messages keep their separate policies", () => {
  assert.equal(isScheduledReminder("food_hygiene_review"), false);
  assert.equal(isScheduledReminder("invite"), false);
  assert.equal(isScheduledReminder("unknown"), false);
  assert.equal(allowed("invite", "email"), false);
});

test("assigned kitchen constrains chefs and staff independently of UI selection", () => {
  for (const role of ["staff", "chef"]) {
    const scope = reminderScope({
      status: "active",
      role,
      default_location_id: "kitchen-a",
      current_location_id: "kitchen-b",
    });
    assert.equal(scope.companyWide, false);
    assert.equal(scope.manageEquipment, false);
    assert.equal(scope.locationId, "kitchen-a");
    assert.equal(reminderScopeKey("equipment_service_due", scope), "site:kitchen-a");
    assert.equal(reminderScopeKey("start_of_day", scope), "site:kitchen-a");
    assert.equal(reminderScopeKey("compliance_expiry", scope), "personal");
    assert.equal(reminderScopeAllows("fitness_to_work_review", scope), false);
    assert.equal(reminderScopeAllows("rejected_delivery_review", scope), false);
  }
});

test("unassigned staff cannot fall back to company-wide equipment or kitchen reminders", () => {
  const scope = reminderScope({ status: "active", role: "staff" });
  assert.equal(reminderScopeAllows("equipment_service_due", scope), false);
  assert.equal(reminderScopeAllows("start_of_day", scope), false);
  assert.equal(reminderScopeAllows("staff_induction_due", scope), true);
});

test("custom manager roles only receive the review scopes they retain", () => {
  const custom = { ...member, role_profile_id: "limited", default_location_id: "kitchen-a" };
  const scope = reminderScope(custom, {
    active: true,
    action_permissions: ["purchasing.receive"],
  });
  assert.equal(scope.companyWide, false);
  assert.equal(reminderScopeAllows("fitness_to_work_review", scope), false);
  assert.equal(reminderScopeAllows("rejected_delivery_review", scope), true);
  assert.equal(reminderScopeKey("equipment_service_due", scope), "site:kitchen-a");
  assert.equal(reminderScopeKey("open_issues", scope), "personal");
  assert.equal(reminderScope(custom), null);
  assert.equal(reminderScope(custom, { active: false, action_permissions: [] }), null);
  const signOff = reminderScope(custom, {
    active: true,
    action_permissions: ["records.signOff"],
  });
  assert.equal(reminderScopeAllows("fitness_to_work_review", signOff), true);
  assert.equal(reminderScopeAllows("rejected_delivery_review", signOff), false);
  assert.equal(reminderScopeKey("open_issues", signOff), "company");
  assert.equal(reminderScope(member).companyWide, true);
});

test("pending jobs cannot follow an employee into a new kitchen or wider former scope", () => {
  const scope = reminderScope({
    status: "active",
    role: "staff",
    default_location_id: "kitchen-b",
  });
  assert.equal(queuedScopeMatches("start_of_day", scope, { scope_key: "site:kitchen-a" }), false);
  assert.equal(queuedScopeMatches("start_of_day", scope, { scope_key: "site:kitchen-b" }), true);
  assert.equal(queuedScopeMatches("open_issues", scope, { scope_key: "company" }), false);
  assert.equal(queuedScopeMatches("open_issues", scope, { scope_key: "personal" }), true);
  assert.equal(queuedScopeMatches("open_issues", scope, {}), true);
  assert.equal(queuedScopeMatches("fitness_to_work_review", scope, {}), false);
  assert.equal(queuedScopeMatches("open_issues", null, {}), false);
});

test("external health reminders conceal confidential details and link to the alert inbox", () => {
  for (const channel of ["email", "push"]) {
    const payload = scheduledReminderPayload("fitness_to_work_review", channel);
    assert.equal(payload.title, "Haccora: review needed");
    assert.equal(payload.severity, "critical");
    assert.equal(payload.route, "/app/alerts");
    assert.equal(payload.nativeRoute, "/alerts");
    assert.deepEqual(Object.keys(payload).sort(), [
      "message",
      "nativeRoute",
      "route",
      "severity",
      "title",
    ]);
  }
  const internal = scheduledReminderPayload("fitness_to_work_review", "in_app");
  assert.equal(internal.route, "/app/health");
  assert.equal(internal.nativeRoute, "/fitness-to-work");
  assert.equal(scheduledReminderPayload("unknown", "email"), null);
  assert.equal(scheduledReminderPayload("food_hygiene_review", "email"), null);
});

test("scheduled reminders link to the same source on web, mobile and native push", async () => {
  const read = (path) => readFile(new URL(path, import.meta.url), "utf8");
  const [web, native, push] = await Promise.all([
    read("../src/routes/app.alerts.tsx"),
    read("../mobile/app/alerts.tsx"),
    read("../mobile/lib/push.ts"),
  ]);
  for (const kind of [
    "start_of_day",
    "open_issues",
    "weekly_digest",
    "fitness_to_work_review",
    "rejected_delivery_review",
    "compliance_expiry",
    "equipment_service_due",
    "staff_induction_due",
  ]) {
    const internal = scheduledReminderPayload(kind, "in_app");
    const external = scheduledReminderPayload(kind, "push");
    assert.ok(web.includes(`case "${kind}":`), `${kind} has a web alert source`);
    assert.ok(web.includes(`to: "${internal.route}"`), `${kind} web route exists`);
    assert.ok(native.includes(`${kind}: "${internal.nativeRoute}"`), `${kind} native source`);
    assert.ok(push.includes(`"${external.nativeRoute}"`), `${kind} push route is allowed`);
    assert.ok(!external.message.includes("scope_key"));
  }
  assert.match(web, /permissions.includes\("records.signOff"\)/);
  assert.match(native, /permissions.includes\("records.signOff"\)/);
  assert.match(web, /permissions.includes\("purchasing.receive"\)/);
  assert.match(native, /permissions.includes\("purchasing.receive"\)/);
});
