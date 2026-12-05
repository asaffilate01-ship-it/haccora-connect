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
