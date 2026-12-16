import type { StockRow, StockScope } from "./stock-evidence";

export const MOVEMENT_PAGE_SIZE = 25;
export const MOVEMENT_TYPES = ["receipt", "adjustment", "usage", "waste", "transfer"] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];
export type MovementFilter = "all" | MovementType;
export type MovementScope = StockScope & { itemId?: string };
export type MovementWindow = { start: string; end: string };

export type StockMovement = {
  id: string;
  organization_id: string;
  location_id: string;
  stock_item_id: string;
  movement_type: MovementType;
  quantity: number;
  balance_before: number | null;
  balance_after: number | null;
  unit_snapshot: string | null;
  recorded_at: string;
  recorded_by: string;
  reference_table: string | null;
  reference_id: string | null;
};

export type ReceiptSource = {
  product: string;
  supplier: string;
  delivery_reference: string;
  batch_lot: string;
  quantity: number;
  unit: string;
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid inventory evidence");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function cents(value: number): number {
  const rounded = Math.round(value * 100);
  if (!Number.isSafeInteger(rounded) || Math.abs(value * 100 - rounded) > 0.00001) {
    throw new Error("Invalid stock balance precision");
  }
  return rounded;
}

function timestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

export function verifyMovement(value: unknown, scope: MovementScope): StockMovement {
  const row = record(value);
  if (
    !text(scope.organizationId) ||
    !text(scope.locationId) ||
    row.organization_id !== scope.organizationId ||
    row.location_id !== scope.locationId ||
    !text(row.id) ||
    !text(row.stock_item_id) ||
    (scope.itemId && row.stock_item_id !== scope.itemId) ||
    !MOVEMENT_TYPES.includes(row.movement_type as MovementType) ||
    !finite(row.quantity) ||
    row.quantity === 0 ||
    !text(row.recorded_by) ||
    !timestamp(row.recorded_at) ||
    (row.reference_table !== null && !text(row.reference_table)) ||
    (row.reference_id !== null && !text(row.reference_id))
  ) {
    throw new Error("Movement identity, scope or quantity not confirmed");
  }

  const legacy =
    row.balance_before === null && row.balance_after === null && row.unit_snapshot === null;
  if (!legacy) {
    if (
      !finite(row.balance_before) ||
      !finite(row.balance_after) ||
      row.balance_after < 0 ||
      row.balance_after > 99999999.99 ||
      !text(row.unit_snapshot) ||
      cents(row.balance_after) - cents(row.balance_before) !== cents(row.quantity)
    ) {
      throw new Error("Movement balance evidence does not reconcile");
    }
    if (
      row.movement_type === "receipt" &&
      (row.quantity <= 0 || row.reference_table !== "goods_in_logs" || !text(row.reference_id))
    ) {
      throw new Error("Receipt source not confirmed");
    }
    if (
      row.movement_type === "adjustment" &&
      (row.reference_table !== "stock_items" || row.reference_id !== row.stock_item_id)
    ) {
      throw new Error("Adjustment source not confirmed");
    }
  }
  return row as StockMovement;
}

export function verifyMovementPage(
  value: unknown,
  count: unknown,
  scope: MovementScope,
  window: MovementWindow,
  filter: MovementFilter,
  page: number,
): StockMovement[] {
  const start = Date.parse(window.start);
  const end = Date.parse(window.end);
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start >= end ||
    typeof count !== "number" ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    !Number.isSafeInteger(page) ||
    page < 0 ||
    !Number.isSafeInteger(page * MOVEMENT_PAGE_SIZE) ||
    (filter !== "all" && !MOVEMENT_TYPES.includes(filter)) ||
    !Array.isArray(value) ||
    value.length !== Math.max(0, Math.min(MOVEMENT_PAGE_SIZE, count - page * MOVEMENT_PAGE_SIZE))
  ) {
    throw new Error("Incomplete movement page");
  }
  const ids = new Set<string>();
  return value.map((value) => {
    const row = verifyMovement(value, scope);
    const time = Date.parse(row.recorded_at);
    if (
      ids.has(row.id) ||
      time < start ||
      time >= end ||
      (filter !== "all" && row.movement_type !== filter)
    ) {
      throw new Error("Movement period or identity not confirmed");
    }
    ids.add(row.id);
    return row;
  });
}

/** A source is linked only when the actual receipt agrees with the movement. */
export function receiptSources(
  value: unknown,
  movements: StockMovement[],
  scope: StockScope,
): Map<string, ReceiptSource> {
  const expected = new Map<string, StockMovement>();
  for (const row of movements) {
    if (
      row.movement_type !== "receipt" ||
      row.reference_table !== "goods_in_logs" ||
      !row.reference_id ||
      row.balance_after === null
    ) {
      continue;
    }
    if (expected.has(row.reference_id)) throw new Error("Ambiguous receipt movement");
    expected.set(row.reference_id, row);
  }
  if (!Array.isArray(value) || value.length > expected.size) {
    throw new Error("Unexpected receipt sources");
  }
  const found = new Set<string>();
  const sources = new Map<string, ReceiptSource>();
  for (const entry of value) {
    const row = record(entry);
    if (
      row.organization_id !== scope.organizationId ||
      row.location_id !== scope.locationId ||
      !text(row.id) ||
      !expected.has(row.id) ||
      found.has(row.id)
    ) {
      throw new Error("Receipt source scope not confirmed");
    }
    found.add(row.id);
    const movement = expected.get(row.id);
    if (
      !movement ||
      row.status !== "accepted" ||
      row.quantity !== movement.quantity ||
      !text(row.unit) ||
      row.unit.trim().toLowerCase() !== movement.unit_snapshot?.trim().toLowerCase() ||
      !text(row.product) ||
      !text(row.supplier) ||
      !text(row.delivery_reference) ||
      !text(row.batch_lot)
    ) {
      continue;
    }
    sources.set(movement.id, {
      product: row.product,
      supplier: row.supplier,
      delivery_reference: row.delivery_reference,
      batch_lot: row.batch_lot,
      quantity: movement.quantity,
      unit: row.unit,
    });
  }
  return sources;
}

export function compareRecordedBalance(
  stock: StockRow,
  latest: StockMovement | null,
): "match" | "difference" | "legacy" | "missing" | "unit-changed" {
  if (!latest) return "missing";
  if (
    stock.id !== latest.stock_item_id ||
    stock.organization_id !== latest.organization_id ||
    stock.location_id !== latest.location_id
  ) {
    throw new Error("Stock comparison scope not confirmed");
  }
  if (latest.balance_after === null || latest.unit_snapshot === null) return "legacy";
  if (stock.unit !== latest.unit_snapshot) return "unit-changed";
  return cents(stock.qty) === cents(latest.balance_after) ? "match" : "difference";
}

export type MovementContinuity = {
  newerId: string;
  olderId: string;
  result: "match" | "difference" | "legacy" | "unit-changed" | "time-ambiguous";
};

/** Compare adjacent, visible, unfiltered movements for just one selected stock item. */
export function reviewVisibleMovementContinuity(
  input: StockMovement[],
  scope: MovementScope,
): MovementContinuity[] {
  if (!scope.itemId || !Array.isArray(input) || input.length > MOVEMENT_PAGE_SIZE) {
    throw new Error("Select one item and one verified movement page");
  }
  const ids = new Set<string>();
  const times = new Map<number, number>();
  const rows = input.map((entry) => {
    const row = verifyMovement(entry, scope);
    if (ids.has(row.id)) throw new Error("Repeated movement");
    ids.add(row.id);
    const time = Date.parse(row.recorded_at);
    times.set(time, (times.get(time) ?? 0) + 1);
    return row;
  });
  return rows.slice(0, -1).map((newer, index) => {
    const older = rows[index + 1];
    const newerTime = Date.parse(newer.recorded_at);
    const olderTime = Date.parse(older.recorded_at);
    if (newerTime < olderTime) throw new Error("Unexpected movement order");
    let result: MovementContinuity["result"];
    if ((times.get(newerTime) ?? 0) > 1 || (times.get(olderTime) ?? 0) > 1) {
      result = "time-ambiguous";
    } else if (
      newer.balance_before === null ||
      older.balance_after === null ||
      newer.unit_snapshot === null ||
      older.unit_snapshot === null
    ) {
      result = "legacy";
    } else if (newer.unit_snapshot !== older.unit_snapshot) {
      result = "unit-changed";
    } else {
      result = cents(newer.balance_before) === cents(older.balance_after) ? "match" : "difference";
    }
    return { newerId: newer.id, olderId: older.id, result };
  });
}
