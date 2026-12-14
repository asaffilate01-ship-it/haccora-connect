export type CleaningResult = "satisfactory" | "recleaned" | "issue_reported";

export type CleaningCompletion = {
  id: string;
  task_id: string | null;
  completed_at: string;
  result: string;
  notes: string | null;
  idempotency_key: string | null;
};

/** The newest recorded event wins, even if input ordering differs. */
export function latestCleaningCompletions(rows: CleaningCompletion[]) {
  const latest = new Map<string, CleaningCompletion>();
  for (const row of rows) {
    if (!row.task_id) continue;
    const time = Date.parse(row.completed_at);
    if (!Number.isFinite(time)) throw new Error("Invalid cleaning evidence timestamp");
    const prior = latest.get(row.task_id);
    const priorTime = prior ? Date.parse(prior.completed_at) : -Infinity;
    if (time > priorTime || (time === priorTime && row.id > (prior?.id ?? ""))) {
      latest.set(row.task_id, row);
    }
  }
  return latest;
}

export function cleaningContactMinutes(value: string): number | null {
  const text = value.trim();
  if (!/^\d+$/.test(text)) return null;
  const minutes = Number(text);
  return Number.isSafeInteger(minutes) && minutes >= 0 && minutes <= 1440 ? minutes : null;
}

export function validCleaningNote(result: CleaningResult, value: string): boolean {
  const length = value.trim().length;
  return length <= 2000 && (result === "satisfactory" || length >= 10);
}

export function cleaningResultLabel(result: string): string {
  switch (result) {
    case "satisfactory":
      return "Satisfactory recorded";
    case "recleaned":
      return "Recleaned recorded";
    case "issue_reported":
      return "Issue reported";
    default:
      return "Result needs review";
  }
}

export const cleaningReviewFilters = [
  { id: "all", label: "All methods" },
  { id: "attention", label: "Needs review" },
  { id: "missing", label: "No result today" },
  { id: "recorded", label: "Positive result recorded" },
] as const;

export type CleaningReviewFilter = (typeof cleaningReviewFilters)[number]["id"];
type EvidenceStatus = CleaningResult | "missing" | "review" | "pending";

export function cleaningEvidenceStatus(
  completion: CleaningCompletion | undefined,
  pending = false,
): EvidenceStatus {
  if (pending) return "pending";
  if (!completion) return "missing";
  if (
    completion.result === "satisfactory" ||
    completion.result === "recleaned" ||
    completion.result === "issue_reported"
  ) {
    return validCleaningNote(completion.result, completion.notes ?? "")
      ? completion.result
      : "review";
  }
  return "review";
}

/** Only the selected kitchen's loaded active methods and current-day evidence.
 * Pending device records never count as confirmed results or schedule sign-off.
 */
export function cleaningEvidenceOverview(
  tasks: readonly { id: string }[],
  latest: ReadonlyMap<string, CleaningCompletion>,
  pendingIds: ReadonlySet<string> = new Set(),
) {
  const statuses = new Map<string, EvidenceStatus>();
  const counts = {
    satisfactory: 0,
    recleaned: 0,
    issue_reported: 0,
    missing: 0,
    review: 0,
    pending: 0,
  };
  for (const task of tasks) {
    if (!task.id.trim() || statuses.has(task.id)) {
      throw new Error("Duplicate or invalid cleaning method");
    }
    const status = cleaningEvidenceStatus(latest.get(task.id), pendingIds.has(task.id));
    statuses.set(task.id, status);
    counts[status] += 1;
  }
  const needsReview = counts.issue_reported + counts.review + counts.pending;
  return { counts, statuses, total: tasks.length, needsReview };
}

export function matchesCleaningReview(status: EvidenceStatus, filter: CleaningReviewFilter) {
  if (filter === "all") return true;
  if (filter === "missing") return status === "missing";
  if (filter === "recorded") return status === "satisfactory" || status === "recleaned";
  return status === "issue_reported" || status === "review" || status === "pending";
}

export function cleaningReviewLabel(status: EvidenceStatus): string {
  if (status === "missing") return "No evidence recorded today";
  if (status === "pending") return "Queued — server confirmation pending";
  return cleaningResultLabel(status);
}

type SearchableCleaningMethod = {
  id: string;
  area: string;
  instruction: string;
  chemical: string | null;
  frequency: string;
};

/** Navigation order only: never infer that a task is due or an issue is resolved. */
const reviewOrder: Record<EvidenceStatus, number> = {
  issue_reported: 0,
  review: 1,
  pending: 2,
  missing: 3,
  recleaned: 4,
  satisfactory: 5,
};

export function cleaningMethodsForReview<T extends SearchableCleaningMethod>(
  tasks: readonly T[],
  statuses: ReadonlyMap<string, EvidenceStatus>,
  filter: CleaningReviewFilter,
  query: string,
): T[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return tasks
    .filter((task) => {
      const status = statuses.get(task.id);
      if (status === undefined || !matchesCleaningReview(status, filter)) return false;
      const text = [task.area, task.instruction, task.chemical ?? "", task.frequency]
        .join(" ")
        .replaceAll("_", " ")
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    })
    .sort(
      (a, b) =>
        reviewOrder[statuses.get(a.id)!] - reviewOrder[statuses.get(b.id)!] ||
        a.area.localeCompare(b.area, "en-GB") ||
        a.id.localeCompare(b.id),
    );
}
