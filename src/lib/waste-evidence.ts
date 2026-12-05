export type WasteScope = { organizationId: string; locationId: string };

export type WasteRow = {
  id: string;
  organization_id: string;
  location_id: string;
  user_id: string;
  item: string;
  qty: number;
  unit: string;
  reason: string;
  note: string | null;
  cost_gbp: number | null;
  cost_eur: number | null;
  source_currency: string | null;
  logged_at: string;
};

export const WASTE_REASONS = [
  "Past use-by",
  "Chain broken",
  "Wilted",
  "Over-prep",
  "Guest waste",
  "Burnt",
  "Preparation trim",
  "Damaged goods",
  "Other",
] as const;

export type WasteForm = {
  item: string;
  qty: string;
  unit: string;
  reason: string;
  note: string;
  cost: string;
};

export type WastePeriod = { start: string; end: string };

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function optionalText(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function nonnegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validCost(value: unknown): value is number {
  return (
    nonnegative(value) &&
    Number.isSafeInteger(Math.round(value * 100)) &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.0001
  );
}

function decimal(value: string): number | null {
  const text = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) && number <= 99999999.99 ? number : null;
}

export function parseWasteForm(form: WasteForm) {
  const item = form.item.trim();
  const unit = form.unit.trim();
  const reason = form.reason.trim();
  const note = form.note.trim();
  const qty = decimal(form.qty);
  const cost = form.cost.trim() ? decimal(form.cost) : null;
  if (
    !item ||
    item.length > 160 ||
    !unit ||
    unit.length > 20 ||
    !WASTE_REASONS.some((value) => value === reason) ||
    note.length > 1000 ||
    (reason === "Other" && !note) ||
    qty === null ||
    qty <= 0 ||
    (form.cost.trim() && cost === null)
  ) {
    return null;
  }
  return {
    item,
    qty,
    unit,
    reason,
    note: note || null,
    cost_gbp: cost,
    cost_eur: null,
    source_currency: "GBP" as const,
  };
}

export function verifyWasteRow(value: unknown, scope: WasteScope): WasteRow {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid waste record");
  }
  const row = value as Record<string, unknown>;
  if (
    !nonempty(scope.organizationId) ||
    !nonempty(scope.locationId) ||
    row.organization_id !== scope.organizationId ||
    row.location_id !== scope.locationId ||
    !nonempty(row.id) ||
    !nonempty(row.user_id) ||
    !nonempty(row.item) ||
    !nonempty(row.unit) ||
    !nonempty(row.reason) ||
    !nonnegative(row.qty) ||
    row.qty <= 0 ||
    !optionalText(row.note) ||
    !optionalText(row.source_currency) ||
    (row.cost_gbp !== null && !validCost(row.cost_gbp)) ||
    (row.cost_eur !== null && !nonnegative(row.cost_eur)) ||
    !nonempty(row.logged_at) ||
    !Number.isFinite(Date.parse(row.logged_at))
  ) {
    throw new Error("Waste identity, scope or quantity not confirmed");
  }
  return row as WasteRow;
}

export function verifyWastePeriod(
  value: unknown,
  scope: WasteScope,
  period: WastePeriod,
): WasteRow[] {
  const start = Date.parse(period.start);
  const end = Date.parse(period.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || !Array.isArray(value)) {
    throw new Error("Invalid waste review period");
  }
  const seen = new Set<string>();
  return value.map((item: unknown) => {
    const row = verifyWasteRow(item, scope);
    const time = Date.parse(row.logged_at);
    if (seen.has(row.id) || time < start || time >= end) {
      throw new Error("Duplicate or out-of-period waste record");
    }
    seen.add(row.id);
    return row;
  });
}

export function confirmsWasteWrite(
  value: unknown,
  expected: Partial<WasteRow> & { id: string; user_id: string; qty: number },
  scope: WasteScope,
): boolean {
  try {
    const row = verifyWasteRow(value, scope);
    return Object.entries(expected).every(([key, field]) => row[key as keyof WasteRow] === field);
  } catch {
    return false;
  }
}

export function recordedGbp(row: WasteRow): number | null {
  return row.source_currency === "GBP" && validCost(row.cost_gbp) ? row.cost_gbp : null;
}

export function summarizeWaste(rows: WasteRow[]) {
  let pennies = 0;
  let priced = 0;
  const units = new Map<string, number>();
  const reasons = new Map<string, { entries: number; pennies: number; priced: number }>();
  for (const row of rows) {
    const amount = recordedGbp(row);
    const reason = reasons.get(row.reason) ?? { entries: 0, pennies: 0, priced: 0 };
    reason.entries += 1;
    if (amount !== null) {
      const cents = Math.round(amount * 100);
      pennies += cents;
      priced += 1;
      reason.pennies += cents;
      reason.priced += 1;
    }
    reasons.set(row.reason, reason);
    // Never combine kilograms, litres, pieces or different unit labels.
    const unit = row.unit.trim();
    units.set(unit, (units.get(unit) ?? 0) + row.qty);
  }
  if (!Number.isSafeInteger(pennies) || [...units.values()].some((n) => !Number.isFinite(n))) {
    throw new Error("Waste summary outside supported range");
  }
  return {
    entries: rows.length,
    recordedGbp: pennies / 100,
    priced,
    unpriced: rows.length - priced,
    units: [...units].sort(([a], [b]) => a.localeCompare(b)),
    reasons: [...reasons]
      .map(([reason, data]) => ({
        reason,
        entries: data.entries,
        cost: data.pennies / 100,
        priced: data.priced,
      }))
      .sort((a, b) => b.cost - a.cost || b.entries - a.entries || a.reason.localeCompare(b.reason)),
  };
}
