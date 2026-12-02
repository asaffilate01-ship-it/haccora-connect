# Cleaning kitchen permission boundary

This forward migration applies the first database-level branch restriction to cleaning schedules and completion evidence.

- Company owners and managers retain company-wide oversight in their active workspace. Chefs and staff are limited to their membership's assigned kitchen, plus shared cleaning instructions. A client-selected profile location cannot expand those rights.
- Inspector reads require an existing valid cleaning-scope grant. Unassigned completion records are not included in inspector grants.
- Authenticated completion inserts require an active kitchen and active source task in the same company and either that kitchen or the shared-method catalogue. The attributed actor must match the session; the task area must match the source. Issues and recleaning require a note of at least ten characters.
- Schedule updates cannot change company, kitchen, creator or identity; retire instead of delete. Existing completion history is not rewritten.
- Old queued records referring to renamed or retired tasks may be rejected and must be reviewed, not silently discarded. Deploy compatible web/native clients, and test offline recovery.

This change covers cleaning only. Region-specific manager access, other operational tables, storage, exports and privileged service RPCs require separate policy and acceptance work. Test fixtures use two companies and multiple kitchens; fresh database and hosted role tests must pass before production rollout. No live database or real staff changes are made by the commit.
