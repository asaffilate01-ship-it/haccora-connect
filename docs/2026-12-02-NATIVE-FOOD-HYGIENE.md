# Native food hygiene qualification review

The mobile Training screen now reads the owner/manager or self-only qualification projection from the protected food hygiene register RPC. It displays missing, source-review, overdue and upcoming evidence plus separate provider expiry and business refresher dates. It rejects a mismatched organisation, unexpected non-verifier team results and malformed statuses. It does not expose the source selection list.

Existing training history and the active member roster use organisation-scoped, bounded reads. Mobile capture of legacy training records now requires confirmed persistence and no longer automatically marks an entered record as manager verified. Verification and qualification renewal remain in the existing web register. No new schema or permission grant.

This release adds native review and recording of unverified legacy training, not automatic renewal notifications, new accredited course content or shift assignment enforcement. Hosted RPC and physical-device acceptance remain necessary.
