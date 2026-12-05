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
