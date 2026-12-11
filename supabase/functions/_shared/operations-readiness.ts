/** Shared server-side scheduler assessment. Missing or malformed evidence is never healthy. */
export type Heartbeat = {
  job_name: string;
  last_status: "started" | "succeeded" | "failed";
  last_succeeded_at: string | null;
  last_failed_at: string | null;
  last_duration_ms: number | null;
};

const requiredJobs = new Map([
  ["file-scan", 15],
  ["operations-dispatch", 15],
  ["integration-dispatch", 15],
  ["notification-dispatch", 35],
]);

export function requireQueueCount(count: unknown): number {
  if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) {
    throw new Error("Queue count unavailable");
  }
  return count;
}

export function assessSchedulerHeartbeats(
  rows: Heartbeat[],
  checkedAt: Date,
) {
  return [...requiredJobs].map(([jobName, maximumAgeMinutes]) => {
    const matches = rows.filter((row) => row.job_name === jobName);
    const heartbeat = matches.length === 1 ? matches[0] : undefined;
    const succeededAt = heartbeat?.last_succeeded_at
      ? Date.parse(heartbeat.last_succeeded_at)
      : NaN;
    const elapsed = checkedAt.getTime() - succeededAt;
    const ageMinutes = Number.isFinite(elapsed) && elapsed >= 0
      ? Math.floor(elapsed / 60_000)
      : null;
    const status = heartbeat?.last_status;
    const overdue = (status !== "started" && status !== "succeeded") ||
      ageMinutes === null || elapsed > maximumAgeMinutes * 60_000;
    return {
      jobName,
      lastStatus: status ?? "not_run",
      lastSucceededAt: heartbeat?.last_succeeded_at ?? null,
      lastFailedAt: heartbeat?.last_failed_at ?? null,
      lastDurationMs: heartbeat?.last_duration_ms ?? null,
      maximumAgeMinutes,
      ageMinutes,
      overdue,
    };
  });
}
