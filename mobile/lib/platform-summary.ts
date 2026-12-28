const labels = {
  tenants_active: "Active businesses",
  tenants_frozen: "Frozen businesses",
  locations_active: "Active premises",
  subscriptions_active: "Active subscriptions",
  trials_active: "Active trials",
  subscriptions_past_due: "Overdue subscriptions",
  checks_30d: "Checks in 30 days",
  temperature_logs_30d: "Temperature records in 30 days",
  asset_scans_30d: "Equipment scans in 30 days",
};
const views = {
  platform_owner: [
    "tenants_active",
    "locations_active",
    "subscriptions_active",
    "trials_active",
    "subscriptions_past_due",
    "tenants_frozen",
  ],
  platform_support: ["tenants_frozen", "subscriptions_past_due", "trials_active", "tenants_active"],
  platform_auditor: ["checks_30d", "temperature_logs_30d", "asset_scans_30d", "locations_active"],
} as const;
export function platformSummary(role: string, context: unknown, data: unknown) {
  if (
    !Object.hasOwn(views, role) ||
    !context ||
    typeof context !== "object" ||
    !data ||
    typeof data !== "object"
  )
    throw Error("Access unavailable");
  const scope = context as Record<string, unknown>;
  if (scope.role !== role || scope.status !== "active") throw Error("Access changed");
  const row = data as Record<string, unknown>;
  if (typeof row.generated_at !== "string" || !Number.isFinite(Date.parse(row.generated_at)))
    throw Error("No verified timestamp");
  const metrics = views[role as keyof typeof views].map((key) => {
    const value = row[key];
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
      throw Error("Incomplete totals");
    return { label: labels[key], value };
  });
  return { generatedAt: row.generated_at, metrics };
}
