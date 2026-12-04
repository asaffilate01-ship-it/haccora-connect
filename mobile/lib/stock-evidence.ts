export type StockScope = { organizationId: string; locationId: string };

export type StockRow = {
  id: string;
  organization_id: string;
  location_id: string;
  created_by: string | null;
  name: string;
  category: string | null;
  supplier: string | null;
  qty: number;
  par: number;
  unit: string;
  updated_at: string;
};

export type StockBand = "empty" | "below" | "ok";
export const STOCK_FETCH_SIZE = 250;
export const STOCK_MAX_ROWS = 5000;
export const STOCK_PAGE_SIZE = 50;

export function parseStockQuantity(value: string): number | null {
  const text = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const quantity = Number(text);
  return Number.isFinite(quantity) && quantity <= 1e9 ? quantity : null;
}

export function stockBand(row: Pick<StockRow, "qty" | "par">): StockBand {
  if (row.qty <= 0) return "empty";
  return row.par > 0 && row.qty < row.par ? "below" : "ok";
}

export function stockShortfall(row: Pick<StockRow, "qty" | "par">): number | null {
  return row.par > 0 ? Math.round(Math.max(0, row.par - row.qty) * 100) / 100 : null;
}

export function validStockCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function verifyStockRow(value: unknown, scope: StockScope): StockRow {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid stock evidence");
  }
  const row = value as Record<string, unknown>;
  if (
    !text(scope.organizationId) ||
    !text(scope.locationId) ||
    row.organization_id !== scope.organizationId ||
    row.location_id !== scope.locationId ||
    !text(row.id) ||
    !text(row.name) ||
    !text(row.unit) ||
    (row.created_by !== null && !text(row.created_by)) ||
    [row.category, row.supplier].some((value) => value !== null && typeof value !== "string") ||
    typeof row.qty !== "number" ||
    !Number.isFinite(row.qty) ||
    typeof row.par !== "number" ||
    !Number.isFinite(row.par) ||
    row.par < 0 ||
    !text(row.updated_at) ||
    !Number.isFinite(Date.parse(row.updated_at))
  ) {
    throw new Error("Stock identity, quantity or kitchen not confirmed");
  }
  return row as StockRow;
}

export function verifyStockPage(
  value: unknown,
  count: unknown,
  expected: number,
  offset: number,
  scope: StockScope,
  seen: Set<string>,
): StockRow[] {
  if (
    !validStockCount(count) ||
    !validStockCount(expected) ||
    !validStockCount(offset) ||
    count !== expected ||
    expected > STOCK_MAX_ROWS ||
    !Array.isArray(value) ||
    value.length !== Math.max(0, Math.min(STOCK_FETCH_SIZE, expected - offset))
  ) {
    throw new Error("Incomplete or changing stock evidence");
  }
  const page = value.map((item) => verifyStockRow(item, scope));
  for (const row of page) {
    if (seen.has(row.id)) throw new Error("Duplicate stock identity");
    seen.add(row.id);
  }
  return page;
}

export function confirmsStockWrite(
  value: unknown,
  expected: Partial<StockRow> & { id: string; qty: number },
  scope: StockScope,
): boolean {
  try {
    const row = verifyStockRow(value, scope);
    return Object.entries(expected).every(([key, value]) => row[key as keyof StockRow] === value);
  } catch {
    return false;
  }
}
