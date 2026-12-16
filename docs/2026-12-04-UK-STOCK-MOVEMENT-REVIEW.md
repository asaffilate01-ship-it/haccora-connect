# UK stock movement register and recorded balance review

The stock workspace now has a read-only movement register. Select a kitchen, choose a seven-, thirty- or ninety-day UK calendar period, and optionally filter by stock item or movement type. Counts cover visible matching records; page-level receipt and legacy counts are explicitly labelled. Quantities in different units are never totalled.

A movement with recorded balances must reconcile its signed delta in hundredths. Older movement rows with no balance or unit snapshot remain identifiable as legacy evidence rather than being assigned a fabricated balance. Receipt details are fetched in a single scoped batch for the visible page only when the role can access goods-in. The source must agree on the original receipt identity, scope, accepted status, quantity and unit before its note and batch are displayed.

When an item is selected, the current item and latest visible movement across all periods are read separately. The result compares recorded balances only; a match is not evidence of complete movement history, a physical stock count or a signed stocktake. Differences, changed units, missing movements and legacy snapshots are separate outcomes. Refresh and investigate before making corrections.

The register uses the existing stock movement policies and columns introduced by migration 20261203151000. The receipt details refer to the transaction from migration 20261203224000. No new schema, write permission or production deployment is included. Missing schema or read errors produce an unavailable state, not zero movements. Hosted migration deployment and authenticated browser acceptance remain separate release gates.

## Visible movement continuity

With one stock item and all movement types selected, the register also compares each adjacent visible movement on the current page. It uses exact recorded hundredths and units, without conversion. It separates matching balance pairs, differences, and non-comparable pairs (legacy snapshots, different units or ambiguous timestamps). The newer row identifies the older visible movement where review is needed.

This is bounded page-level evidence, not a complete ledger audit, reconciliation across page boundaries, waste attribution or proof of a physical discrepancy. Filtered types are excluded because intermediate movements may be missing. No movements or stock balances are changed.
