# Managed Dishbee foundation candidate — 14 December 2026

The current read-only production catalogue contains none of the four runtime
tables or four related configuration/status routines. Core dependencies
(organisations, locations, memberships, audit tables, auth helpers, role helper,
operator setup guard) were present. The live audit entity identifier is UUID
and the digest function is in the extensions schema. The previous migration
ledger remains unchanged: 52 versions, 2 of 18 sampled feature groups complete,
no service job heartbeat records.

The candidate in `scripts/managed-repairs/dishbee-foundation-review.sql` is a
review artefact, deliberately outside automatic Supabase migrations. It combines
the two exact source foundations in a transaction, refuses partial installations,
uses the observed UUID and qualified crypto function, and adds a final privilege
check. It revokes authenticated access to raw runtime tables and setup functions;
only the scoped read-only status RPC is available initially. No row is seeded,
no token is generated and no integration is connected. The original migrations
and managed history are immutable.

Before any application: obtain a verified backup and provider-supported tracked
migration plan; compare the exact live dependency definitions and grants, audit
chain behaviour and constraints; execute the candidate against a disposable
copy of the pre-repair schema with fictional tenants only. Run the accompanying
acceptance SQL there. A second execution must reject the now-existing objects.
Review the managed schema drift and separately approve a least-privilege
activation path, including paused/revoked states, owner MFA, replay protection,
auth session changes and end-to-end Dishbee event delivery. The review candidate
does not restore order/batch reconciliation or Omniqora.

The read-only catalogue checks were executed on the managed project. SQL DDL
and behavioural acceptance have not been executed there. No claim of deployed
readiness is made. Do not paste this file into the live SQL console or edit the
migration journal to mark the original versions applied.
