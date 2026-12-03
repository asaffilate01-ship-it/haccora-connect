import test from "node:test";
import assert from "node:assert/strict";
import {
  isScheduledReminder,
  scheduledReminderAllowed,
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
