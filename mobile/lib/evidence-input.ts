/** Explicit decimal input: an empty field must never become a zero reading. */
export function decimalInput(raw: string): number | null {
  const value = raw.trim();
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value)) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

export function toggleSign(raw: string) {
  return raw.startsWith("-") ? raw.slice(1) : "-" + raw.replace(/^\+/, "");
}

export function readingState(reading: string, lower: string, upper: string) {
  const value = decimalInput(reading),
    min = decimalInput(lower),
    max = decimalInput(upper);
  if (min === null || max === null || min < -100 || max > 300 || min >= max) return "limits";
  if (value === null || value < -100 || value > 300) return "reading";
  return value < min || value > max ? "outside" : "inside";
}
