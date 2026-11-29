/** Device metadata is supporting evidence, never proof of physical presence. */
export function assetEvidenceTime(value: string | null | undefined): string {
  if (!value) return "Time unavailable";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Time unavailable";
  return date.toLocaleString("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  });
}

export function assetEvidenceLocation(
  latitude: number | null,
  longitude: number | null,
  accuracy: number | null,
): string {
  if (
    latitude == null ||
    longitude == null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    return "GPS not available or not shared";
  }
  const precision =
    accuracy != null && Number.isFinite(accuracy) && accuracy > 0
      ? `±${Math.ceil(accuracy)}m`
      : "accuracy unavailable";
  return `Device GPS ${latitude.toFixed(5)}, ${longitude.toFixed(5)} · ${precision}`;
}
