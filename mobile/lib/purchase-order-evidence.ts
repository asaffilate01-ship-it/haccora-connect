export type PurchaseScope = { organizationId: string; locationId: string };
export const PO_PAGE_SIZE = 30;
export const PO_REVIEW_LIMIT = 100;
export const PO_STATUSES = ["draft", "sent", "partial", "received", "rejected"] as const;
export type POStatus = (typeof PO_STATUSES)[number];
export type PurchaseOrder = {
  id: string;
  organization_id: string | null;
  location_id: string | null;
  created_by: string | null;
  po_number: string;
  supplier: string;
  status: POStatus;
  total_eur: number;
  line_count: number;
  expected_date: string | null;
  created_at: string;
  updated_at: string;
};
export type PurchaseLine = {
  id: string;
  organization_id: string;
  purchase_order_id: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price_eur: number;
};
export type PurchaseReceipt = {
  id: string;
  organization_id: string;
  location_id: string;
  supplier: string;
  product: string;
  delivery_reference: string;
  batch_lot: string | null;
  quantity: number | null;
  unit: string | null;
  status: "accepted" | "partial" | "rejected";
  received_at: string;
};
export type ReceiptLink = {
  id: string;
  organization_id: string;
  location_id: string;
  purchase_order_id: string;
  receipt_id: string;
  linked_by: string;
  linked_at: string;
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid purchasing evidence");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function number(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function timestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

export function validPurchaseDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function parsePurchaseTotal(value: string): number | null {
  const raw = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
  const amount = Number(raw);
  return Number.isFinite(amount) && amount <= 99999999.99 ? amount : null;
}

export function verifyPurchaseOrder(value: unknown, scope: PurchaseScope): PurchaseOrder {
  const row = record(value);
  if (
    !scope.organizationId ||
    !scope.locationId ||
    row.organization_id !== scope.organizationId ||
    row.location_id !== scope.locationId ||
    !text(row.id) ||
    !text(row.po_number) ||
    !text(row.supplier) ||
    !PO_STATUSES.includes(row.status as POStatus) ||
    !number(row.total_eur) ||
    row.total_eur < 0 ||
    typeof row.line_count !== "number" ||
    !Number.isSafeInteger(row.line_count) ||
    row.line_count < 0 ||
    (row.expected_date !== null && !validPurchaseDate(row.expected_date)) ||
    (row.created_by !== null && !text(row.created_by)) ||
    !timestamp(row.created_at) ||
    !timestamp(row.updated_at)
  ) {
    throw new Error("Purchase order scope or fields not confirmed");
  }
  return row as PurchaseOrder;
}

export function verifyPurchasePage(
  value: unknown,
  count: unknown,
  scope: PurchaseScope,
  page: number,
  status: "all" | POStatus,
): PurchaseOrder[] {
  if (
    typeof count !== "number" ||
    !Number.isSafeInteger(count) ||
    count < 0 ||
    !Number.isSafeInteger(page) ||
    page < 0 ||
    !Number.isSafeInteger(page * PO_PAGE_SIZE) ||
    !Array.isArray(value) ||
    value.length !== Math.max(0, Math.min(PO_PAGE_SIZE, count - page * PO_PAGE_SIZE))
  ) {
    throw new Error("Incomplete purchase order page");
  }
  const ids = new Set<string>();
  return value.map((value) => {
    const row = verifyPurchaseOrder(value, scope);
    if (ids.has(row.id) || (status !== "all" && row.status !== status)) {
      throw new Error("Purchase order identity or filter mismatch");
    }
    ids.add(row.id);
    return row;
  });
}

export function verifyPurchaseLines(value: unknown, count: unknown, order: PurchaseOrder) {
  if (!Array.isArray(value) || count !== value.length || value.length > PO_REVIEW_LIMIT) {
    throw new Error("Order lines unavailable or incomplete");
  }
  const ids = new Set<string>();
  return value.map((value) => {
    const row = record(value);
    if (
      row.organization_id !== order.organization_id ||
      row.purchase_order_id !== order.id ||
      !text(row.id) ||
      ids.has(row.id) ||
      !text(row.description) ||
      !text(row.unit) ||
      !number(row.quantity) ||
      row.quantity <= 0 ||
      !number(row.unit_price_eur) ||
      row.unit_price_eur < 0
    ) {
      throw new Error("Order line identity or quantity not confirmed");
    }
    ids.add(row.id);
    return row as PurchaseLine;
  });
}

export function verifyReceiptLink(value: unknown, order: PurchaseOrder, receiptId?: string) {
  const row = record(value);
  if (
    row.organization_id !== order.organization_id ||
    row.location_id !== order.location_id ||
    row.purchase_order_id !== order.id ||
    !text(row.id) ||
    !text(row.receipt_id) ||
    (receiptId && row.receipt_id !== receiptId) ||
    !text(row.linked_by) ||
    !timestamp(row.linked_at)
  ) {
    throw new Error("Receipt association not confirmed");
  }
  return row as ReceiptLink;
}

export function verifyPurchaseReceipt(value: unknown, order: PurchaseOrder) {
  const row = record(value);
  if (
    row.organization_id !== order.organization_id ||
    row.location_id !== order.location_id ||
    !text(row.id) ||
    !text(row.supplier) ||
    row.supplier.trim().toLowerCase() !== order.supplier.trim().toLowerCase() ||
    !text(row.product) ||
    !text(row.delivery_reference) ||
    !["accepted", "partial", "rejected"].includes(String(row.status)) ||
    !timestamp(row.received_at) ||
    Date.parse(row.received_at) < Date.parse(order.created_at) ||
    (row.quantity !== null && (!number(row.quantity) || row.quantity <= 0)) ||
    (row.unit !== null && !text(row.unit)) ||
    (row.batch_lot !== null && typeof row.batch_lot !== "string")
  ) {
    throw new Error("Receipt evidence does not match the reviewed order");
  }
  return row as PurchaseReceipt;
}

export function confirmsPurchaseWrite(value: unknown, expected: Record<string, unknown>) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    text(expected.id) &&
    text(expected.organization_id) &&
    text(expected.location_id) &&
    Object.entries(expected).every(([key, field]) => row[key] === field)
  );
}

