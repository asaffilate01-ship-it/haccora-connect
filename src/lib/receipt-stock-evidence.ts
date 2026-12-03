export type ReceiptForStock = {
  id: string;
  organization_id: string | null;
  location_id: string | null;
  stock_posting_eligible?: boolean;
  status: string;
  product: string;
  supplier: string;
  delivery_reference: string | null;
  batch_lot: string | null;
  quantity: number | null;
  unit: string | null;
  use_by: string | null;
  received_at: string;
  packaging_ok: boolean | null;
  condition_ok: boolean | null;
  allergen_label_ok: boolean | null;
  temp_ok: boolean | null;
  delivery_temp_c: number | null;
};

export type StockCandidate = {
  id: string;
  organization_id: string | null;
  location_id: string | null;
  name: string;
  supplier: string | null;
  unit: string;
  qty: number;
  updated_at: string;
};

export type ReceiptMovement = {
  id: string;
  stock_item_id: string;
  quantity: number;
  balance_before: number;
  balance_after: number;
  unit_snapshot: string;
  recorded_at: string;
  recorded_by: string;
};

const MAX = 99999999.99;
const normal = (value: string | null) => (value ?? "").trim().toLowerCase();
const text = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const amount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX;

export function receiptPostingIssue(receipt: ReceiptForStock, today: string): string | null {
  if (receipt.stock_posting_eligible !== true) {
    return "Posting is unavailable for legacy receipts or until the database update is enabled.";
  }
  if (receipt.status !== "accepted") return "Only fully accepted deliveries can be posted.";
  if (
    receipt.packaging_ok !== true ||
    receipt.condition_ok !== true ||
    receipt.allergen_label_ok !== true ||
    receipt.temp_ok === false ||
    (receipt.delivery_temp_c !== null &&
      (receipt.temp_ok !== true ||
        !Number.isFinite(receipt.delivery_temp_c) ||
        receipt.delivery_temp_c < -100 ||
        receipt.delivery_temp_c > 8))
  ) {
    return "Acceptance evidence needs review.";
  }
  if (receipt.use_by && receipt.use_by < today) return "The use-by date has passed.";
  if (
    !amount(receipt.quantity) ||
    receipt.quantity < 0.01 ||
    Math.abs(receipt.quantity * 100 - Math.round(receipt.quantity * 100)) > 0.00001 ||
    !text(receipt.unit) ||
    !text(receipt.product) ||
    !text(receipt.supplier) ||
    !text(receipt.delivery_reference) ||
    !text(receipt.batch_lot)
  ) {
    return "A positive quantity, matching unit, supplier, delivery reference and batch are required.";
  }
  return null;
}

export function matchingStockCandidates(
  rows: StockCandidate[],
  count: number | null,
  receipt: ReceiptForStock,
): StockCandidate[] {
  if (
    count === null ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    count !== rows.length ||
    count > 50 ||
    !text(receipt.organization_id) ||
    !text(receipt.location_id)
  ) {
    throw new Error("Incomplete stock candidates");
  }
  const ids = new Set<string>();
  return rows.filter((row) => {
    if (
      row.organization_id !== receipt.organization_id ||
      row.location_id !== receipt.location_id ||
      !text(row.id) ||
      ids.has(row.id) ||
      !text(row.name) ||
      !text(row.unit) ||
      !Number.isFinite(row.qty) ||
      !Number.isFinite(Date.parse(row.updated_at))
    ) {
      throw new Error("Invalid stock candidate");
    }
    ids.add(row.id);
    return (
      amount(row.qty) &&
      normal(row.name) === normal(receipt.product) &&
      normal(row.unit) === normal(receipt.unit) &&
      (!normal(row.supplier) || normal(row.supplier) === normal(receipt.supplier)) &&
      amount(receipt.quantity) &&
      row.qty + receipt.quantity <= MAX
    );
  });
}

export function verifyReceiptMovement(
  value: unknown,
  receipt: ReceiptForStock,
  selectedItemId?: string,
): ReceiptMovement {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Receipt movement not confirmed");
  }
  const row = value as Record<string, unknown>;
  if (
    row.organization_id !== receipt.organization_id ||
    row.location_id !== receipt.location_id ||
    row.reference_table !== "goods_in_logs" ||
    row.reference_id !== receipt.id ||
    row.movement_type !== "receipt" ||
    !text(row.id) ||
    !text(row.stock_item_id) ||
    (selectedItemId && row.stock_item_id !== selectedItemId) ||
    !amount(row.quantity) ||
    row.quantity <= 0 ||
    row.quantity !== receipt.quantity ||
    !amount(row.balance_before) ||
    !amount(row.balance_after) ||
    Math.round((row.balance_after - row.balance_before) * 100) !==
      Math.round(row.quantity * 100) ||
    !text(row.unit_snapshot) ||
    normal(row.unit_snapshot) !== normal(receipt.unit) ||
    !text(row.recorded_by) ||
    !text(row.recorded_at) ||
    !Number.isFinite(Date.parse(row.recorded_at))
  ) {
    throw new Error("Receipt movement not confirmed");
  }
  return {
    id: row.id,
    stock_item_id: row.stock_item_id,
    quantity: row.quantity,
    balance_before: row.balance_before,
    balance_after: row.balance_after,
    unit_snapshot: row.unit_snapshot,
    recorded_at: row.recorded_at,
    recorded_by: row.recorded_by,
  };
}
