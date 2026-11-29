type HazardReview = {
  id: string;
  step: string;
  hazard: string;
  control: string;
  is_ccp: boolean;
  critical_limit: string | null;
  monitoring: string | null;
  corrective_action: string | null;
};

export function haccpReviewIssues(rows: HazardReview[]): string[] {
  if (!rows.length) return ["Record at least one hazard and control."];
  const issues: string[] = [];
  for (const [index, row] of rows.entries()) {
    const label = row.step.trim() || `Hazard ${index + 1}`;
    if (!row.step.trim() || !row.hazard.trim() || !row.control.trim()) {
      issues.push(`${label}: step, hazard and control are required.`);
    }
    if (
      row.is_ccp &&
      (!row.critical_limit?.trim() || !row.monitoring?.trim() || !row.corrective_action?.trim())
    ) {
      issues.push(`${label}: CCP requires a critical limit, monitoring and corrective action.`);
    }
  }
  return issues;
}

/** Compare the reviewed content, ignoring result ordering and unrelated metadata. */
export function haccpPlanSignature(rows: HazardReview[]): string {
  return JSON.stringify(
    [...rows]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((row) => ({
        id: row.id,
        step: row.step,
        hazard: row.hazard,
        control: row.control,
        is_ccp: row.is_ccp,
        critical_limit: row.critical_limit,
        monitoring: row.monitoring,
        corrective_action: row.corrective_action,
      })),
  );
}
