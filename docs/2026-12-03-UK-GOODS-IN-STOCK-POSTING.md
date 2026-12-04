# UK reviewed goods-in to stock posting

## Workflow

Open the accepted receipt in the goods-in register, select Review stock posting, choose the matching stock item and confirm the physical goods are suitable and have not already been included in a count. The inventory item must have the exact product name, matching unit and matching supplier where the supplier is set.

Only fully accepted receipts recorded after the migration can be reviewed. Existing receipt rows remain ineligible; offline records uploaded after migration still need the same explicit uncounted-goods confirmation. The delivery note, lot, quantity and acceptance evidence must be present. Expired use-by dates, rejected or partial receipts, and incompatible stock items are excluded. There is no implicit unit conversion or allocation of partial quantities.

The server locks the receipt and reviewed stock row, checks selected-kitchen receiving permission, compares the reviewed balance and update timestamp, and increments stock. The existing ledger trigger records one source-specific receipt movement instead of an additional generic adjustment. Unique source and documented supplier/note/lot/product/unit identity prevent repeated posting; multiple physical records sharing that identity require manual reconciliation. Retries of a confirmed source return its original movement. The displayed posting balance is historical, not necessarily the current balance.

## Rollout and limits

Deploy the stock adjustment migration before the new goods-in stock posting migration. Before the new schema is deployed, the web receiving register remains usable and the posting panel reports that posting is unavailable. Do not bulk-post legacy receipts, infer inventory from accepted receipts, or treat a receipt as a signed physical stocktake. The workflow requires human review and does not claim a complete FIFO/FEFO lot balance, supplier invoice match or native offline stock posting.

Run the fresh database pgTAP suite and full production checks, review the linked UK migration ledger, and verify with an authorised kitchen account before production acceptance. No live database change is made by committing the migration.
