# UK stock write readiness guard

The web/PWA stock register now remains readable when the managed stock ledger or the selected kitchen's server-side write permission is unavailable. A role label alone does not unlock item creation, replenishment-target edits or quantity adjustments.

Each refresh requires a strict boolean `true` from `stock_site_access` for the selected organisation and kitchen, plus a bounded, scoped read of the ledger's balance evidence columns. All three write paths recheck these positive markers immediately before submitting a mutation. A failed or malformed result, missing RPC/columns, wrong scope or network error pauses edits without treating it as a stock count. Existing compare-and-set conditions and confirmation checks remain unchanged. Native stock is already read-only.

These checks identify the known missing managed migration markers; they are not independent proof that the trigger and privileges are correctly installed. Production acceptance still requires the tracked managed stock ledger migration, exact schema and privilege verification, and authenticated transaction tests. No production database changes, new credentials or provider activation are included.
