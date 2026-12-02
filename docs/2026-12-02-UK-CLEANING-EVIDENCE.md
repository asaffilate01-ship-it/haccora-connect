# UK cleaning evidence and selected-kitchen recovery

This tranche fixes web and native cleaning views that previously queried all RLS-visible premises and mapped descending completion rows to the oldest result.

- Read active local and organisation-wide methods and complete bounded UK-day completion evidence for the selected kitchen, with explicit tenant filters and stable pagination. A failed or incomplete read is unavailable, not an empty schedule.
- Show the newest recorded outcome, including issues and recleaning. A result today is not a statement that every shift or weekly/monthly cleaning obligation is satisfied.
- Validate contact-time configuration and outcome notes; issue and recleaning records require a description. Keep immutable completion records and require confirmed web inserts. Native stores evidence in the existing secure queue, clearly differentiating local saving from server confirmation.
- Refresh after site changes, use focus-aware native reads and suppress overlapping submissions. The currently mounted native screen prevents another completion for a task with an unconfirmed local queue ID.
- Existing RLS, storage and subscription policies remain authoritative. This does not create new branch-only RLS or automatically resolve corrective actions. Legacy generic methods are shared instructions, not shared completions. Device restart recovery and historical-frequency scheduling, branch-level server checks, source-linked sign-off and hosted acceptance remain follow-up work.
