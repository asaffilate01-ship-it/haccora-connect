# Hosted training acceptance

The protected Production release evidence workflow now calls
`node scripts/check-hosted-training.mjs` against the exact canonical
`https://haccora.co.uk` release. Configure the private
`HACCORA_HOSTED_TRAINING_CODE` secret in the production GitHub Environment.
Never commit or print it. The check requires the expected release SHA, the
canonical training entry, isolated login sessions, all seeded role/premises
combinations, persisted records, inspector write denial, stale-revision rejection,
QR and synthetic media evidence, session isolation, an additional business,
reset and logout. It stores only redacted check names, release identity and
scope counts in the release evidence folder.

This tests the actual hosted sandbox API using synthetic evidence only. The
regular CI contract test uses the real handler with an in-memory database.
Browser, physical native-device, payment and provider acceptance remain separate
release requirements. The check fails rather than claiming success when the
private code, migration, canonical deployment or media storage is unavailable.

## Public entry diagnostics

Run **Hosted training entry diagnostics** to inspect the canonical /practice
page, /demo redirect, demo login, isolation CSP and exact public release identity.
The workflow uses only unauthenticated GET requests and records redacted status
fields, not response bodies or backend addresses. A successful diagnostic job
means the report was produced, not that either entry is ready. Read the
entryVerified fields; privateAcceptanceVerified is always false in this report.
The existing protected hosted training and full application acceptance workflows
remain mandatory. This diagnostic does not create training users, provision a
project, trigger live dispatch or activate the demo.

## Standalone protected practice acceptance

Once the exact main revision has been published, the **Protected hosted practice
acceptance** workflow can exercise the canonical guided practice workspace
without waiting for unrelated live billing/provider launch checks. It is manual,
main-only and uses the protected production environment's existing private
training code secret. It creates only fictional isolated practice sessions and
logs out/reset-cleans its own records through the established sandbox API. It
retains the redacted release-scoped acceptance artifact on success. No live
customer authentication, provider dispatch or full demo provisioning occurs.
The full production release workflow still retains its original acceptance step;
this focused check does not replace production or native acceptance.

The public diagnostic also checks the legacy /training alias against the same
isolated login and release as /demo. Both redirects and the login require
private, no-store and no-referrer headers. The /practice page must enforce its
same-origin-only connection policy. A reachable but stale or insecure page is
not a verified entry, and a verified entry still does not prove private access.

The public diagnostic also runs on main-branch pushes, using the pushed revision
as the expected release. A newly merged but not yet published revision can
legitimately report deployment drift; this read-only report is not a deployment.

Protected practice acceptance now also exercises the complete fictional recipe,
allergen discrepancy, corrective closure and PPDS review chain. A new recipe
version must invalidate the old label source; this is a simulation and does not
approve real labels. Full application acceptance checks both public redirects
and the exact isolated login connection policy before entering credentials.

## Same-project release boundary

The protected hosted sandbox acceptance now checks all three canonical entry
paths (/practice, /demo and /training) before sending the private code. Each
must return HTTP 200, carry the expected release and private headers, enforce
same-origin-only connections and identify itself as a simulation. Redirects
are rejected. A successful report records the verified entry group plus the
existing authenticated role/site exercises. This does not certify the optional
independent full application; that environment has its own protected workflow.
