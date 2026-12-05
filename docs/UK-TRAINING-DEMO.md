# Isolated UK training demonstration

This is a provisioning candidate, not proof of a hosted demo. The existing operational application and its real role permissions are reused.

## Protected setup

- Create a dedicated, disposable Supabase project containing no real customer data. Apply all existing migrations. Use a reserved .test identity domain, disable external email, SMS, real billing and other real-world side effects.
- Configure the private demo environment and run the existing `demo:seed` once. The original protected platform credentials remain separate.
- Set `DEMO_TRAINING_CONFIRM=HACCORA_ISOLATED_TRAINING_ONLY`, the actual production project ref in `DEMO_PRODUCTION_PROJECT_REF`, and a separate private 16+ character `DEMO_TRAINING_CODE`.
- Run `npm run demo:training`. This creates five fictional business scenarios, a separate franchise partner, real memberships and inspector grants, and operational fixtures. It verifies each login through the publishable client. Provisioning is not transactional; rerun after correcting a partial failure. Existing operational fixtures are not overwritten.
- Configure the isolated web deployment with the original demo origin/backend guard and `VITE_DEMO_TRAINING_ENABLED=true`. Share the private code only with a controlled cohort. Users select a business and role, and re-enter the same code on switching. Never use a production project or expose operator credentials.
- To add a business, set the private `DEMO_TRAINING_NEW_BUSINESS` value and rerun provisioning, then enable `VITE_DEMO_TRAINING_CUSTOM=true` on the isolated host. This provides an empty sixth scenario for onboarding with five real roles. The current implementation is operator-run, not self-service in the browser. A per-session provisioner is the next phase.
- Enable `VITE_TRAINING_DEMO_READY=true` on the marketing site only after the isolated host at demo.haccora.co.uk is deployed and accepted. It is off by default.

## Acceptance and limitations

The code is shared within a private training cohort, so records are shared within that cohort. Independent sessions, automatic expiry/reset, code redemption/rate limiting, native scenario selection, browser-based additional business creation and single-entry role switching are not implemented. Existing platform MFA and permission checks must never be bypassed. Validate browser flows on phone, tablet and desktop, inspector write denial, selected-premises boundaries, actual evidence uploads, PDF export, test-only integrations, trial limits, and all other module journeys before advertising a full demonstration. Test-only providers or clearly labelled unavailable states are required for live integrations; do not fabricate provider success.

## Same Lovable application, distinct backend

The exact HTTPS host `demo.haccora.co.uk` selects the independent training project. Supply `VITE_DEMO_SUPABASE_URL`, `VITE_DEMO_SUPABASE_PUBLISHABLE_KEY` (new publishable key only), the **actual production** `VITE_DEMO_PRODUCTION_PROJECT_REF`, `VITE_DEMO_EMAIL_DOMAIN` ending in .test, and `VITE_DEMO_TRAINING_ENABLED=true`. The existing production URL must resolve to the declared production ref; missing, invalid or equal project references return an unavailable state. Runtime public settings are supported when not inlined at build time. Never copy a production service credential. The training host redirects its root to /login and is not cacheable or indexable. Real Stripe and same-host server functions/API operations are unavailable on the training host; direct calls to the dedicated Supabase project still require its own deployed RLS, functions and test-only or disabled providers. The host guard is not an authorization grant. Test hosted behavior before enabling the marketing CTA.
