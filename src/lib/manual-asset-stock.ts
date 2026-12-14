import { assetQuantity } from "./asset-workspace";

export const emptyManualAssetStock = {
  name: "",
  unit: "",
  category: "",
  target: "",
  actual: "",
  expiry: "",
  batch: "",
  note: "",
};

export type ManualAssetStock = typeof emptyManualAssetStock;

export function manualStockPayload(form: ManualAssetStock, canRecord: boolean, request: string) {
  const name = form.name.trim();
  const unit = form.unit.trim();
  const category = form.category.trim();
  const target = assetQuantity(form.target);
  const hasActual = form.actual.trim() !== "";
  const actual = hasActual ? assetQuantity(form.actual) : null;
  const expiry = form.expiry.trim();
  const batch = form.batch.trim();
  const note = form.note.trim();
  if (
    name.length < 2 ||
    name.length > 160 ||
    !unit ||
    unit.length > 20 ||
    category.length > 120 ||
    target === null ||
    (hasActual && actual === null)
  ) {
    throw new Error("Enter a product name, unit and valid expected quantity.");
  }
  if (hasActual && !canRecord) throw new Error("Actual stock recording is not authorised.");
  if (expiry) {
    const parsed = new Date(expiry + "T00:00:00Z");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(expiry) ||
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== expiry ||
      expiry < "1900-01-01" ||
      expiry > "2100-12-31" ||
      actual === null ||
      actual <= 0
    ) {
      throw new Error("A dated batch needs an actual positive quantity and a valid recorded date.");
    }
  } else if (batch || (hasActual && note.length < 10)) {
    throw new Error(
      "For an undated count, explain the missing or non-applicable expiry (10 characters).",
    );
  }
  if (batch.length > 160 || note.length > 2000) throw new Error("Batch or note is too long.");
  return {
    p_name: name,
    p_unit: unit,
    p_category: category || null,
    p_target: target,
    p_actual: actual,
    p_expiry: expiry || null,
    p_batch: batch || null,
    p_note: note || null,
    p_request: request,
  };
}
