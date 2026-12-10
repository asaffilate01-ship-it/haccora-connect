# Protected UK training provisioning

The demo uses the same source code with an independently provisioned, disposable Supabase backend. Do not use the current Lovable Cloud production database.

1. Apply the current migrations and required Edge Functions to the independent project. Confirm that no real customer data, live payment credentials, real customer notifications or live integrations are present.
2. Create a protected GitHub environment named `training`, restrict it to main and require review before provisioning.
3. Set environment variables `TRAINING_SUPABASE_URL`, `TRAINING_SUPABASE_PUBLISHABLE_KEY`, `PRODUCTION_SUPABASE_PROJECT_REF` (actual live project ref), `DEMO_SEED_CONFIRM=HACCORA_DEMO_ONLY`, `DEMO_TRAINING_CONFIRM=HACCORA_ISOLATED_TRAINING_ONLY`, and `DEMO_EMAIL_DOMAIN` (reserved .test domain).
4. Set environment secrets `TRAINING_SUPABASE_SERVICE_ROLE_KEY`, `DEMO_PASSWORD` (private operator/test-only password of 16+ characters), and `DEMO_TRAINING_CODE` (distinct private tenant-role code of 16+ characters). Never use a production service key or commit credentials.
5. Run **Protected training demo provisioning** from GitHub Actions, on main, selecting provision and the optional blank sixth business. The preflight checks independent project identity, the exact fixture organisation IDs/slugs and all existing Auth identities before provisioning. Unexpected rows or missing schema stop the workflow.
6. Run verify-only to verify existing accounts and tenant isolation. Re-provisioning rotates private credentials and can refresh the original acceptance fixtures; never run against live customer data.

This workflow does not create a Supabase project, configure external providers, apply migrations or prove full browser/device acceptance. See UK-TRAINING-DEMO.md for hosting and public configuration. Only enable marketing access after hosted role and isolation tests pass.

The training target guard pins the known Haccora UK production project reference.
An incorrect configured production reference cannot make the real UK database a
permitted demo target. An optional training owner email must stay inside the
configured fictional .test domain.

## Fresh dedicated database bootstrap

Create a separate Supabase project named **Haccora Training UK** in the
authorised account/organisation. No production or other product project may be
used. Set the training environment's `TRAINING_SUPABASE_PROJECT_REF` and
`TRAINING_BOOTSTRAP_CONFIRM=HACCORA_FRESH_TRAINING_SCHEMA_ONLY`. Supply
`TRAINING_SUPABASE_ACCESS_TOKEN` and `TRAINING_SUPABASE_DB_PASSWORD` as
protected training secrets, not repository-wide production credentials.

Run **Protected fresh training database bootstrap** from main with the exact
project reference. Its default verify-only mode checks the named project,
catalogue, Auth/storage counts, migration history, scheduled jobs, Edge
Functions and secret names using read-only management requests. It never
returns customer records, secret values or credentials in its evidence.
Unknown results or unexpected objects stop the workflow.

Select bootstrap only for a newly created empty dedicated project. It links
only that verified project, previews the migration plan, rechecks the target
and applies the committed migrations. It verifies the complete migration
ledger afterwards. It does not deploy Edge Functions, seed identities, send
notifications or activate the hosted demo. If a run partially applies a
migration, stop and review the dedicated database; never reset or repair an
unknown ledger automatically. After successful bootstrap, use the existing
Protected training demo provisioning workflow with separately configured
private codes, then perform protected hosted acceptance. Managed Lovable
production schema reconciliation is still separate.
