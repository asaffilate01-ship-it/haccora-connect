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

/**
 * Derive service-side scope from membership, never the selected profile site.
 * @param {{status?: string, role?: string, role_profile_id?: string | null, default_location_id?: string | null} | null} membership
 * @param {{active: boolean, action_permissions: string[]} | null} [profile]
 */
export function reminderScope(membership, profile = null) {
  if (
    membership?.status !== "active" ||
    !["owner", "manager", "chef", "staff"].includes(membership.role)
  ) return null;
  const custom = membership.role_profile_id != null;
  if (
    custom &&
    (profile?.active !== true || !Array.isArray(profile.action_permissions))
  ) return null;
  const supervisor = ["owner", "manager"].includes(membership.role);
  const allows = (permission) =>
    supervisor && (!custom || profile.action_permissions.includes(permission));
  return {
    companyWide: allows("records.signOff"),
    reviewDeliveries: allows("purchasing.receive"),
    manageEquipment: allows("assets.manage"),
    locationId: membership.default_location_id ?? null,
  };
}

export function reminderScopeAllows(template, scope) {
  if (!scope || !isScheduledReminder(template)) return false;
  if (template === "fitness_to_work_review") return scope.companyWide;
  if (template === "rejected_delivery_review") return scope.reviewDeliveries;
  if (template === "start_of_day") {
    return scope.companyWide || scope.locationId !== null;
  }
  if (template === "equipment_service_due") {
    return scope.manageEquipment || scope.locationId !== null;
  }
  return true;
}

// These are the only fields exposed to delivery providers. Never include
// counts, health details, staff names, or stale service-role query results.
const reminderContent = {
  start_of_day: [
    "Start today's food-safety routine",
    "info",
    "/app/routines",
    "/dashboard",
  ],
  open_issues: [
    "Food-safety issues need attention",
    "warning",
    "/app/control-centre",
    "/actions",
  ],
  fitness_to_work_review: [
    "A confidential review needs attention",
    "critical",
    "/app/health",
    "/fitness-to-work",
  ],
  rejected_delivery_review: [
    "Delivery review needed",
    "warning",
    "/app/goodsin",
    "/goods-in",
  ],
  compliance_expiry: [
    "Compliance evidence needs review",
    "warning",
    "/app/documents",
    "/documents",
  ],
  equipment_service_due: [
    "Equipment check or service is due",
    "warning",
    "/app/assets",
    "/assets",
  ],
  staff_induction_due: [
    "Staff instruction needs acknowledgement",
    "warning",
    "/app/inductions",
    "/inductions",
  ],
  weekly_digest: [
    "Your weekly Haccora review",
    "info",
    "/app/control-centre",
    "/actions",
  ],
};

export function scheduledReminderPayload(template, channel) {
  if (!isScheduledReminder(template)) return null;
  const [title, severity, route, nativeRoute] = reminderContent[template];
  // External notification previews must not disclose the subject of a
  // confidential health review. Details stay in the authenticated workspace.
  const privatePreview = template === "fitness_to_work_review" &&
    channel !== "in_app";
  return {
    title: privatePreview ? "Haccora: review needed" : title,
    message: template === "start_of_day"
      ? "Review today’s checks and scheduled cleaning tasks in Haccora."
      : "Open Haccora to review records available in your workspace.",
    severity,
    route: privatePreview ? "/app/alerts" : route,
    nativeRoute: privatePreview ? "/alerts" : nativeRoute,
  };
}

/** Pending site-dependent work must not follow a staff member to another site. */
export function reminderScopeKey(template, scope) {
  if (!reminderScopeAllows(template, scope)) return null;
  if (template === "start_of_day") {
    return scope.companyWide ? "company" : `site:${scope.locationId}`;
  }
  if (template === "equipment_service_due") {
    return scope.manageEquipment ? "company" : `site:${scope.locationId}`;
  }
  if (
    template === "open_issues" || template === "compliance_expiry" ||
    template === "staff_induction_due"
  ) {
    return scope.companyWide ? "company" : "personal";
  }
  return "eligible";
}

export function queuedScopeMatches(template, scope, payload) {
  const key = reminderScopeKey(template, scope);
  if (key === null) return false;
  // Legacy jobs have no scope stamp. They can only be delivered with the
  // new generic payload and after the current permission check.
  if (payload?.scope_key === undefined) return true;
  return payload.scope_key === key;
}
