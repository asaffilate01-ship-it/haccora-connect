# UK daily kitchen review and food temperature evidence

Source guidance: FSA Safer Food Better Business opening/closing checks and MyHACCP prerequisites. Site-specific approved controls still determine applicability and frequency.

- Replace optimistic, cross-site routine check toggles with selected-premises UK-day review attestations. Each recorded review includes notes, actor, timestamp and deterministic idempotency key. Legacy routine rows remain retained and are not counted as new reviews.
- Add opening, service and closing prompts with role-filtered links into actual operational registers. Attestations do not automatically establish that source measurements, cleaning tasks or HACCP checks passed. Unresolved risks still require corrective action.
- Extend manual temperature evidence to named food/batch/device and cooking, reheating, cooling and delivery readings with site-approved minimum/maximum criteria and method/time evidence. Existing fixed storage targets are guidance, not statutory universal limits. Scope read/write and confirm persistence.
- Keep the existing database and temperature alert triggers; no production data mutation or new dependency. The routine list is not yet a versioned site-specific template generator, and the new review does not automatically reconcile source registers or gate diary sign-off.
- Cleaning schedules, HACCP plans, allergen/PPDS records, delivery and recall registers, calibration, staff health, diary, inspections and native quick log already have persistent paths. Full authenticated opening-to-close, multi-branch role isolation, source-linked routine validation, physical probes and native acceptance remain release gates.

