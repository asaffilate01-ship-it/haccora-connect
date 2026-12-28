export const publicOrigin = "https://haccora.co.uk";
export const templates = [
  ["Opening checklist", "/solutions/opening-checklist"],
  ["Allergen matrix", "/solutions/allergen-matrix"],
  ["Temperature log", "/solutions/temperature-logs"],
] as const;
export const tools = [
  ["Daily checks", "Opening, service and closing routines", "/features"],
  ["Temperature records", "Spot exceptions and follow up", "/solutions/temperature-logs"],
  ["Allergens and labels", "Keep ingredient information together", "/solutions/allergen-matrix"],
  [
    "Suppliers and deliveries",
    "Trace incoming goods and records",
    "/solutions/supplier-traceability",
  ],
  ["Inspection evidence", "Review the day’s records by site", "/home#product-preview"],
] as const;
export function invitationUrl(input: string) {
  try {
    const url = new URL(input.trim());
    if (
      ![publicOrigin, "https://app.haccora.co.uk"].includes(url.origin) ||
      url.pathname !== "/login" ||
      url.username ||
      url.password ||
      url.hash
    )
      return null;
    const keys = Array.from(url.searchParams.keys());
    if (keys.length !== 1 || !["invite", "inspectorInvite"].includes(keys[0])) return null;
    const key = keys[0];
    const token = url.searchParams.get(key);
    if (!token || !/^[a-zA-Z0-9._~-]{16,512}$/.test(token)) return null;
    return publicOrigin + "/login?" + key + "=" + encodeURIComponent(token);
  } catch {
    return null;
  }
}

export function entryRoute(s: {
  session: unknown;
  loading: boolean;
  platformRole: string | null;
  role: string | null;
  workspaceReady: boolean;
  serviceStatus: string | null;
}) {
  if (s.loading) return "loading";
  if (!s.session) return "public";
  if (s.platformRole) return "/platform-access";
  if (!s.workspaceReady) return "/onboarding";
  if (s.serviceStatus !== "active") return "/account-status";
  return s.role === "inspector" ? "/inspection-readiness" : "/dashboard";
}
export function shiftLinks(
  role: string | null,
  ordering: boolean,
  permissions: readonly string[] = [],
) {
  const sets: Record<string, string[][]> = {
    owner: [
      ["Sites", "/kitchens"],
      ["Team", "/staff-compliance"],
      ["Suppliers", "/suppliers"],
      ["Billing", "/billing"],
    ],
    manager: [
      ["Checks", "/checks"],
      ["Actions", "/actions"],
      ["Team", "/staff-compliance"],
      ["Diary", "/diary"],
    ],
    chef: [
      ["Temperatures", "/temperature"],
      ["Allergens", "/allergens"],
      ["Deliveries", "/goods-in"],
      ["Labels", "/ppds"],
    ],
    staff: [
      ["Checks", "/checks"],
      ["Quick log", "/quick-log"],
      ["Actions", "/actions"],
      ["Diary", "/diary"],
    ],
  };
  const items = (sets[role ?? ""] ?? []).filter(
    ([, path]) => path !== "/goods-in" || permissions.includes("purchasing.receive"),
  );
  return ordering && ["owner", "manager", "chef"].includes(role ?? "")
    ? [...items, ["Orders", "/orders"]]
    : items;
}
