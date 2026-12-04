export type RotationScope = { organizationId: string; locationId: string };
export type RotationMode = "fefo" | "fifo";
export type RotationBand = "held" | "expired" | "date-review" | "undated" | "soon" | "dated";

export type RotationLot = {
  id: string;
  organization_id: string;
  location_id: string;
  ingredient_id: string;
  supplier_name: string;
  product_name: string;
  batch_code: string;
  delivery_reference: string;
  received_at: string;
  use_by: string | null;
  status: "available" | "quarantined";
};

export type RotationReview = {
  lot: RotationLot;
  band: RotationBand;
  days: number | null;
};

export const ROTATION_PAGE_SIZE = 25;
const order: Record<RotationBand, number> = {
  held: 0,
  expired: 1,
  "date-review": 2,
  undated: 3,
  soon: 4,
  dated: 5,
};

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function calendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function instant(value: string): number {
  if (!/T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value)) return NaN;
  return Date.parse(value);
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Sort recorded lot evidence, never infer that any quantity remains or is safe to use. */
export function reviewRotation(
  value: unknown,
  scope: RotationScope,
  today: string,
  now: number,
  mode: RotationMode,
): RotationReview[] {
  if (
    !text(scope.organizationId) ||
    !text(scope.locationId) ||
    !calendarDate(today) ||
    !Number.isFinite(now) ||
    !["fefo", "fifo"].includes(mode) ||
    !Array.isArray(value)
  ) {
    throw new Error("Invalid rotation review");
  }
  const ids = new Set<string>();
  const rows: RotationReview[] = value.map((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new Error("Invalid lot evidence");
    }
    const row = item as Record<string, unknown>;
    if (
      row.organization_id !== scope.organizationId ||
      row.location_id !== scope.locationId ||
      !text(row.id) ||
      ids.has(row.id) ||
      !text(row.ingredient_id) ||
      !text(row.supplier_name) ||
      !text(row.product_name) ||
      !text(row.batch_code) ||
      !text(row.delivery_reference) ||
      !text(row.received_at) ||
      (row.use_by !== null && typeof row.use_by !== "string") ||
      (row.status !== "available" && row.status !== "quarantined")
    ) {
      throw new Error("Lot scope or identity not confirmed");
    }
    ids.add(row.id);
    const lot = row as RotationLot;
    const received = instant(lot.received_at);
    const dateOk = calendarDate(lot.use_by);
    const days = dateOk
      ? (Date.parse(lot.use_by + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000
      : null;
    const band: RotationBand =
      lot.status === "quarantined"
        ? "held"
        : days !== null && days < 0
          ? "expired"
          : !Number.isFinite(received) || received > now || (lot.use_by !== null && !dateOk)
            ? "date-review"
            : days === null
              ? "undated"
              : days <= 3
                ? "soon"
                : "dated";
    return { lot, band, days };
  });
  return rows.sort((a, b) => {
    // Attention records always precede rotation candidates. Sort candidates
    // within each ingredient; a different ingredient is not a substitute.
    const candidate = (row: RotationReview) => row.band === "soon" || row.band === "dated";
    const groupA = candidate(a) ? 4 : order[a.band];
    const groupB = candidate(b) ? 4 : order[b.band];
    if (groupA !== groupB) return groupA - groupB;
    const ingredient = compareText(a.lot.ingredient_id, b.lot.ingredient_id);
    if (ingredient !== 0) return ingredient;
    if (candidate(a) && candidate(b) && mode === "fefo") {
      const date = compareText(a.lot.use_by ?? "", b.lot.use_by ?? "");
      if (date !== 0) return date;
    }
    const receivedA = instant(a.lot.received_at);
    const receivedB = instant(b.lot.received_at);
    const timestampA = Number.isFinite(receivedA) ? receivedA : Number.POSITIVE_INFINITY;
    const timestampB = Number.isFinite(receivedB) ? receivedB : Number.POSITIVE_INFINITY;
    if (timestampA !== timestampB) return timestampA < timestampB ? -1 : 1;
    return compareText(a.lot.id, b.lot.id);
  });
}
