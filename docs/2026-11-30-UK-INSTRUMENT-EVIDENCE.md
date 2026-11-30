# UK instrument evidence integrity — P13

Calibration entry requires both actual decimal readings, selected premises and confirmed persistence. Failed checks require corrective-action notes. Method selection no longer carries the ice bath reference into unrelated methods. Display sample coverage and unavailable records distinctly; retain the existing one-degree tolerance with an instrument-specification caveat.

Sensor ingestion reads the originally persisted event before creating the temperature projection. Reject conflicting event ID reuse with HTTP 409; matching retries use the stored reading, capture time and location. Existing device authentication, idempotency keys and server temperature triggers remain in place.

No new dependencies or migrations. This is not atomic ingestion across tables, server-side calibration validation, printer pairing or a verified physical probe integration. The hosted database, actual device retries and hardware require acceptance testing.
