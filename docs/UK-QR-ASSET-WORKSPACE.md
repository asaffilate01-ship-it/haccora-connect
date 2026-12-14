# QR asset operating workspace

This revision makes an existing Haccora asset QR the entry point for opening and closing checks, expected inventory targets, recorded expiry batches, and cleaning methods. The web/PWA, tablet, desktop and native views use the same response-validation contract. Native owners and managers can also register additional equipment and storage areas. Web QR printing remains unchanged.

## Data and safety boundaries

- Expected stock links to the existing stock product ID; target quantity is not the kitchen balance.
- Recorded contents link an existing expiry batch to one asset. Creating a batch from the asset creates the normal expiry register row and assignment together. It does not increase stock balances. Split lots need distinct source records; unassigned stock is not assumed to be in a fridge.
- Creating a cleaning method from the asset creates a genuine site cleaning task and assignment together. Existing completion capture remains in the cleaning register; shared site-wide methods must be configured at a specific premises before assignment.
- Opening and closing require a recent camera scan attributable to the same signed-in user and asset, an explicit observed result, and a recorded temperature for cold storage. Manual tokens can open the asset but do not satisfy this camera-check contract. Failures require recorded corrective action. Each daily phase has its own latest server-confirmed event; one scan cannot satisfy both phases.
- A camera scan is identification evidence, not independent proof of physical presence or food safety. Staff must verify actual conditions and apply the approved site limits. No inferred stock quantity, expiry, compliance certification or AI sign-off.
- The review SQL is outside automatic migrations. It requires an approved tracked managed migration, matching dependencies and backup. A dedicated isolated CI job applies it to a disposable full source replay and runs pgTAP with fictional tenants; that does not establish managed production readiness.

## Competitive and open-source inspiration

- [FoodDocs equipment setup](https://www.fooddocs.com/knowledge/how-to-create/add-equipment): equipment-linked tasks and room organisation. Haccora extends the same idea to asset-linked inventory and native creation.
- [Grocy](https://grocy.info/) and its [stock location history](https://grocy.info/changelog): separate product, location and lot-level quantities and dates. Do not duplicate Haccora's site stock balance.
- [ZXing browser](https://github.com/zxing-js/browser): retain the installed web scanner and native Expo camera rather than introducing another scanner library.
- [ScanBin](https://github.com/Sc00tz/Inventory-Management): storage QR identity and location-based browsing. No code or assets copied.
- [MCP security](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/SECURITY.md) and [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/MCP_Security_Cheat_Sheet.html): future Omniqora tools should expose bounded read-only asset evidence through server-enforced access control. Evaluate OpenAI, Claude and Gemini for source-grounded draft exceptions using fictional data; no model may record a pass, invent a count/date or approve a safety outcome.

Further scope: separate verified physical stocktake observations and variance/transfer transactions, approved asset-specific check limits and templates, alert scheduling, barcode/label OCR with user confirmation, offline capture with explicit pending states, printer and real-device acceptance, and managed release. No provider activation, production DDL, AI calls or new paid dependencies.
