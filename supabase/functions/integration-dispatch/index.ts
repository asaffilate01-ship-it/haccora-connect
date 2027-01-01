import { allowDelivery } from "../_shared/dulcis.ts";
import { decryptSecret, hmacHex } from "../_shared/integration-crypto.ts";
import {
  constantTimeEqual,
  env,
  json,
  preflight,
  requirePost,
} from "../_shared/http.ts";
import { recordJobHeartbeat } from "../_shared/job-heartbeat.ts";
import { serviceClient } from "../_shared/supabase.ts";
import { assertSafeWebhookUrl } from "../_shared/webhook-url.ts";

Deno.serve(async (request) => {
  const early = preflight(request) ?? requirePost(request);
  if (early) return early;
  const cronSecret = env("CRON_SECRET");
  if (
    cronSecret.length < 24 ||
    !constantTimeEqual(request.headers.get("x-cron-secret") ?? "", cronSecret)
  ) {
    return json(request, { error: "unauthorized" }, 401);
  }
  const supabase = serviceClient();
  const startedAt = new Date().toISOString();
  await recordJobHeartbeat(
    supabase,
    "integration-dispatch",
    "started",
    startedAt,
  );
  const { data: jobs, error: claimError } = await supabase.rpc(
    "claim_webhook_deliveries",
    {
      p_limit: 25,
    },
  );
  if (claimError) {
    await recordJobHeartbeat(
      supabase,
      "integration-dispatch",
      "failed",
      startedAt,
      {
        error: "claim_failed",
      },
    );
    return json(request, { error: "claim_failed" }, 500);
  }
  let delivered = 0;
  let failed = 0;
  let persistenceErrors = 0;
  for (const job of jobs ?? []) {
    let responseStatus: number | null = null;
    let deliveryError = "endpoint_unavailable";
    let shouldCountFailure = false;
    let disabled = false;
    try {
      const { data: endpoint, error } = await supabase.from("webhook_endpoints")
        .select("url,encrypted_signing_secret,enabled")
        .eq("id", job.endpoint_id)
        .eq("organization_id", job.organization_id)
        .maybeSingle();
      if (error) throw error;
      if (!endpoint || !endpoint.enabled) {
        disabled = true;
        deliveryError = "endpoint_disabled_or_unavailable";
      } else if (
        !allowDelivery(endpoint.url, job.event_type, job.event_id, job.payload)
      ) {
        disabled = true;
        deliveryError = "partner_event_not_permitted";
      } else {
        shouldCountFailure = true;
        deliveryError = "delivery_failed";
        const body = JSON.stringify(job.payload);
        if (new TextEncoder().encode(body).length > 256 * 1024) {
          throw new Error("payload too large");
        }
        const timestamp = Math.floor(Date.now() / 1000).toString();
        const signature = await hmacHex(
          await decryptSecret(endpoint.encrypted_signing_secret),
          `${timestamp}.${body}`,
        );
        const target = assertSafeWebhookUrl(endpoint.url);
        const response = await fetch(target, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(15_000),
          headers: {
            "content-type": "application/json",
            "user-agent": "Haccora-Webhooks/1.0",
            "idempotency-key": job.event_id,
            "x-haccora-event": job.event_type,
            "x-haccora-signature": `t=${timestamp},v1=${signature}`,
          },
          body,
        });
        responseStatus = response.status;
        // Do not read or persist arbitrary receiver content or echoed secrets.
        await response.body?.cancel().catch(() => undefined);
        if (!response.ok) {
          deliveryError = `endpoint_http_${response.status}`;
        } else {
          deliveryError = "";
        }
      }
    } catch {
      // Store only bounded, non-sensitive diagnostic codes.
    }

    const succeeded = deliveryError === "";
    const dead = disabled || job.attempts >= 8;
    const now = new Date().toISOString();
    const settlement = succeeded
      ? {
        status: "delivered",
        response_status: responseStatus,
        response_excerpt: null,
        last_error: null,
        delivered_at: now,
        locked_at: null,
      }
      : {
        status: dead ? "dead_letter" : "failed",
        response_status: responseStatus,
        response_excerpt: null,
        next_attempt_at: new Date(
          Date.now() + Math.min(21600, 30 * 2 ** job.attempts) * 1000,
        ).toISOString(),
        last_error: deliveryError,
        locked_at: null,
      };
    const { data: settled, error: settlementError } = await supabase
      .from("webhook_deliveries")
      .update(settlement)
      .eq("id", job.id)
      .eq("organization_id", job.organization_id)
      .eq("endpoint_id", job.endpoint_id)
      .eq("status", job.status)
      .eq("attempts", job.attempts)
      .select("id").maybeSingle();
    if (settlementError || settled?.id !== job.id) {
      persistenceErrors += 1;
      continue;
    }
    if (succeeded) {
      delivered += 1;
      const { error } = await supabase.from("webhook_endpoints").update({
        failure_count: 0,
        updated_at: now,
      }).eq("id", job.endpoint_id).eq("organization_id", job.organization_id)
        .eq("enabled", true);
      if (error) persistenceErrors += 1;
      continue;
    }

    failed += 1;
    if (!shouldCountFailure) continue;
    const { data: endpoint, error: endpointError } = await supabase
      .from("webhook_endpoints")
      .select("failure_count,enabled")
      .eq("id", job.endpoint_id)
      .eq("organization_id", job.organization_id)
      .maybeSingle();
    if (endpointError) {
      persistenceErrors += 1;
      continue;
    }
    if (!endpoint?.enabled) continue;
    const failures = endpoint.failure_count + 1;
    // Never enable an endpoint from the delivery worker. An administrator may
    // have disabled it while the request was in flight.
    const { error: counterError } = await supabase.from("webhook_endpoints")
      .update({
        failure_count: failures,
        ...(failures >= 20 ? { enabled: false, disabled_at: now } : {}),
        updated_at: now,
      })
      .eq("id", job.endpoint_id)
      .eq("organization_id", job.organization_id)
      .eq("enabled", true)
      .eq("failure_count", endpoint.failure_count);
    if (counterError) persistenceErrors += 1;
  }

  const result = {
    claimed: jobs?.length ?? 0,
    delivered,
    failed,
    persistenceErrors,
  };
  await recordJobHeartbeat(
    supabase,
    "integration-dispatch",
    persistenceErrors ? "failed" : "succeeded",
    startedAt,
    result,
  );
  return json(
    request,
    { ok: persistenceErrors === 0, ...result },
    persistenceErrors ? 500 : 200,
  );
});
