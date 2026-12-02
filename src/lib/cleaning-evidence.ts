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
