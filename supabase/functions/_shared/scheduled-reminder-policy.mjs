// Scheduled reminders only: transactional notifications have separate rules.
const issueTemplates = [
  "open_issues",
  "fitness_to_work_review",
  "rejected_delivery_review",
];
const expiryTemplates = [
  "compliance_expiry",
  "equipment_service_due",
  "staff_induction_due",
];
const managerTemplates = ["fitness_to_work_review", "rejected_delivery_review"];

export function isScheduledReminder(template) {
  return template === "start_of_day" || template === "weekly_digest" ||
    issueTemplates.includes(template) || expiryTemplates.includes(template);
}

export function scheduledReminderAllowed(
  template,
  channel,
  membership,
  organization,
  preference,
) {
  if (!isScheduledReminder(template)) return false;
  if (
    membership?.status !== "active" ||
    !["owner", "manager", "chef", "staff"].includes(membership.role) ||
    organization?.service_status !== "active" ||
    organization.archived_at !== null ||
    !preference
  ) return false;
  if (channel === "email" && preference.email_enabled !== true) return false;
  if (channel === "push" && preference.push_enabled !== true) return false;
  if (!["in_app", "email", "push"].includes(channel)) return false;
  if (
    managerTemplates.includes(template) &&
    !["owner", "manager"].includes(membership.role)
  ) return false;
  if (preference.critical_only && template !== "fitness_to_work_review") {
    return false;
  }
  if (template === "weekly_digest") {
    return channel === "email" && preference.weekly_digest === true;
  }
  if (template === "start_of_day") {
    return preference.start_of_day_enabled === true;
  }
  if (issueTemplates.includes(template)) {
    return preference.issue_alerts_enabled === true;
  }
  return preference.expiry_alerts_enabled === true;
}
