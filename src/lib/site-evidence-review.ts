export type Site = { id: string; organization_id: string; name: string; is_active: boolean };
export type SiteEvidence = Site & {
  checksCompleted: number;
  checksPending: number;
  temperatureRecords: number;
  temperatureExceptions: number;
};
export type SiteReview = { site: Site; evidence: SiteEvidence | null };

export function validateSite(value: unknown, organizationId: string): Site {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Premises unavailable");
  const row = value as Record<string, unknown>;
  if (
    row.organization_id !== organizationId ||
    typeof row.id !== "string" ||
    !row.id.trim() ||
    typeof row.name !== "string" ||
    !row.name.trim() ||
    row.is_active !== true
  )
    throw new Error("Premises scope not confirmed");
  return value as Site;
}
export function validateSiteCounts(site: Site, counts: unknown[]): SiteEvidence {
  if (
    counts.length !== 4 ||
    !counts.every((value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
  )
    throw new Error("Evidence numbers unavailable");
  const [checksCompleted, checksPending, temperatureRecords, temperatureExceptions] =
    counts as number[];
  if (temperatureExceptions > temperatureRecords) throw new Error("Evidence changed during review");
  return { ...site, checksCompleted, checksPending, temperatureRecords, temperatureExceptions };
}
export function siteReviewCsv(rows: SiteReview[], from: string, to: string) {
  const cell = (value: string | number) => {
    const str = String(value);
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(str) ? "'" + str : str;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  return (
    [
      [
        "Premises",
        "Reference",
        "From UK date",
        "To UK date",
        "Completed checks",
        "Pending checks (all dates)",
        "Temperature records",
        "Out-of-range records",
        "Evidence availability",
      ],
      ...rows.map(({ site, evidence }) => [
        site.name,
        site.id,
        from,
        to,
        evidence?.checksCompleted ?? "",
        evidence?.checksPending ?? "",
        evidence?.temperatureRecords ?? "",
        evidence?.temperatureExceptions ?? "",
        evidence ? "Visible records only" : "Unavailable",
      ]),
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n") + "\r\n"
  );
}
