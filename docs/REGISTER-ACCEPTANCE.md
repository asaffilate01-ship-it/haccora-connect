# Haccora register and partner acceptance · PR 330

This supersedes the shift review for the capabilities below. No live test events, payment, learner imports or kitchen records were submitted during implementation.

## Before release

1. In the protected production configuration workflow verify the database manager, project identity, release SHA and public origins. Compare hosted migration history with the repository before applying any outstanding changes. Check Service health for schema coverage, RLS, cron heartbeats, webhook and notification dead letters. A disposable database pass covers only the repository schema.
2. In an isolated account select two premises and staff, manager, chef and inspector roles. Use synthetic data. Confirm switching premises retires pending reads. Confirm no identity is inferred from staff or supplier names.
3. Run the native internal candidate workflow on an approved staging URL with EAS signing credentials. Use iOS and Android phones and tablets. Rotate, enlarge text, background and reopen each form. Confirm the keyboard never prevents saving. Test offline and reconnection. These registers require online acknowledgement. Never re-enter an uncertain write until the register is checked.
4. Repeat the production dashboard, payment lifecycle and notification acceptance with authorised accounts and provider test environments. Archive redacted evidence, including skipped cases and actual build identifiers, before store submission.

## Partner gates

- **Dishbee** — In Connected systems select the active site. Check exceptions and compare the event key, target ID and timestamp with the sender. Use the mapped read-only probe and then one authorised synthetic delivery. Exercise wrong tenant, changed payload, replay and uncertain receipt. An unconfirmed write stays for manual reconciliation. Never blindly retry an uncertain projection. Order lines are separate from ingredient consumption.
- **Dulcis** — Deploy integration-admin and integration-dispatch together. Enable only the approved signed-test receiver in Dulcis with a unique supplier endpoint and connection revision. Choose Dulcis Cakes under Add endpoint and enter the matching UUID. Configure the endpoint signing secret privately on the receiver. Queue a signed test, confirm the exact event ID on both sides and compare supplier and revision. A heartbeat or HTTP response alone cannot prove order, batch, ingredient, specification or withdrawal exchange. The matching Dulcis receiver accepts integration.test only. Earlier configurations with operational subscriptions must be disabled and replaced. Empty event arrays match every event in the original database trigger.
- **SkillFinch** — Managers can open the issuer verification page from a 32-character credential code. To turn on the additional RPC check set VITE_SKILLFINCH_PUBLISHABLE_KEY and EXPO_PUBLIC_SKILLFINCH_PUBLISHABLE_KEY to the issuer project's public publishable key at build time. Never use a service key. The request sends only the code. With no key the manual issuer check remains available. Test wrong course, mismatched expiry, revoked, superseded and unavailable certificates. Public verification does not establish learner identity. Confirm identity independently before sign-off. No automated enrolment, background renewal or revocation feed is implied.
- **Omniqora** — Test an enabled and disabled GB tenant and an unavailable provider. Native Connections reads status and actor-scoped review totals. The AI review link opens the governed web workflow. No model call or approval occurs on page load. Verify that stale and wrong-account results do not appear.

## Register tests

Owners, managers and chefs can search recall and lot evidence. Include a business-wide recall and a different-site lot. Compare the published status and check the web traceability register for holds and disposition. Native lists are read-only. Test calibration at the ±1 °C boundary used by the existing web form and verify a failed result requires corrective notes. Confirm one stored row and the expected operator and site.

Owners, managers and staff can review linked shifts. Team members without a linked account stay in the manager schedule. Clock in concurrently on two devices using the same previous clock entry. Verify one successful write using the existing organisation idempotency index. Check that a personal open clock remains visible with more than twenty newer team events. A second clock-out must not overwrite the first. Multiple open entries require a manager review.
