export type AlertScope = { userId: string; organizationId: string; locationId: string };
export type AlertFilter = "all" | "unread" | "critical";
export type AlertRow = {
  id: string;
  kind: string;
  severity: string;
  title: string;
  message: string | null;
  read_at: string | null;
  created_at: string;
};

export const ALERT_PAGE_SIZE = 50;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid alert evidence");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function timestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function matchesScope(row: Record<string, unknown>, scope: AlertScope): boolean {
  return (
    text(scope.userId) &&
    text(scope.organizationId) &&
    text(scope.locationId) &&
    row.user_id === scope.userId &&
    row.organization_id === scope.organizationId &&
    (row.location_id === null || row.location_id === scope.locationId)
  );
}

export function validAlertCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Validate a complete, scoped page before exposing any of its contents. */
export function verifyAlertPage(
  value: unknown,
  count: unknown,
  scope: AlertScope,
  filter: AlertFilter,
  page: number,
): AlertRow[] {
  if (
    !validAlertCount(count) ||
    !validAlertCount(page) ||
    !Number.isSafeInteger(page * ALERT_PAGE_SIZE) ||
    !["all", "unread", "critical"].includes(filter) ||
    !Array.isArray(value) ||
    value.length !== Math.max(0, Math.min(ALERT_PAGE_SIZE, count - page * ALERT_PAGE_SIZE))
  ) {
    throw new Error("Incomplete alert page");
  }
  const ids = new Set<string>();
  return value.map((item): AlertRow => {
    const row = record(item);
    const { id, kind, severity, title, message, read_at, created_at } = row;
    if (
      !matchesScope(row, scope) ||
      !text(id) ||
      ids.has(id) ||
      !text(kind) ||
      !text(severity) ||
      !text(title) ||
      (message !== null && typeof message !== "string") ||
      (read_at !== null && !timestamp(read_at)) ||
      !timestamp(created_at) ||
      (filter === "unread" && read_at !== null) ||
      (filter === "critical" && severity !== "critical")
    ) {
      throw new Error("Alert identity, scope or state not confirmed");
    }
    ids.add(id);
    return { id, kind, severity, title, message, read_at, created_at };
  });
}

/** Only exact, returned, scoped acknowledgements can confirm the requested read operation. */
export function verifyAlertAcknowledgements(
  value: unknown,
  requested: readonly string[],
  scope: AlertScope,
): boolean {
  if (
    !Array.isArray(value) ||
    !requested.length ||
    requested.length > ALERT_PAGE_SIZE ||
    requested.some((id) => !text(id)) ||
    new Set(requested).size !== requested.length ||
    value.length !== requested.length
  ) {
    return false;
  }
  const expected = new Set(requested);
  try {
    for (const item of value) {
      const row = record(item);
      if (
        !matchesScope(row, scope) ||
        !text(row.id) ||
        !expected.delete(row.id) ||
        !timestamp(row.read_at)
      ) {
        return false;
      }
    }
    return expected.size === 0;
  } catch {
    return false;
  }
}
