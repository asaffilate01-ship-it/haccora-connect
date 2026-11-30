/** A blank or malformed instrument reading is not a measured zero. */
function parseReading(value: string): number | null {
  const text = value.trim();
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) return null;
  const reading = Number(text);
  return Number.isFinite(reading) && reading >= -100 && reading <= 300 ? reading : null;
}

export function calibrationResult(referenceText: string, measuredText: string) {
  const reference = parseReading(referenceText);
  const measured = parseReading(measuredText);
  if (reference === null || measured === null) return null;
  const deviation = measured - reference;
  return { reference, measured, deviation, passed: Math.abs(deviation) <= 1 };
}
