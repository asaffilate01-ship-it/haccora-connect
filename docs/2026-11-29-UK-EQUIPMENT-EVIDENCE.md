# UK equipment evidence — P5/P7

- Protect web and native scan registration against overlapping QR callbacks. Capture the client time at recognition rather than after the GPS permission flow. Server timestamps remain authoritative.
- Make sharing device GPS an explicit optional choice, off by default. Existing server permissions and audit events remain unchanged.
- Use UK operational time with an explicit time zone on both detail screens. Missing GPS accuracy is unavailable, not zero metres. Device coordinates are supporting evidence only.
- Describe the 250-row history as a recent sample, not the complete audit history.
- Require current-head production checks, RLS, CodeQL and browser acceptance, plus physical Android/iOS testing of GPS denial, repeat scans, camera permissions and offline behaviour.

No new dependencies, schema migrations or production data writes. This tranche does not implement video/audio capture, complete evidence pagination, server-side scan idempotency or location attestation.
