import { json, preflight, requirePost } from "../_shared/http.ts";
import { evaluateProviderConfiguration } from "../_shared/provider-readiness.ts";
import { evaluateSchemaReadiness } from "../_shared/schema-readiness.ts";
import { requireUser, serviceClient } from "../_shared/supabase.ts";
import { checkAdyenTestPlatform } from "../_shared/adyen-test-platform.ts";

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

  try {
    const { client, user } = await requireUser(request);
    const { data: platformContext, error: contextError } = await client.rpc(
      "get_my_platform_context",
    );
    if (contextError) throw contextError;
    const role = platformContext && typeof platformContext === "object"
      ? String((platformContext as Record<string, unknown>).role ?? "")
      : "";
    if (!new Set(["platform_owner", "platform_auditor"]).has(role)) {
      return json(request, { error: "forbidden" }, 403);
    }

    const service = serviceClient();
    const checkedAt = new Date();
    const [{ data: heartbeatRows, error: heartbeatError }, queueCounts] =
      await Promise.all([
        service
          .from("service_job_heartbeats")
          .select(
            "job_name,last_status,last_succeeded_at,last_failed_at,last_duration_ms",
          ),
        Promise.all([
          countRows(service, "notification_outbox", "dead_letter"),
          countRows(service, "file_scan_jobs", "dead_letter"),
          countRows(service, "webhook_deliveries", "dead_letter"),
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
    const operationsHealthy = jobs.every((job) => !job.overdue) &&
      Object.values(queues).every((count) => count === 0);
    const configuration = evaluateProviderConfiguration((name) =>
      Deno.env.get(name)
    );
    const configuredCount = configuration.filter((item) =>
      item.configured
    ).length;

    const schema = await evaluateSchemaReadiness(async (table, columns) => {
      const { error } = await service
        .from(table)
        .select(columns, { head: true })
        .limit(0)
        .abortSignal(AbortSignal.timeout(4_000));
      return !error;
    });

    // Check only the non-secret switch. Never retrieve the access-code digest.
    let trainingGate: "enabled" | "disabled" | "unavailable" = "unavailable";
    try {
      const { data, error } = await service
        .from("training_sandbox_settings")
        .select("enabled")
        .eq("singleton", true)
        .abortSignal(AbortSignal.timeout(4_000))
        .maybeSingle();
      if (!error) {
        if (data?.enabled === true) trainingGate = "enabled";
        else if (data === null || data?.enabled === false) {
          trainingGate = "disabled";
        }
      }
    } catch {
      // Keep training availability unknown when the Data API cannot be read.
    }

    const adyen = await checkAdyenTestPlatform((name) => Deno.env.get(name));

    const { error: auditError } = await service.from("platform_audit_events")
      .insert({
        actor_id: user.id,
        event_type: "platform_launch_readiness_viewed",
        metadata: {
          operations_healthy: operationsHealthy,
          configured_providers: configuredCount,
          provider_checks: configuration.length,
          schema_available: schema.availableCount,
          schema_checks: schema.totalCount,
          adyen_test_status: adyen.status,
          training_gate: trainingGate,
        },
      });
    if (auditError) throw auditError;

    return json(request, {
      status: operationsHealthy && schema.ready &&
          configuredCount === configuration.length
        ? "configured"
        : "action_required",
      checkedAt: checkedAt.toISOString(),
      operations: {
        status: operationsHealthy ? "healthy" : "degraded",
        jobs,
        queues,
      },
      schema,
      adyen,
      training: { gate: trainingGate, hostedAcceptanceVerified: false },
      configuration: {
        configuredCount,
        totalCount: configuration.length,
        items: configuration,
      },
      caveat:
        "Configured means required values are present and structurally valid. Production evidence must still prove each provider and accountable approval.",
    });
  } catch (error) {
    console.error("platform_readiness_failed", error);
    return json(request, { error: "platform_readiness_failed" }, 500);
  }
});
