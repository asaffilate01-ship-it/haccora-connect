# UK waste and food-cost review

## Scope

The waste register reviews a selected kitchen over 7, 30 or 90 UK calendar days, using exact-count paged reads and a maximum of 10,000 visible records. The review fails closed on incomplete or malformed evidence. Period summaries are independent of the search and reason filters used for the paginated record list.

Quantities are grouped by their recorded unit without combining unlike units or inferring a conversion. The monetary summary includes only explicitly GBP-tagged costs; missing, legacy and other-currency costs are counted separately. Recorded zero cost is distinguished from an unknown cost. These are staff-entered amounts, not audited invoices. No target, savings, emissions or food-cost percentage is invented.

New entries require a positive decimal quantity, a recorded unit and an explicit reason. Other reasons require a note. The web client supplies the selected organisation, kitchen, actor and a stable record ID, checks the returned data and recovers an uncertain save using the same ID and payload during the mounted form session.

## Workflow and limitations

The register links to permitted stock and use-by screens, but does not deduct stock. A waste observation, including plate waste or preparation trim, is not necessarily a raw ingredient inventory movement. Do not infer a stock item from a free-text label, deduct historical records or allow a repeated client write to post a second movement. Future governed posting needs an explicit unit-compatible item mapping, reason, actor and atomic balance and source-specific movement, with duplicate prevention.

No new database schema, policy grants, live deployment, device integration or native offline waste capture is included. Existing RLS still governs access; the selected-kitchen application filter is not a replacement for a database-enforced site boundary. Legacy unassigned records are excluded from the selected-site register. Existing malformed records may make a period unavailable until reviewed.

## Competitive acceptance targets

- Winnow's published waste solutions emphasize reason, cost, weight, site comparison and production planning: https://www.winnowsolutions.com/solutions
- FoodDocs describes mobile batch scanning and recipe-linked preparation records: https://www.fooddocs.com/knowledge/how-to-complete-a-traceability-log
- Trail describes site and area comparisons, linked corrective actions and offline daily tasks: https://trailapp.com/for/multi-site/

Follow-on priorities are transactional waste posting, native capture and reviewed offline synchronization, physical lot depletion and batch scanning, production planning from verified sales, and region-scoped multi-site reporting. Validate live migration rollout, authenticated phone/tablet/desktop workflows, network loss and account switching before declaring production readiness.
