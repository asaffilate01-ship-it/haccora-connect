export type DeliveryStatus = "accepted" | "rejected" | "partial";

export type DeliveryInput = {
  supplier: string;
  product: string;
  quantity: string;
  unit: string;
  delivery_temp_c: string;
  use_by: string;
  best_before?: string;
  delivery_reference: string;
  packaging_ok: boolean;
  condition_ok: boolean;
  allergen_label_ok: boolean;
  corrective_action: string;
};

export function validDeliveryDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function decimal(value: string): number | null | undefined {
  const text = value.trim().replace(",", ".");
  if (!text) return null;
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(text)) return undefined;
  const n = Number(text);
  return Number.isFinite(n) ? n : undefined;
}

/** This is a recording guard, not a universal product acceptance limit. */
export function validateDelivery(input: DeliveryInput, status: DeliveryStatus, today: string) {
  const quantity = decimal(input.quantity);
  const temperature = decimal(input.delivery_temp_c);
  const action = input.corrective_action.trim();
  if (!input.supplier.trim() || !input.product.trim()) {
    return { ok: false, error: "Supplier and product are required." } as const;
  }
  if (input.delivery_reference.trim().length > 160) {
    return { ok: false, error: "Delivery reference must be at most 160 characters." } as const;
  }
  if (
    quantity === undefined ||
    (quantity !== null && (quantity <= 0 || quantity > 1e9 || !input.unit.trim())) ||
    temperature === undefined ||
    (temperature !== null && (temperature < -100 || temperature > 300))
  ) {
    return {
      ok: false,
      error: "Check the actual temperature, positive quantity and unit.",
    } as const;
  }
  if (
    !validDeliveryDate(today) ||
    (input.use_by && !validDeliveryDate(input.use_by)) ||
    (input.best_before && !validDeliveryDate(input.best_before))
  ) {
    return { ok: false, error: "Enter valid calendar dates (YYYY-MM-DD)." } as const;
  }
  const tempOk = temperature === null ? null : temperature <= 8;
  if (status === "accepted" && input.use_by && input.use_by < today) {
    return { ok: false, error: "Food past its use-by date cannot be accepted." } as const;
  }
  if (
    status === "accepted" &&
    (!input.packaging_ok || !input.condition_ok || !input.allergen_label_ok || tempOk === false)
  ) {
    return {
      ok: false,
      error: "A delivery with a failed or unconfirmed check cannot be accepted.",
    } as const;
  }
  if (status !== "accepted" && (action.length < 3 || action.length > 2000)) {
    return { ok: false, error: "Record a corrective action of 3–2,000 characters." } as const;
  }
  return {
    ok: true,
    quantity,
    temperature,
    tempOk,
    correctiveAction: status === "accepted" ? null : action,
  } as const;
}

export function confirmsDeliveryWrite(value: unknown, expected: Record<string, unknown>): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof expected.id === "string" &&
    !!expected.id &&
    typeof expected.organization_id === "string" &&
    !!expected.organization_id &&
    typeof expected.location_id === "string" &&
    !!expected.location_id &&
    Object.entries(expected).every(([key, field]) => row[key] === field)
  );
}
