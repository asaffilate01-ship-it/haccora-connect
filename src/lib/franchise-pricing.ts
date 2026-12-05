export const FRANCHISE_INCLUDED_LOCATIONS = 5;
export const FRANCHISE_BASE_PENCE = 14999;
export const FRANCHISE_EXTRA_LOCATION_PENCE = 2499;
export const FRANCHISE_MAX_LOCATIONS = 10000;

export function franchiseLocationCount(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return null;
  const count = Number(value);
  return Number.isInteger(count) && count >= 1 && count <= FRANCHISE_MAX_LOCATIONS ? count : null;
}

export function franchiseMonthlyPence(count: number): number {
  if (franchiseLocationCount(count) === null) throw new RangeError("Invalid location count");
  return (
    FRANCHISE_BASE_PENCE +
    Math.max(0, count - FRANCHISE_INCLUDED_LOCATIONS) * FRANCHISE_EXTRA_LOCATION_PENCE
  );
}

export function formatFranchisePrice(pence: number): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pence / 100);
}
