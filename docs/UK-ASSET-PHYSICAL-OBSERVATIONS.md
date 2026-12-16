# Physical asset stock observations

Depends on the QR asset workspace in #298. The candidate is outside automatic migrations and uses the same isolated full-source-replay database workflow.

## Implemented increment

- Record a physical count against an assigned product target or one recorded expiry batch. The server derives source identity, premises, actor, recorded reference quantity, unit, expiry and timestamp. A discrepancy or unknown reference requires an explanatory note.
- Preserve the exact historical observation and reference; repeated identical request IDs return the original record. The source stock and expiry balances are not updated. Unlinking an assignment does not erase past observations.
- Web/PWA and native panels offer product and batch search, expiry-ordered active assignments, latest confirmed count, reference at count and variance. Missing counts are explicitly unknown. Target counts and batch counts are not summed.
- Disposable tests cover cross-site and tenant denial, no ledger mutation, notes, idempotency, and immutable historical evidence.

## Research and implementation decisions

[Grocy](https://github.com/grocy/grocy/blob/master/routes.php) separates location inventory and transfer operations. Use that distinction without adopting automatic quantity changes or inferred expiry dates. [GS1 application identifiers](https://ref.gs1.org/ai/) distinguish product identity (01), lot (10), best-before (15), and use-by/expiry (17). Future barcode parsing and OCR should propose those fields separately and require label confirmation; a best-before date must not silently become a use-by date. [OWASP MCP Security](https://cheatsheetseries.owasp.org/cheatsheets/MCP_Security_Cheat_Sheet.html) supports narrow tool access and source-side read-only enforcement. Future Omniqora/OpenAI/Claude/Gemini assistance may summarize observed discrepancies, not invent quantities, dates or approve compliance.

Still required: merge and test the base QR workflow, pass all CI, managed tracked migration application, authenticated device and printer acceptance, approved threshold configuration, reviewed stock transfer and variance-to-ledger reconciliation, OCR and agent evaluation. No provider activation or new AI dependency is included.

## Manual stock entry directly from an asset

The new form supports product name, unit, optional category, explicit expected quantity and an optional actual quantity. A positive actual quantity with a valid recorded expiry creates a normal expiry batch linked to this asset. An actual count without an expiry requires a note and creates an observation, not a fabricated expiry lot. Blank actual quantity remains unknown. Existing products must use the existing-item assignment flow. The new product is registered with zero opening site balance and zero site-wide replenishment target; the asset assignment has its own target. This is not a stock receipt or transfer. The database checks asset management and stock-receive permission, selected premises and duplicate names. New stock setup remains disabled unless a positive capability response is received.

The implementation is based on Grocy's separate product, inventory and transfer operations, existing Haccora source registers and the earlier GS1 identifier research. Future AI may propose product names, units and dates from labels, but all fields require user confirmation and no agent has write access. The third review-only SQL candidate depends on the stock-ledger site helper and the first two asset candidates. Disposable CI tests atomic creation, duplicate rejection, unknown counts, notes and denied roles; hosted schema reconciliation and real-device acceptance remain required.
