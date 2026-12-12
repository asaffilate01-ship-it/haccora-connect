const requiredJobs = new Map([
  ["file-scan", 15],
  ["operations-dispatch", 15],
  ["integration-dispatch", 15],
  ["notification-dispatch", 35],
]);

const requiredQueues = ["notificationDeadLetters", "fileScanDeadLetters", "webhookDeadLetters"];

export function assessOperationsEvidence(result) {
  const jobs = Array.isArray(result?.jobs) ? result.jobs : [];
  const missingJobs = [];
  const invalidJobs = [];
  const overdueJobs = [];
  for (const [name, limit] of requiredJobs) {
    const matches = jobs.filter((job) => job?.jobName === name);
    if (matches.length === 0) {
      missingJobs.push(name);
      continue;
    }
    if (matches.length !== 1) {
      invalidJobs.push(name);
      continue;
    }
    const job = matches[0];
    if (
      (job.lastStatus !== "succeeded" && job.lastStatus !== "started") ||
      !Number.isFinite(Date.parse(job.lastSucceededAt)) ||
      !Number.isSafeInteger(job.ageMinutes) ||
      job.ageMinutes < 0 ||
      job.maximumAgeMinutes !== limit ||
      typeof job.overdue !== "boolean"
    ) {
      invalidJobs.push(name);
    }
    if (job.overdue !== false || job.ageMinutes > limit) overdueJobs.push(name);
  }
  if (jobs.some((job) => !requiredJobs.has(job?.jobName))) {
    invalidJobs.push("unexpected-job");
  }
  const counts = requiredQueues.map((key) => result?.queues?.[key]);
  const queuesVerified = counts.every(
    (count) => typeof count === "number" && Number.isSafeInteger(count) && count >= 0,
  );
  return {
    missingJobs,
    invalidJobs,
    overdueJobs,
    queuesVerified,
    deadLetters: queuesVerified ? counts.reduce((sum, count) => sum + count, 0) : null,
  };
}
