import { verifyMovement, type StockMovement } from "./stock-movement-review";
import type { WasteRow } from "./waste-evidence";

export type WasteCandidate = {
  id: string;
  name: string;
  unit: string;
  qty: number;
  supplier: string | null;
  updated_at: string;
};
export type WasteReview =
  | { status: "review"; candidates: WasteCandidate[] }
  | { status: "posted"; movement: StockMovement }
  | { status: "reconcile" };

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid evidence");
  return value as Record<string, unknown>;
}
function sameText(a: unknown, b: string) {
  return typeof a === "string" && a.trim().toLowerCase() === b.trim().toLowerCase();
}
function timestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}
function balance(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 99999999.99 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.00001
  );
}

export function verifyWasteStockMovement(
  value: unknown,
  row: WasteRow,
  itemId?: string,
): StockMovement {
  const movement = verifyMovement(value, {
    organizationId: row.organization_id,
    locationId: row.location_id,
    itemId,
  });
  if (
    movement.reference_table !== "waste_entries" ||
    movement.reference_id !== row.id ||
    movement.movement_type !== "waste" ||
    !balance(row.qty) ||
    row.qty <= 0 ||
    movement.quantity !== -row.qty ||
    !balance(movement.balance_before) ||
    !balance(movement.balance_after) ||
    !sameText(movement.unit_snapshot, row.unit)
  ) {
    throw new Error("Waste movement not confirmed");
  }
  return movement;
}

export function verifyWasteStockReview(value: unknown, row: WasteRow): WasteReview {
  const result = record(value);
  const source = record(result.source);
  if (
    source.id !== row.id ||
    source.organization_id !== row.organization_id ||
    source.location_id !== row.location_id ||
    source.item !== row.item ||
    source.qty !== row.qty ||
    source.unit !== row.unit ||
    !timestamp(source.logged_at) ||
    Date.parse(source.logged_at) !== Date.parse(row.logged_at)
  )
    throw new Error("Waste evidence changed");
  if (result.status === "reconcile") return { status: "reconcile" };
  if (result.status === "posted")
    return { status: "posted", movement: verifyWasteStockMovement(result.movement, row) };
  if (
    result.status !== "review" ||
    !balance(row.qty) ||
    row.qty <= 0 ||
    !Array.isArray(result.candidates) ||
    result.count !== result.candidates.length ||
    result.candidates.length > 50
  )
    throw new Error("Invalid review");
  const ids = new Set<string>();
  const candidates = result.candidates.map((value): WasteCandidate => {
    const item = record(value);
    if (
      typeof item.id !== "string" ||
      !item.id ||
      ids.has(item.id) ||
      item.organization_id !== row.organization_id ||
      item.location_id !== row.location_id ||
      !sameText(item.name, row.item) ||
      !sameText(item.unit, row.unit) ||
      !balance(item.qty) ||
      !timestamp(item.updated_at) ||
      (item.supplier !== null && typeof item.supplier !== "string")
    )
      throw new Error("Invalid stock candidate");
    ids.add(item.id);
    return item as unknown as WasteCandidate;
  });
  return { status: "review", candidates };
}

export function wastePostingArgs(row: WasteRow, item: WasteCandidate) {
  return {
    p_waste_id: row.id,
    p_stock_item_id: item.id,
    p_expected_balance: item.qty,
    p_expected_updated_at: item.updated_at,
    p_confirm_not_deducted: true,
    p_expected_waste_qty: row.qty,
    p_expected_waste_name: row.item,
    p_expected_waste_unit: row.unit,
  };
}
