const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const roles = ["owner", "manager", "chef", "staff"] as const;

export type WorkspaceChoice = {
  organization_id: string;
  organization_name: string;
  location_id: string;
  location_name: string;
  role: (typeof roles)[number];
};

export function decodeWorkspaceChoices(value: unknown): WorkspaceChoice[] {
  if (!Array.isArray(value)) throw new Error("Workspace choices unavailable");
  const seen = new Set<string>();
  return value.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error("Invalid workspace choice");
    }
    const row = entry as Record<string, unknown>;
    if (
      typeof row.organization_id !== "string" ||
      !uuid.test(row.organization_id) ||
      typeof row.location_id !== "string" ||
      !uuid.test(row.location_id) ||
      typeof row.organization_name !== "string" ||
      !row.organization_name.trim() ||
      typeof row.location_name !== "string" ||
      !row.location_name.trim() ||
      !roles.some((role) => role === row.role)
    ) {
      throw new Error("Invalid workspace choice");
    }
    const key = row.organization_id + ":" + row.location_id;
    if (seen.has(key)) throw new Error("Duplicate workspace choice");
    seen.add(key);
    return {
      organization_id: row.organization_id,
      organization_name: row.organization_name,
      location_id: row.location_id,
      location_name: row.location_name,
      role: row.role as WorkspaceChoice["role"],
    };
  });
}

export function sameWorkspace(value: unknown, choice: WorkspaceChoice) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return row.organization_id === choice.organization_id && row.location_id === choice.location_id;
}

export function confirmedWorkspace(value: unknown, choice: WorkspaceChoice) {
  if (!sameWorkspace(value, choice)) return false;
  const row = value as Record<string, unknown>;
  return (
    row.role === choice.role &&
    row.membership_status === "active" &&
    row.service_status === "active"
  );
}
