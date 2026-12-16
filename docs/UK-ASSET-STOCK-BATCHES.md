# UK asset product-linked batch evidence

Managed repair candidate — **not installed in production by this PR**.

## Workflow

- In an asset workspace, choose an existing expected stock assignment, not a free-text product.
- Enter a real recorded lot, quantity in the catalogued unit, and expiry date. The batch records the product ID and an immutable product/unit snapshot.
- A request ID makes an identical retry safe. A different request for the same product, asset, lot and expiry conflicts rather than silently duplicating or merging evidence.
- The expiry record and placement link are created in the same transaction. Removing placement preserves historical association.
- The web and native forms only enable writes following positive scoped capability confirmation; absence of the managed functions is an unavailable state, not permission to fall back to a write.
- Batch evidence is **not kitchen stock posting**, a receiving transaction, transfer, available-quantity calculation, waste or a food-safety decision. No deduction or addition is performed. Existing expiry entries are not inferred or backfilled by name.

## Release gate

Apply the reviewed managed stock and asset workspace dependencies first through the tracked deployment process. Review existing RLS, schema drift, retention and backups before deploying the candidate. The disposable database acceptance tests use synthetic tenants and must pass, along with all relevant web and mobile checks. Confirm the deployed RPCs and tenant constraints before enabling usage. Never apply the acceptance fixture to production.
