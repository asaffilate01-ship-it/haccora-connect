/** A bounded library result must carry a real count, not an assumed empty response. */
export function evidenceRows<T>(result: { data: unknown; count: number | null; error: unknown }): {
  rows: T[];
  total: number;
} {
  if (
    result.error ||
    !Array.isArray(result.data) ||
    typeof result.count !== "number" ||
    !Number.isSafeInteger(result.count) ||
    result.count < result.data.length
  ) {
    throw new Error("Evidence unavailable");
  }
  return { rows: result.data as T[], total: result.count };
}

export type MediaFilter = "all" | "image" | "video" | "audio";

export function filterEvidenceMedia<T extends { media_type: string }>(
  rows: T[],
  filter: MediaFilter,
): T[] {
  return filter === "all" ? rows : rows.filter((row) => row.media_type === filter);
}

export function evidenceCoverage(shown: number, total: number): string {
  return shown < total
    ? `Showing ${shown} of ${total} visible records (recent sample)`
    : `Showing all ${total} visible records`;
}
