# Full application demonstration and training

The main website's /demo and /training entries route to the actual Haccora
application on https://demo.haccora.co.uk/login when activated. The existing
application router, components, auth, permission checks, dashboards and
persistent tenant tables are used. The former guided exercises remain at
/practice and are supplementary only.

The full demo host is disabled by default. Use the same approved release as the
main website but a distinct disposable training Supabase project. Configure
VITE_DEMO_TRAINING_ENABLED, VITE_DEMO_SUPABASE_URL,
VITE_DEMO_SUPABASE_PUBLISHABLE_KEY, VITE_DEMO_PRODUCTION_PROJECT_REF,
VITE_DEMO_EMAIL_DOMAIN and VITE_DEMO_TRAINING_CUSTOM. Use the protected training
provisioning workflow on main to seed and verify real training users and records.
Set HACCORA_FULL_DEMO_ENABLED=true only after isolation, DNS and provider
configuration have been approved.

The role selector uses real authenticated identities. One private tenant training
code works across seeded business roles. The in-memory tab code vault permits
role changes for 15 minutes. Platform operators retain distinct protected
credentials and MFA. The cohort shares fictional records, not independent
per-visitor clones. The reserved additional business can be configured by its
seeded owner.

Production server API and server-function paths are denied on the demo hostname.
The browser CSP restricts network access to the exact training Supabase origin
and same origin. Never deploy live payment, notification or other production
provider secrets to the training project. Direct Edge Function workflows need
separate test-mode configuration and acceptance.

Native builds require their isolated backend and existing EXPO_PUBLIC_DEMO_*
configuration. A web demo does not prove native device operation.

## Actual browser acceptance

After provisioning the isolated project, deploying the exact main release and
activating the demo hostname, run the protected Full application demo acceptance
workflow. It verifies the primary redirect, release identity, isolated CSP,
every seeded business/tenant-role dashboard, three platform dashboards, live
temperature read permissions, same-tab code reuse and an actual persistent
temperature write. No browser route interception or mock API is used. Traces,
screenshots and video are disabled; the protected workflow retains a redacted
result. Synthetic acceptance records remain in the training database as audit
evidence. This does not prove all integrations or all module mutations.

## Same-project option

With the independent demo inactive, the canonical /demo and /training paths
now explicitly serve the gated same-project simulation. The /full-demo entry
and dedicated demo hostname remain fail-closed. A successful simulation entry
is not evidence of full application availability or private authentication.
