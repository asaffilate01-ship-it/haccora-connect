# UK stock adjustment ledger

## Scope

A stock quantity change made by an authenticated receiving-authorised user now writes its signed adjustment to the existing stock_movements table in the same PostgreSQL transaction, when migration 20261203151000_stock_adjustment_ledger.sql is applied.

New movements record the prior balance, committed balance, unit, actor and server timestamp. Unchanged quantities do not create movements. A failed movement insert rolls back the associated quantity change. Existing stock audit events remain in place.

## Access

- Owners and managers may review their current company, including legacy unassigned items for reconciliation.
- Chefs and staff can read their assigned kitchen only. Writes require an active selected kitchen, owner/manager/chef role and receiving permission; custom roles must retain that permission.
- Clients cannot directly create, update or delete movement history or delete stock items. Existing stock item identity, tenant, kitchen and unit cannot be reassigned through ordinary client updates.
- Existing traceability inspector grants may permit read-only movements for their granted premises, without new stock-item or audit grants.

## Limits and rollout

This migration deliberately does not backfill missing history or automatically match receipts to stock. A generic adjustment is not a signed stocktake, goods-in receipt, waste event or transfer. Historical movements without before/after values remain identifiable as legacy evidence. Trusted maintenance without an authenticated actor retains the existing general audit trail rather than fabricating a user movement.

The existing web stock count uses its current compare-and-set balance update; the new trigger keeps it compatible and adds transaction-level evidence after deployment. The existing audit-history view remains a view of visible audit events, not a proof of the complete ledger or hash chain.

Run the fresh-database/RLS suite and the production checks before deploying the migration to the linked UK project. Verify existing integrations that may write stock_movements directly and reconcile legacy site assignments. Do not deploy this UK migration to Germany. No data is rewritten by the migration. A future accepted-receipt posting workflow needs an explicit reviewed item/lot mapping and a unique source reference in the same transaction as the stock increment; it must not independently append another generic adjustment for the same increment.
