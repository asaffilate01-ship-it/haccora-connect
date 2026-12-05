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

## Protected operational exercise

Choose exercise in the protected training provisioning workflow after provisioning
and verification. It authenticates the actual owner, staff, inspector and another
business owner before writing. New fictional acceptance records exercise draft
purchase order creation, marking sent, accepted goods-in, receipt association,
stock posting, duplicate-retry protection, persisted balance, inspector reads
and cross-tenant/inspector mutation denial. These are real Supabase RLS and RPC
operations on the allowlisted isolated project, not mocked API responses.
The separate acceptance records are retained as audit evidence, and the learner
fixtures remain unposted.
