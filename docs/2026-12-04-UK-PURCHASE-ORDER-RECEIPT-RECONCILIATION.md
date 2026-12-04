# UK purchase order receipt reconciliation

## Scope

The purchase register reads only the selected kitchen, with stable pagination, explicit status filtering and exact returned counts. The open, due and overdue indicators refer to the current page. Header amounts are recorded GBP order values (using the existing legacy total_eur field), not invoice spend. New drafts are header-only; their line count starts at zero. Creating a draft does not create order lines or transmit a supplier order.

The record-sent action requires purchase approval permission, explicit confirmation of external dispatch and a compare-and-set update against the reviewed draft timestamp. Historical partial, received and rejected statuses remain unchanged and are labelled as recorded, not newly verified fulfilment. The former blind status advance and delete controls are removed.

## Receipt review

Open an order's Review panel to see the recorded itemised lines and any difference from the declared line count. Review the delivery note against the purchase order, search for its exact reference and matching supplier, select a goods-in record, and explicitly confirm the association.

The new database function validates the active selected kitchen, receiving role and effective permission, order and receipt scope, supplier, receipt identity and chronology. One receipt can be associated with only one purchase order. Retrying the same association returns the original record. Accepted, partial and rejected receipt evidence may be associated; the association itself neither changes the order status nor updates stock or approves an invoice. No historical links are fabricated. If an association is wrong, retain the evidence and escalate for manual review; a governed correction workflow is not yet implemented.

The read-only review is limited to 100 recorded lines and 100 associations per order, and exact note searches to 50 receipt records. Larger or incomplete responses are reported as unavailable instead of silently truncated.

## Database and rollout

Migration 20261204202000_purchase_order_receipt_links.sql depends on the stock site-access helper from the prior inventory migration. It preserves existing statuses and order records. Ordinary authenticated clients may create scoped drafts and record the draft-to-sent transition with appropriate permission; they may not directly advance partial/received/rejected states or delete order headers. Line mutations remain limited to draft orders and approved selected kitchens. Existing inspectors retain applicable location-specific traceability reads. Review integration compatibility before deployment; approved line allocation and governed cancellation/rejection/closure remain future work.

No live schema change, invoice approval, supplier notification or inventory posting is performed by this release. Apply the forward migrations to the UK environment through the approved production deployment workflow after database tests and authenticated acceptance.
