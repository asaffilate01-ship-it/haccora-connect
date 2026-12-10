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
