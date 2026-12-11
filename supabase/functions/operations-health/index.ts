import {
  constantTimeEqual,
  env,
  json,
  preflight,
  requirePost,
} from "../_shared/http.ts";
import { evaluateSchemaReadiness } from "../_shared/schema-readiness.ts";
import { serviceClient } from "../_shared/supabase.ts";

import {
  assessSchedulerHeartbeats,
  type Heartbeat,
  requireQueueCount,
} from "../_shared/operations-readiness.ts";

async function countRows(
  client: ReturnType<typeof serviceClient>,
  table: string,
  status: string,
) {
  const { count, error } = await client
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("status", status);
  if (error) throw error;
  return requireQueueCount(count);
}

Deno.serve(async (request) => {
  const early = preflight(request) ?? requirePost(request);
  if (early) return early;
  if (
    !constantTimeEqual(
      request.headers.get("x-monitor-secret") ?? "",
      env("OPERATIONS_MONITOR_SECRET"),
    )
  ) {
    return json(request, { error: "unauthorized" }, 401);
  }

  const client = serviceClient();
  const checkedAt = new Date();
  try {
    const [{ data: heartbeatRows, error: heartbeatError }, queueCounts] =
      await Promise.all([
        client
          .from("service_job_heartbeats")
          .select(
            "job_name,last_status,last_started_at,last_succeeded_at,last_failed_at,last_duration_ms",
          ),
        Promise.all([
          countRows(client, "notification_outbox", "dead_letter"),
          countRows(client, "file_scan_jobs", "dead_letter"),
          countRows(client, "webhook_deliveries", "dead_letter"),
        ]),
      ]);
    if (heartbeatError) throw heartbeatError;

    const jobs = assessSchedulerHeartbeats(
      (heartbeatRows ?? []) as Heartbeat[],
      checkedAt,
    );
    const queues = {
      notificationDeadLetters: queueCounts[0],
      fileScanDeadLetters: queueCounts[1],
      webhookDeadLetters: queueCounts[2],
    };
    const schema = await evaluateSchemaReadiness(async (table, columns) => {
      const { error } = await client
        .from(table)
        .select(columns, { head: true })
        .limit(0)
        .abortSignal(AbortSignal.timeout(4_000));
      return !error;
    });
    const healthy = schema.ready && jobs.every((job) => !job.overdue) &&
      Object.values(queues).every((n) => n === 0);

    return json(
      request,
      {
        status: healthy ? "ok" : "degraded",
        checkedAt: checkedAt.toISOString(),
        jobs,
        queues,
        schema,
      },
      healthy ? 200 : 503,
    );
  } catch (error) {
    console.error("operations_health_failed", error);
    return json(
      request,
      { status: "error", error: "operations_health_failed" },
      503,
    );
  }
});
