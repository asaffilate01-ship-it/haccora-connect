# Reviewed waste-to-stock posting (P4 inventory)

This increment adds a separately reviewed stock deduction after waste capture on desktop, responsive web/PWA, tablet and the native waste screen. Recording waste still does not change stock. An authorised stock-receiving owner, manager or chef must explicitly confirm that the physical waste has not already been deducted.

- New evidence is eligible for review only; all existing waste evidence stays historical and is never automatically deducted. No unit conversion, supplier mapping, cost inference or retrospective posting.
- Review is scoped to the current active tenant and selected kitchen. Only exact product and unit matches are shown, with current quantities, item identity and supplier context. A candidate with insufficient stock cannot be selected.
- A server transaction locks the source and item, checks the reviewed quantities and timestamp, deducts once and writes the signed source-linked balance evidence. Retries return the same movement; a competing item, a stale balance, an ambiguous source or insufficient stock fails closed. Source edits after posting are blocked. Receipt and manual-adjustment behaviour are preserved.
- No RPC or schema is assumed to be deployed: if the review fails, capture and review of waste evidence remain available; posting is disabled. A failed/uncertain response demands a refreshed review before retrying.
- Staff may record waste; they cannot post. Browser and native share the evidence verification contract. Native uses online-only posting and live session/workspace verification.

## Release gates and remaining work

The migration is forward-only and must not be applied directly to the Lovable-managed live database. Confirm a recoverable backup and reconcile the remote migration ledger and missing prerequisites before any approved tracked migration run. No historical IDs, duplicates or source records are deleted. Run the complete pgTAP suite, receipt and generic stock ledger regressions, tenant isolation checks, web/native builds and live restricted smoke tests after reconciliation. No production execution or provider activation is implied by a source merge.

Still outstanding: reviewed usage/recipe and site transfer transactions, a governed stocktake/reversal process, supplier onboarding/commerce parity, production scheduler heartbeat, external connector credentials and verified partner delivery, native device acceptance, search indexing and customer/supplier acquisition measurement. These are separate release gates rather than automatically completed by this increment.
