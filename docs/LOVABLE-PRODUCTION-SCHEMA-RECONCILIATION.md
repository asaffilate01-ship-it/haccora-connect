# Lovable Cloud production reconciliation

Live read-only catalogue audit against HACCORA UK - ON, project ref
dbjbhemmtdkzulsxfvmi, 5 December 2026. Source baseline 53ce27a2e214c985bee84b5b07507d738f4e4c2b.

The initial production history had 50 recorded versions versus 118 repository
files. Of those, 46 matched; 72 local versions were unrecorded and four
remote-only versions existed. Several unrecorded objects were already present.
Do not replay all migrations or repair the ledger based on version numbers alone.

After the two verified repairs below, 52 live versions are recorded, 48 match
the repository, 70 local versions remain unrecorded and four are remote-only.

The existing training sandbox media migration was applied transactionally and
verified: table present, RLS enabled, anon/authenticated read denied, service
role select/insert/delete granted, and exact Supabase migration version recorded.
Lovable warned that its separate managed Drizzle migration journal does not
record direct SQL schema edits. No duplicate migration file was added. Reconcile
this warning with Lovable support/managed migration tooling before any additional
DDL. If a later Lovable migration fails because an object already exists, contact
Lovable support. Do not edit or fabricate the managed Drizzle history.

The existing data-only legacy demo-account revocation migration
20261127180000 was also applied transactionally. Both fixed-ID accounts matched
their historical seeded identities and had no tenant memberships. Before:
two active operators and two sessions. After: two revoked and banned operators,
no active sessions, refresh tokens or authentication identities. The exact
Supabase migration version is recorded. No other user or organisation was
changed. The real application demo must use separate isolated accounts.

## Targeted catalogue audit

2 of 18 feature groups had all sampled required catalogue
objects present. This is a presence/RLS check, not a behavioral or provider pass.

| Feature                      | Migration      | Objects | Result     |
| ---------------------------- | -------------- | ------- | ---------- |
| omniqora-evidence            | 20261004013000 | 0/4     | Incomplete |
| dishbee-runtime              | 20261004071500 | 0/5     | Incomplete |
| dishbee-owner-setup          | 20261004200500 | 0/2     | Incomplete |
| omniqora-locations           | 20261005082000 | 0/1     | Incomplete |
| safe-method-review           | 20261015223000 | 0/2     | Incomplete |
| ingredient-change-review     | 20261015232000 | 0/2     | Incomplete |
| batch-traceability           | 20261016010000 | 0/4     | Incomplete |
| dishbee-batch-reconciliation | 20261016020000 | 0/4     | Incomplete |
| recall-history               | 20261127193000 | 0/2     | Incomplete |
| corrective-action-transition | 20261201120000 | 2/2     | Present    |
| franchise-workspaces         | 20261202220000 | 0/5     | Incomplete |
| food-hygiene-register        | 20261202221000 | 0/3     | Incomplete |
| cleaning-site-boundary       | 20261202233000 | 2/3     | Incomplete |
| qualification-reminders      | 20261202234000 | 0/1     | Incomplete |
| stock-ledger                 | 20261203151000 | 1/3     | Incomplete |
| goods-in-posting             | 20261203224000 | 1/2     | Incomplete |
| purchase-order-association   | 20261204202000 | 0/2     | Incomplete |
| training-private-media       | 20261205194452 | 1/1     | Present    |

Run `scripts/audit-production-schema.sql` as a read-only query in the actual
Lovable Cloud database. It returns only schema metadata and no customer rows.

## Safe deployment order

1. Obtain a confirmed recoverable backup and a schema export from Lovable.
2. Compare definitions, grants, policies and data constraints with the green
   fresh-database CI baseline. Classify each migration as present, partial or
   absent; check dependencies and later replacements.
3. Use Lovable's supported tracked migration mechanism for the reviewed changes.
   Prioritise security/permission guards, franchise/workspace selection, cleaning,
   qualifications, stock ledger, receipt posting and purchase-order links in
   dependency order. Do not seed fictional businesses into production.
4. Re-run the catalogue audit, then real authenticated and physical device
   acceptance. Confirm the actual hosted commit and Edge Function deployment.
5. Provision a separate isolated training backend before activating the full
   demo route. Use test provider credentials, not production payment secrets.

The protected direct Supabase deployment workflow defaults to verify-only,
requires the explicit direct-supabase database-manager setting, rejects remote-only
versions and gaps before writes, and never uses include-all. Lovable Cloud is not
a direct Supabase deployment target. A contiguous ledger alone cannot establish
that the schema matches; independent schema and operational verification remains
mandatory.

## Reconciliation checkpoint — 11 December 2026

The read-only Lovable audit at main 0a678af0 still finds 52 remote migration
versions against 118 source files: 48 matches, 70 unrecorded source versions
and four remote-only versions (20260803173722, 20260803173815, 20260815193555,
20260815224903). The 18 sampled feature groups have not advanced: 2 complete,
16 incomplete. There are no recorded heartbeats for the four required dispatch
jobs. These observations are catalogue and ledger evidence, not permission to
replay or repair history. The live production migration journal remains the
release blocker; use the supported Lovable tracked migration mechanism.

Prioritise the remaining partial cleaning and stock permission boundaries
and receipt posting, then franchise workspaces, qualifications, safe-method
and ingredient reviews, traceability/recall and the Dishbee/Omniqora bridges.
Assess dependencies and later replacements before approving each migration.
The same-project practice simulation needs no additional database project.
Independent full application acceptance remains separate.

## Reconciliation checkpoint — 12 December 2026

After the readiness PR was merged, a fresh read-only managed database query
returned 52 recorded migration versions, 2 of 18 complete catalogue groups
and no rows in `public.service_job_heartbeats`. The expanded catalogue query
was executed successfully in the same project. All missing sampled objects
were absent, rather than present with disabled RLS or an incompatible type.
No business rows, secrets, function bodies or migration SQL statements were
retrieved. The provider's latest commit matched the readiness merge commit;
that is not proof that the public host or Edge Functions serve that revision.

The audit now includes individual object diagnostics, absent objects,
security/type mismatches, anonymous SELECT/EXECUTE grants and table policy
counts. A grant is a review signal, not proof of data exposure. Zero policies
can be intentional for service-only storage. Review definitions, grants and
behaviour before asserting readiness.

### Repeatable offline reconciliation

In the existing managed project, export the result arrays (not the response
envelopes) of these two read-only queries as JSON:

- `SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;`
- The entire updated `scripts/audit-production-schema.sql` query.

Run from the repository root using the exact source revision being assessed:

```sh
node scripts/managed-reconciliation-evidence.mjs ledger.json audit.json
```

The command compares versions against the actual local migration filenames and
checks every required catalogue group and object against the SQL's requirements.
Malformed, duplicate, missing or contradictory evidence fails closed. A valid
report with drift exits nonzero and lists unmatched versions, absent objects,
security/type mismatches and anonymous grants requiring review. Even a clean
report explicitly does not establish production readiness. The command never
connects to a database or generates migration repair SQL.

Keep the raw exports private; neither the checker nor the audit requires
customer data, provider credentials or service-role secrets. Use the existing
managed migration mechanism and verified backup. No new production project,
direct DDL or manual Drizzle journal edits are authorised by this report.
