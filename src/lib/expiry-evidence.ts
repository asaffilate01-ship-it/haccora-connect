export type ExpiryFilter = "all" | "expired" | "soon" | "ok";
export type ExpiryScope = { organizationId: string; locationId: string };
export type ExpiryRow = {
  id: string;
  user_id: string;
  organization_id: string;
  location_id: string;
  name: string;
  location: string | null;
  batch: string | null;
  qty: number | null;
  unit: string | null;
  expires_on: string;
  status: string;
};

export const EXPIRY_PAGE_SIZE = 50;

export function validExpiryDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function expiryDays(date: string, today: string): number {
  if (!validExpiryDate(date) || !validExpiryDate(today)) throw new Error("Invalid use-by date");
  return (Date.parse(date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000;
}

export function expiryBand(date: string, today: string): Exclude<ExpiryFilter, "all"> {
  const days = expiryDays(date, today);
  return days < 0 ? "expired" : days <= 3 ? "soon" : "ok";
}

export function expiryQuantity(value: string): number | null | undefined {
  const text = value.trim();
  if (!text) return null;
  if (!/^\d+(?:\.\d+)?$/.test(text)) return undefined;
  const quantity = Number(text);
  return Number.isFinite(quantity) && quantity > 0 && quantity <= 1e9 ? quantity : undefined;
}

export function validExpiryCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid expiry evidence");
  }
  return value as Record<string, unknown>;
}

export function verifyExpiryPage(
  value: unknown,
  count: unknown,
  scope: ExpiryScope,
  filter: ExpiryFilter,
  today: string,
  page: number,
): ExpiryRow[] {
  if (
    !scope.organizationId ||
    !scope.locationId ||
    !validExpiryDate(today) ||
    !validExpiryCount(count) ||
    !validExpiryCount(page) ||
    !Number.isSafeInteger(page * EXPIRY_PAGE_SIZE) ||
    !["all", "expired", "soon", "ok"].includes(filter) ||
    !Array.isArray(value) ||
    value.length !== Math.max(0, Math.min(EXPIRY_PAGE_SIZE, count - page * EXPIRY_PAGE_SIZE))
  ) {
    throw new Error("Incomplete expiry evidence");
  }
  const ids = new Set<string>();
  return value.map((item) => {
    const row = record(item);
    if (
      row.organization_id !== scope.organizationId ||
      row.location_id !== scope.locationId ||
      typeof row.id !== "string" ||
      !row.id.trim() ||
      ids.has(row.id) ||
      typeof row.user_id !== "string" ||
      !row.user_id.trim() ||
      typeof row.name !== "string" ||
      !row.name.trim() ||
      row.status !== "active" ||
      !validExpiryDate(row.expires_on) ||
      (filter !== "all" && expiryBand(row.expires_on, today) !== filter) ||
      (row.qty !== null && (typeof row.qty !== "number" || !Number.isFinite(row.qty))) ||
      [row.batch, row.location, row.unit].some((v) => v !== null && typeof v !== "string")
    ) {
      throw new Error("Expiry record scope or state not confirmed");
    }
    ids.add(row.id);
    return row as ExpiryRow;
  });
}

export function confirmsExpiryWrite(
  value: unknown,
  id: string,
  scope: ExpiryScope,
  status: "active" | "removed",
): boolean {
  try {
    const row = record(value);
    return (
      !!id &&
      !!scope.organizationId &&
      !!scope.locationId &&
      row.id === id &&
      row.organization_id === scope.organizationId &&
      row.location_id === scope.locationId &&
      row.status === status
    );
  } catch {
    return false;
  }
}
