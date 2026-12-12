# Live backend schema readiness

The protected platform-readiness and operations-health Edge Functions now
check required table and column shapes against the actual configured Data API.
Each request is a bounded HEAD request with limit zero; no customer rows or
provider error details are returned. An inaccessible schema is action required,
and the protected production operations check rejects an older endpoint that
does not supply schema readiness. The platform owner and auditor see the
individual missing feature groups in Service health.

A shape pass is not proof of RLS, RPC, Edge Function, physical-device or
external provider functionality. Those still require catalogue reconciliation
and authenticated operational acceptance. This change adds no migrations,
grants, provider credentials or simulated records.

## Operations evidence hardening — 11 December 2026

Scheduler freshness now uses the same fail-closed evaluation in the protected
owner dashboard and monitoring endpoint. Missing, duplicate, failed, future
dated or unparseable heartbeats do not qualify as healthy. Missing or malformed
queue counts are not converted to zero; the external release monitor rejects
incomplete evidence. The platform launch centre also shows whether the isolated
training database gate is enabled, disabled or unavailable. Only the enabled
flag is read; neither the stored code digest nor any participant information is
returned. Hosted acceptance remains a separate release requirement.

Live read-only audit at the 0a678af0 baseline: 31 sampled core tables present
with RLS enabled and no anonymous SELECT, 2/18 advanced feature groups
catalogue-complete, 52 recorded live migration versions, zero recorded required
scheduler heartbeats and zero dead-letter rows in the three sampled queues.
An empty dead-letter queue does not prove dispatch has ever executed. The
managed migration reconciliation and actual Edge Function deployment remain
mandatory. No production database changes are made by this patch.
