# Real application supply-chain demo

The existing protected training seed now adds real supplier records, an unsent
draft and a fictional sent purchase order with its line, accepted goods-in
evidence, an unposted zero-balance stock item, versioned ingredient records
and actual recipe-ingredient relationships in every seeded operational site.

Use the real application Purchasing, Goods-in, Stock and PPDS screens. Associate
the receipt with the order and review stock posting using the actual guarded
database workflows. The fixture deliberately does not post stock or allocate a
receipt, send a supplier message, or generate an approved label. The user must
complete the appropriate authorised real workflow. The provisioner preserves
existing records using deterministic IDs and conflict-ignore inserts. The new
business remains blank. Repeat provisioning does not reset completed workflows.

The protected verify mode checks the actual owner-visible operational fixtures.
Model tests verify the relationships but cannot replace a real isolated-project
provisioning run and authenticated browser/device acceptance.
