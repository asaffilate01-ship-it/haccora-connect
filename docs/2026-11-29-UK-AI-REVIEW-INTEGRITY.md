# UK governed AI review integrity — P14

- Require the original requesting actor and current organisation for review status reads and writes. The bridge retains its existing allowed roles and entitlement checks.
- Validate provider run identifiers and statuses against the local database contract. Return success only after the local run registration or status update is confirmed.
- Treat waiting for human review as unresolved. Only show a completed draft when its most recent status is successfully verified; label provider references and partial failures honestly.
- Keep model outputs advisory. No new AI provider, autonomous execution, credentials, migrations, or Lovable AI credits.

Existing reviews that were created by another actor are intentionally no longer retrievable through this endpoint. Historical permission snapshots are not yet stored: a review requested by the same person before a role or site-scope change is not re-evaluated against its original evidence permissions. Validate the real Omniqora runtime's run identifier and status payload, cross-user denial, and review lifecycle in hosted acceptance before publishing the Edge Function. Server-controlled approval and MCP execution remain separate phases.
