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
  // Compare the entered decimals exactly at the inclusive one-degree boundary.
  const [ref, actual] = [referenceText.trim(), measuredText.trim()];
  const places = Math.max(ref.split(".")[1]?.length ?? 0, actual.split(".")[1]?.length ?? 0);
  const scaled = (value: string) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(places, "0"));
  };
  const difference = scaled(actual) - scaled(ref);
  const unit = 10n ** BigInt(places);
  const deviation = Number(`${difference}e-${places}`);
  return { reference, measured, deviation, passed: difference >= -unit && difference <= unit };
}
