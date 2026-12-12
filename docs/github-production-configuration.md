# GitHub production workflow configuration

Haccora UK uses the existing HACCORA UK - ON Lovable Cloud project. Never commit
credentials, passwords, access tokens or provider secrets. The configuration
preflight is main-only and read-only: it reports invalid or missing names, not
values. Shape-valid settings are not proof of provider delivery.

## Repository-level Actions variables

These must be configured under Settings → Secrets and variables → Actions →
Variables, because unattended dispatch and uptime jobs do not attach the
protected production environment.

- `SUPABASE_URL`: `https://dbjbhemmtdkzulsxfvmi.supabase.co`
- `SUPABASE_PUBLISHABLE_KEY`: the actual Haccora public publishable/anon key.
- `PRODUCTION_URL`: `https://haccora.co.uk`
- `OPERATIONS_HEALTH_URL`: `https://dbjbhemmtdkzulsxfvmi.supabase.co/functions/v1/operations-health`
- `PRODUCTION_PUBLIC_LAUNCH`: keep false until verified production acceptance.
- `PRODUCTION_RELEASE_SHA`: optional exact deployed 40-character SHA; update
  with each accepted release if using this override. Otherwise monitor main.

## Repository-level Actions secrets

- `CRON_SECRET`: existing or securely generated 32+ character dispatcher secret,
  matching the Lovable-managed Edge Function runtime.
- `OPERATIONS_MONITOR_SECRET`: separate 32+ character monitoring secret,
  matching the operations-health runtime. Do not reuse the dispatcher value.

Do not overwrite existing working secrets merely to make the preflight pass.
Do not create protected-environment overrides with different values from the
repository values consumed by unattended workflows. Dokuvera, Resend and
web-push private credentials remain in the required protected runtime and must
not be copied into source control.

## Protected production environment

Set `PRODUCTION_DATABASE_MANAGER` to `lovable-cloud` and
`PRODUCTION_SUPABASE_PROJECT_REF` to `dbjbhemmtdkzulsxfvmi`. Ensure the
effective `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` refer to the same
Haccora project. The repository-level values can be inherited.

Configure these distinct designated `@example.test` test identities only after
they have been provisioned and their roles verified:

- `ROLE_ACCEPTANCE_PLATFORM_OWNER_EMAIL`
- `ROLE_ACCEPTANCE_PLATFORM_SUPPORT_EMAIL`
- `ROLE_ACCEPTANCE_PLATFORM_AUDITOR_EMAIL`
- `ROLE_ACCEPTANCE_OWNER_EMAIL`
- `ROLE_ACCEPTANCE_MANAGER_EMAIL`
- `ROLE_ACCEPTANCE_CHEF_EMAIL`
- `ROLE_ACCEPTANCE_STAFF_EMAIL`
- `ROLE_ACCEPTANCE_INSPECTOR_EMAIL`
- `ROLE_ACCEPTANCE_ISOLATION_OWNER_EMAIL`

Protected secrets:

- `ROLE_ACCEPTANCE_PASSWORD`: authorised test-account credential, 16+ characters.
  Never use a real customer's password. See dashboard acceptance for optional
  per-role credential overrides.
- `HACCORA_HOSTED_TRAINING_CODE`: current private practice/demo cohort code,
  distinct from real customer credentials.

`SUPABASE_ACCESS_TOKEN` and `PRODUCTION_SUPABASE_DB_PASSWORD` are required
only for the separately authorised direct-Supabase deployment path. Do not
request, create or populate them solely to satisfy Lovable Cloud preflight.
Do not change the database manager to direct-supabase to bypass this guard.

## Run order

1. Resolve Actions runner/account startup failures. Complete required CI.
2. Run **Production workflow configuration preflight** on main. Its repository
   job verifies unattended settings and its protected job verifies acceptance
   settings separately. No provider requests or mutations occur.
3. Complete Lovable-managed migration and Edge Function reconciliation with
   recoverable backup and tracked migration history. See
   [Lovable Cloud production reconciliation](LOVABLE-PRODUCTION-SCHEMA-RECONCILIATION.md).
4. After review of pending queue work, run **Production scheduled dispatch**
   and verify all four heartbeats, the monitored queues and provider evidence.
5. Run **Protected hosted practice acceptance** against the exact live release.
6. Run **Production test-account persistence** and **Production authenticated
   dashboards** using only designated identities.
7. Run **Lovable Stripe lifecycle acceptance** only after the controlled tenant
   genuinely reaches the expected provider-derived state.
8. Complete the protected release gate and human acceptance record.

For the complete production environment and native/provider configuration see
[Production launch configuration](LAUNCH-CONFIGURATION.md). The preflight
does not set provider values or claim successful customer workflows.

The production operations-health client also pins the exact Haccora UK
monitoring endpoint before transmitting its dedicated secret. An incorrect
host, path, query, credential or redirect is rejected. A structurally valid
configuration still requires actual successful monitored heartbeats.
