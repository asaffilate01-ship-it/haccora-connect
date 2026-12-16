import type { AssetWorkspace } from "./asset-workspace";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isId(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}
function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    value >= "1900-01-01" &&
    value <= "2100-12-31"
  );
}
function text(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}
function validQuantity(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0.01 &&
    value <= 99999999.99 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.0001
  );
}
export const emptyStockBatch = { expected: "", quantity: "", batch: "", expiry: "" };
export type StockBatchForm = typeof emptyStockBatch;
export type StockBatchPayload = {
  p_expected_link: string;
  p_quantity: number;
  p_expiry: string;
  p_batch: string;
  p_request: string;
};
export type StockBatch = {
  id: string;
  stock_item_id: string;
  expiry_item_id: string;
  product_name: string;
  unit_snapshot: string;
  quantity: number;
  batch_code: string;
  expires_on: string;
  created_at: string;
  linked: boolean;
};
export type StockBatchReview = { assetId: string; canCreate: boolean; rows: StockBatch[] };
export function stockBatchPayload(
  form: StockBatchForm,
  workspace: AssetWorkspace,
  request: string,
): StockBatchPayload {
  const expected = workspace.links.find(
    (row) => row.id === form.expected && row.kind === "expected" && row.active,
  );
  const quantity = Number(form.quantity.trim());
  const batch = form.batch.trim();
  const expiry = form.expiry.trim();
  if (
    !workspace.canManage ||
    !expected ||
    !isId(expected.id) ||
    !text(expected.unit, 20) ||
    !isId(request) ||
    !/^\d+(?:\.\d{1,2})?$/.test(form.quantity.trim()) ||
    !validQuantity(quantity) ||
    !text(batch, 160) ||
    !validDate(expiry)
  ) {
    throw new Error(
      "Select an assigned product and enter the actual lot, quantity and recorded expiry date.",
    );
  }
  return {
    p_expected_link: expected.id,
    p_quantity: quantity,
    p_expiry: expiry,
    p_batch: batch,
    p_request: request,
  };
}
export function decodeStockBatches(value: unknown, assetId: string): StockBatchReview {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid batch review");
  const root = value as Record<string, unknown>;
  if (
    !isId(assetId) ||
    root.assetId !== assetId ||
    typeof root.canCreate !== "boolean" ||
    !Array.isArray(root.rows) ||
    root.rows.length > 500
  )
    throw new Error("Batch scope unavailable");
  const seen = new Set<string>();
  const expiryIds = new Set<string>();
  const rows = root.rows.map((entry: unknown) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry))
      throw new Error("Invalid batch evidence");
    const r = entry as Record<string, unknown>;
    if (
      !isId(r.id) ||
      seen.has(r.id) ||
      !isId(r.stock_item_id) ||
      !isId(r.expiry_item_id) ||
      expiryIds.has(r.expiry_item_id) ||
      !text(r.product_name, 160) ||
      !text(r.unit_snapshot, 20) ||
      !text(r.batch_code, 160) ||
      !validQuantity(r.quantity) ||
      !validDate(r.expires_on) ||
      typeof r.linked !== "boolean" ||
      typeof r.created_at !== "string" ||
      !Number.isFinite(Date.parse(r.created_at))
    ) {
      throw new Error("Invalid batch evidence");
    }
    seen.add(r.id);
    expiryIds.add(r.expiry_item_id);
    return r as StockBatch;
  });
  return { assetId, canCreate: root.canCreate, rows };
}
