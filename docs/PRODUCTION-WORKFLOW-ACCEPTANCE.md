# Production workflow acceptance

A successful build, mock browser test or rendered screen does not demonstrate an
operational hosted workflow. The protected production release gate now derives
an inventory from the checked-out release's tenant/platform web routes, native
iOS/Android screens, Edge Functions and explicit cross-module/provider journeys.

Generate the exact inventory for the release:

```bash
node scripts/verify-launch-acceptance.mjs --list-workflows
```

Add an entry to the private acceptance record's workflowEvidence map for each
inventory ID. Record status passed, the exact inventory mode, completedAt (ISO
8601, within 30 days) and a private evidenceRef pointing to actual test output.
The enclosing release SHA and deployed HTTPS URL must match. Use designated
production acceptance accounts and synthetic records. Never send real payments,
recalls or supplier messages as a test. For payment tests retain verified provider
test-mode evidence and production configuration verification. For iOS and Android,
use signed builds on physical devices. For web and API routes, demonstrate
authorised persisted actions, retrieval, permission denial and error recovery
where applicable, not simply navigation.

A missing, blocked, stale or wrong-surface result prevents the verified production
release record. It does not prove any test has been run; the authorised reviewers
must review the referenced evidence and confirm its exact release identity.
Do not put customer data, credentials or private evidence links in the repository.
Only the required and passed counts are included in the redacted release summary.

The inventory includes integrations that require actual contracts, credentials
or devices. Until those are activated and verified, do not claim complete
production feature parity. The release gate does not bypass existing CI, privacy,
security, restore, specialist or signed-build acceptance requirements.
