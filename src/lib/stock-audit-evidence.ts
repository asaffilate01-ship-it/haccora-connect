import type { StockScope } from "./stock-evidence";

export const STOCK_HISTORY_PAGE_SIZE = 25;

export type StockSnapshot = { qty: number; par: number; unit: string } | "outside" | null;

export type StockAuditEvent = {
  id: string;
  actorId: string | null;
  action: "INSERT" | "UPDATE" | "DELETE";
  occurredAt: string;
  before: StockSnapshot;
  after: StockSnapshot;
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid stock history");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function snapshot(value: unknown, scope: StockScope, itemId: string): StockSnapshot {
  if (value === null) return null;
  const row = record(value);
  if (row.id !== itemId || row.organization_id !== scope.organizationId) {
    throw new Error("Invalid stock history identity");
  }
  // Do not expose quantities or units from a previous kitchen assignment.
  if (row.location_id !== scope.locationId) return "outside";
  if (
    typeof row.qty !== "number" ||
    !Number.isFinite(row.qty) ||
    typeof row.par !== "number" ||
    !Number.isFinite(row.par) ||
    !text(row.unit)
  ) {
    throw new Error("Invalid stock history quantity");
  }
  return { qty: row.qty, par: row.par, unit: row.unit };
}

export function verifyStockHistory(
  value: unknown,
  count: unknown,
  page: number,
  scope: StockScope,
  itemId: string,
): StockAuditEvent[] {
  if (
    !text(scope.organizationId) ||
    !text(scope.locationId) ||
    !text(itemId) ||
    typeof count !== "number" ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    !Number.isSafeInteger(page) ||
    page < 0 ||
    !Number.isSafeInteger(page * STOCK_HISTORY_PAGE_SIZE) ||
    !Array.isArray(value) ||
    value.length !==
      Math.max(0, Math.min(STOCK_HISTORY_PAGE_SIZE, count - page * STOCK_HISTORY_PAGE_SIZE))
  ) {
    throw new Error("Incomplete stock history");
  }

  const ids = new Set<string>();
  return value.map((item) => {
    const row = record(item);
    if (
      row.organization_id !== scope.organizationId ||
      row.location_id !== scope.locationId ||
      row.entity !== "stock_items" ||
      row.entity_id !== itemId ||
      !text(row.id) ||
      ids.has(row.id) ||
      (row.actor_id !== null && !text(row.actor_id)) ||
      (row.action !== "INSERT" && row.action !== "UPDATE" && row.action !== "DELETE") ||
      !text(row.occurred_at) ||
      !Number.isFinite(Date.parse(row.occurred_at))
    ) {
      throw new Error("Stock history scope or identity not confirmed");
    }
    ids.add(row.id);
    const before = snapshot(row.before_data, scope, itemId);
    const after = snapshot(row.after_data, scope, itemId);
    if (
      (row.action === "INSERT" && (before !== null || after === null)) ||
      (row.action === "UPDATE" && (before === null || after === null)) ||
      (row.action === "DELETE" && (before === null || after !== null))
    ) {
      throw new Error("Stock history action does not match its snapshots");
    }
    return {
      id: row.id,
      actorId: row.actor_id,
      action: row.action,
      occurredAt: row.occurred_at,
      before,
      after,
    };
  });
}

export function stockAuditLabel(event: StockAuditEvent): string {
  if (event.before === "outside" || event.after === "outside") return "Kitchen assignment changed";
  if (event.action === "INSERT") return "Item created";
  if (event.action === "DELETE") return "Item deleted";
  if (event.before && event.after && event.before.unit !== event.after.unit) return "Unit changed";
  if (event.before && event.after && event.before.qty !== event.after.qty) return "Balance changed";
  if (event.before && event.after && event.before.par !== event.after.par) return "Par changed";
  return "Item updated";
}
