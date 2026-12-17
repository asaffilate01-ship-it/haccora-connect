# UK operations and growth — 17 December 2026

This is the first implementation increment of the competitor-led P0–P12
roadmap, not a claim that all product phases or live connections are complete.

## Source implementation and evidence

- **P0:** read-only managed UK catalogue sampled on 17 December. The four
  sampled Dishbee/asset workspace/stock capability families remain absent,
  including `stock_site_access`, `get_my_dishbee_runtime`,
  `configure_my_dishbee_runtime`, `get_asset_workspace`,
  `get_asset_stock_batches`, `get_asset_inventory_observations` and
  `get_asset_manual_stock_capability`. The stock movement balance evidence
  columns were absent, and the service job heartbeat count was zero. These
  are observations, not a fresh complete migration ledger. The existing
  tracked repair and configuration runbooks remain authoritative.
- **P1–P2:** web/PWA daily checks are explicitly scoped to the selected
  organisation and premises, with bounded paging, UK-time completion counts,
  inspector read-only controls, exact returned-row checks and stable in-memory
  creation request identity. Only the original recorder can mark their pending
  check complete because the existing record has no separate completion actor.
  A failed acknowledgement does not become a successful check. Native adds
  category selection, an online pending-check review, and existing secure queued
  capture for new completed checks. Quick log is explicitly scope- and
  service-gated; web exposes waste capture. Today flags older pending records.
  Native prioritises corrective action before new routine capture.
- **P3:** product-linked expiry records support search, assigned/historical
  filtering and expiry-first ordering on web and native. Recorded quantities and
  dates are not proof of current physical contents or stock balances. Missing
  managed RPCs remain unavailable, not empty or safe.
- **P4–P5:** governed procurement, supplier specification and waste review
  entrypoints are now linked to their operational pages. They submit only the
  already supported organisation summary after confirmation. Transactional
  waste/usage/transfer posting, supplier self-service and specification change
  processing require further implementation and deployed database acceptance.
- **P6:** owner/manager partner pilot worksheet derives selected-premises
  mapping status from the existing Dishbee runtime read. It covers Café 1,
  Dulcis, MealDeck and Dishbee and does not infer brand identity, partner
  activation or verified deliveries. Existing Dishbee setup requires explicit
  confirmation and rechecks the complete runtime snapshot. It does not create
  a new integration provider, change credentials or activate partners.
- **P7:** equipment review entrypoint and expiry workflow improvements are
  included. Physical devices, label printers, sensor pairing and hardware
  telemetry are not tested by this increment.
- **P8:** UK-day and exception visibility changes help inspection preparation;
  multi-site reports, inspector access and exports still need hosted acceptance.
- **P9:** fixed supplier, purchasing, waste and equipment review drafts keep
  source limitations explicit and use the existing Omniqora review pathway.
  No new model, MCP server, provider credentials, remote inference calls or
  autonomous writes were introduced.
- **P10:** source and regression validation; native export and browser CI must
  pass before release. Real device and store acceptance remain external gates.
- **P11:** 12 unique public solution pages with canonical metadata, sitemap links,
  linked operational guides and blank CSV review worksheets. Uses the repository
  canonical domain `haccora.co.uk`; no domain switch, Search Console verification,
  search-volume claims, ad spend or lead outreach. The existing `/home` product
  tour is distinct from `/` and remains self-canonical.
- **P12:** pilot review worksheets support owners preparing an authorised
  acceptance test. No commercial activation, supplier invitations, claim of
  completed partner mapping or change to Café 1's separate website.

## Release and commercial gates

1. Review the exact production migration ledger and recoverable backup.
   Install the managed repair candidates only via the authorised tracked
   process, in dependency order, against validated definitions. Do not replay
   old history or mark versions applied without matching definitions.
2. Provide the existing matching dispatch secret in the protected runtime and
   GitHub Actions and the documented production URL variable. Never publish a
   secret to the repository. Verify all heartbeats and the exact deployed SHA.
3. Test cross-tenant restrictions and two fictitious sites; test pending
   completion, asset batches, receipt posting, approval and queue recovery.
4. Map the actual Dishbee tenant/premises and verify sender and receiver
   acknowledgement with authorised test events before a pilot is marked active.
   Do not share diner, payment, jury, judge or unrelated supplier KYC information.
5. Confirm legal/trading details and pricing copy with the owner. Preserve
   existing entitlements and prices. The proposed Dulcis supplier package is
   not an activated billing plan.
6. Confirm the canonical domain, submit its sitemap in Search Console, check
   protected pages and measure qualified enquiries and pilot activation.
   Publish case studies only after actual acceptance and permission; PA outreach
   should use an approved CRM and opt-out controls, not engineering access.

No production DDL, historic migration replay, provider activation, billing
change or live event replay is included by this source revision.

Native Metro imports evidence helpers from `mobile/lib`; the matching web helpers live in `shared`. The parity regression test prevents behavioural drift without expanding Metro's workspace boundary.
