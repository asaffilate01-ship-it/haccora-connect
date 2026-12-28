# UK release review · 28 December 2026

## Hosted read-only findings

Baseline fba6dcd4. The managed project reported 114 public ordinary tables, RLS enabled on all 114, and 275 public policies. Ten tables had no policies, including private service-only stores. Preserve default denial and review intended grants individually. These counts cannot prove isolation.

The hosted ledger has 52 versions. Of 119 baseline migration filenames, 48 match a version. Four hosted versions have no same-number file. The remaining 71 local versions are candidates for investigation. A different version can encode equivalent SQL.

Only 4 of the original 28 groups of required columns were present. These were cleaning tasks, cleaning evidence, corrective actions and training media. The revised review checks 30 groups. Purchase lines raise the present count to 5. The proposed request ledger is absent. No job heartbeat rows were present. The catalogue did not contain stock_site_access, purchase_order_site_permission, post_waste_to_stock, get_my_dishbee_runtime, get_asset_workspace or ingest_dishbee_trace_order.

Run `node scripts/uk-schema-check.mjs` under Node 24 to print the read-only SQL for the checked-out version. Run the statement only in the verified UK workspace. It reads schema metadata, migration numbers and the count of heartbeat rows. No provider credentials or business records are needed.

## Release sequence

1. Retain a restorable snapshot. Compare actual definitions, including grants, function search paths, policy expressions and existing triggers. Reconcile renamed migrations individually. Do not mark the ledger based on filenames alone.
2. Rehearse the managed stock and equipment dependencies first on a disposable copy. Review the existing scripts in scripts/managed-repairs. Confirm kitchen access and the receipt migration before itemised orders. The proposed migration stops if its permission dependency is absent.
3. Run the fresh database workflow and the itemised purchasing pgTAP test. Repeat with separate organisations, revoked permissions, simultaneous requests and connection loss. Check rows in the register before abandoning an uncertain save. In-memory request IDs survive a retry on the same screen only.
4. Use a synthetic approved supplier. Verify one draft with multiple lines, a rounded GBP total and no external send. A missing certificate date still requires manual supplier review. The legacy total_eur and unit_price_eur columns contain GBP in this UK workflow. Existing headers, posted receipts, stock and payments are preserved.
5. Confirm visibility by role and premises on web, Android and iOS. Test large text, narrow phones, tablets, switching sites, an interrupted save, the offline queue and rejected sign-offs. The new draft requires connectivity.
6. Use a synthetic Dishbee order with a mapped site. Test duplicate, unknown and reversed events before any consumption or customer notification. Restore operational jobs and verify fresh heartbeats before relying on reminders.
7. Verify the trial endpoint on a test workspace. Grant access only after owner approval. Check the public pages, printer output, keyboard flow and mobile forms before publication.

## Unmatched versions

Hosted-only versions are 20260803173722, 20260803173815, 20260815193555, 20260815224903.

The following baseline files lack an exact version match. This list is a comparison, never an installation script.

- `20260718185158_cc1cb693-7c43-4826-bfaf-531c31d1b3f6.sql`
- `20260718204520_a26decee-280e-4d2f-9236-2ee2c6082f50.sql`
- `20260718213234_a1a94c61-8223-4bcf-b4d1-552003170aab.sql`
- `20260718224706_e745a174-911a-419a-a1d5-6d89a0dc37c5.sql`
- `20260718225852_0f450ea8-af76-4a48-b990-284c737ad111.sql`
- `20260719192932_59ee9840-1266-469e-97fc-7bf73cc4ca12.sql`
- `20260719195040_e9812e34-e04c-46e8-84ab-ee1395af74e1.sql`
- `20260719201558_e23276cb-255c-4603-9a37-015b13e70eba.sql`
- `20260719205016_c090bd18-96b4-4f8a-b4d9-6ff97bc5eecd.sql`
- `20260719205116_9954340d-3279-419a-b0b1-576e4cbf1d46.sql`
- `20260721093949_069bb861-788c-415b-8210-502210a0423e.sql`
- `20260721183007_74562981-1660-463e-a417-12f46df66736.sql`
- `20260721183113_c5b6e571-d329-4d39-bb7f-8eb8124c91cf.sql`
- `20260801090000_production_tenancy_security.sql`
- `20260802090000_v2_security_privacy_launch.sql`
- `20260802100000_v2_operations_control.sql`
- `20260802103319_63102a85-216e-4527-ab82-2f9dc19862bb.sql`
- `20260802120000_v2_commercial_reconciliation.sql`
- `20260803160000_uk_compliance_foundation.sql`
- `20260803190000_uk_daily_compliance.sql`
- `20260803210000_uk_runtime_defaults.sql`
- `20260805223000_uk_local_authority_profiles.sql`
- `20260806001000_multichannel_compliance_reminders.sql`
- `20260806002000_compact_workspace_preference.sql`
- `20260806003000_uk_training_certificate_management.sql`
- `20260806004000_staff_induction_acknowledgements.sql`
- `20260806005000_uk_fitness_to_work_reporting.sql`
- `20260806006000_uk_goods_in_acceptance.sql`
- `20260806007000_persistent_cleaning_schedules.sql`
- `20260806008000_qr_asset_history.sql`
- `20260807010000_uk_english_alert_cleanup.sql`
- `20260807110000_asset_check_schedules_and_rls.sql`
- `20260807190000_platform_operator_and_demo_role_access.sql`
- `20260808170000_restore_tenant_billing_and_platform_policy.sql`
- `20260808190000_native_evidence_and_push_hardening.sql`
- `20260809120000_production_job_heartbeats.sql`
- `20260809150000_saas_control_plane_and_asset_scan_evidence.sql`
- `20260809213000_fix_platform_temperature_timestamp.sql`
- `20260809230000_platform_step_up_security.sql`
- `20260814210000_restore_authenticated_rls_helper_execution.sql`
- `20260815193000_contact_enquiry_pipeline.sql`
- `20260816030000_support_case_operations.sql`
- `20260828090000_restore_tenant_temperature_alerts.sql`
- `20260828120000_approval_only_tenant_access.sql`
- `20260828150000_dokuvera_evidence_bridge.sql`
- `20260830150000_allow_preference_cleanup.sql`
- `20260915100000_business_service_requests.sql`
- `20260927090000_shared_core_tenant_setup.sql`
- `20261004013000_omniqora_platform_bridge.sql`
- `20261004071500_dishbee_compliance_runtime.sql`
- `20261004200500_dishbee_runtime_owner_setup.sql`
- `20261005082000_omniqora_location_links.sql`
- `20261015211500_dishbee_gbp_compliance_evidence.sql`
- `20261015223000_safe_method_review_evidence.sql`
- `20261015232000_ingredient_change_approval.sql`
- `20261016010000_batch_sale_recall_traceability.sql`
- `20261016020000_dishbee_order_reconciliation.sql`
- `20261125121500_restrict_safe_method_templates_read.sql`
- `20261127190000_governed_ai_business_services.sql`
- `20261127192000_guard_direct_ingredient_spec_updates.sql`
- `20261127193000_audited_recall_transitions.sql`
- `20261201120000_corrective_action_permissions.sql`
- `20261202220000_franchise_network.sql`
- `20261202221000_food_hygiene_qualifications.sql`
- `20261202233000_cleaning_kitchen_permissions.sql`
- `20261202234000_food_hygiene_reminders.sql`
- `20261203151000_stock_adjustment_ledger.sql`
- `20261203224000_goods_in_stock_posting.sql`
- `20261204202000_purchase_order_receipt_links.sql`
- `20261205160000_shared_training_sandbox.sql`
- `20261217170000_reviewed_waste_stock_posting.sql`

## Remaining work

Supplier onboarding and self-service, dispatch, substitutions, invoice matching and credits remain separate from creating drafts. Multi-site comparison, full native parity, live hardware, commercial account activation, AI execution, automatic ingredient consumption, provider commissioning, store signing and device acceptance are open. The marketing prompts run within one page session. No pixel, customer audience, ad spend, business listing, calendar subscription or email sequence is activated.

## Trial email commissioning

Deploy the trial preferences migration and compatible notification worker together after approval. Keep HACCORA_TRIAL_TIPS_ENABLED off until a synthetic inbox test passes. Confirm an approved trial, verified email, active membership, email notifications and optional enrolment. The worker checks eligibility again after claiming each job. Opt-out, role loss, stale consent, expiry and account closure suppress dispatch. An existing heartbeat is required for operational confidence. The calendar remains independent of the email worker.
