# UK dashboard scope and evidence accuracy — P18

Base inspected: 8e355703037d40b504bce7652acc1a586113c645.

- Explicitly filter operational aggregates, task lists, staff check updates and alert previews to the current organisation; RLS remains authoritative. Remount the dashboard when actor, organisation, site or role changes. These are organisation-level figures, not a selected-site dashboard.
- Use the full visible daily temperature count as the denominator and include both recognised exception states. Do not describe unclassified readings or an empty register as HACCP approval.
- Confirm rota result completeness and disclose sampled checks. A completed sample is not evidence that all checks were completed.
- Scope real-time subscriptions to the current organisation and use the existing single-flight refresh queue. Pause the live metric interval in a hidden or offline browser.
- Keep existing role dashboards and links; skip operational dashboard fetches and tiles in the inspector view. Add executable mocked query scope and count-integrity regression tests.

No new dependencies, migrations or production mutations. This is an organisation dashboard reliability improvement, not a full multi-site comparison product. The current evidence score still summarises recorded temperatures and sampled checks; time-based overdue heuristics, per-site drill-down, performance measurements, authenticated cross-tenant acceptance and verified deployed release remain follow-up work.
