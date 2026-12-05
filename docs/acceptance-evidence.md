# Authenticated launch acceptance

Haccora has two protected, repeatable acceptance paths beyond source CI. Neither path stores passwords, Stripe keys or provider tokens in the repository.

## Staging role persistence

Run **Protected staging rehearsal** in `apply-and-test` mode. After the forward migrations and demo seed, the workflow signs in as every tenant role and proves:

- create, sign out, sign back in and reload;
- update, sign out, sign back in and reload;
- delete and observe the deletion;
- cross-tenant writes are rejected;
- the platform owner cannot bypass tenant RLS.

The harness uses `user_experience_preferences`, restores any row that existed before the run and is hard-blocked unless the exact demo Supabase URL is allow-listed. Its redacted evidence is `demo-role-persistence.txt` inside the staging artifact.

For the supplied production test identities, run **Production test-account persistence**. Configure the seven `ROLE_ACCEPTANCE_*_EMAIL` repository variables and the `ROLE_ACCEPTANCE_PASSWORD` repository secret. The production path uses only the publishable key and each user's authenticated session; it never receives a service-role key. It is additionally guarded by the exact Supabase URL and the designated-test-account confirmation.

## Production authenticated dashboards

Run **Production authenticated dashboards** after the current release and forward migrations are deployed. It signs into all nine designated accounts (platform owner, platform support, platform auditor, tenant owner, manager, chef, staff, inspector and isolation owner) through the real browser login form on desktop, tablet and phone. A failed account no longer skips the other roles. The protected workflow requires the additional `ROLE_ACCEPTANCE_PLATFORM_SUPPORT_EMAIL` and `ROLE_ACCEPTANCE_PLATFORM_AUDITOR_EMAIL` variables. Optional private `ROLE_ACCEPTANCE_PLATFORM_OWNER_PASSWORD`, `ROLE_ACCEPTANCE_PLATFORM_SUPPORT_PASSWORD`, `ROLE_ACCEPTANCE_PLATFORM_AUDITOR_PASSWORD` and `ROLE_ACCEPTANCE_OWNER_PASSWORD` secrets override the shared acceptance password for those accounts. Existing configured credentials are not changed by this workflow. The production workflow verifies the application origin’s release against the selected commit before signing in. The workflow verifies the expected dashboard and tenant label, owner-only billing access, forbidden-route redirects, absence of browser/runtime errors, WCAG A/AA automation and horizontal overflow. Platform tests check role-specific commercial and administration visibility and customer-section navigation. Tenant journeys also verify scoped temperature records, inspector read-only access, waste analysis, and enabled stock and receiving capture controls where permitted. These journeys do not submit records or invoke model reviews. The production artifact contains the tested revision, project, test title, retry number, duration and outcome. Production role tests disable traces, screenshots and video.

## Lovable Stripe lifecycle

Stripe remains hosted by Lovable. GitHub does not receive the live Stripe API key, webhook signing secret or Lovable private API key.

For the controlled payment acceptance tenant:

1. Trigger or observe the real event in Stripe/Lovable.
2. Run **Lovable Stripe lifecycle acceptance** with the tenant UUID and the expected state: `healthy`, `past_due`, `restricted` or `recovered`.
3. Retain the generated `payment-lifecycle-state.json` artifact with the matching Lovable/Stripe delivery evidence.

Repository configuration required by the workflow:

- variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `ROLE_ACCEPTANCE_OWNER_EMAIL`, `ROLE_ACCEPTANCE_PLATFORM_OWNER_EMAIL`;
- secret: `ROLE_ACCEPTANCE_PASSWORD`.

The verifier does not mutate subscription, service or credit-control state. It authenticates the tenant owner and platform operator, then checks the provider-derived subscription, tenant service state, credit-control case and notification stage. The platform query creates its normal audit event. The workflow does not simulate or forge a Stripe webhook, and it does not prove Resend/push delivery; those provider delivery logs are separate launch evidence.

## Hosted demo module navigation

The protected staging rehearsal now requires a signed-in browser journey with the provisioned demo roles. It also walks every owner navigation destination on desktop, mobile and tablet viewports. The separate authenticated and owner-module gates must both pass before the evidence manifest marks the web pilot ready. The route tour is read-only; it checks routing, visible content, account scope, viewport overflow and JavaScript runtime exceptions. It does not prove every form mutation, external provider, physical device or business-specific food-safety decision. Retain the existing persistence, RLS and provider acceptance evidence as well.

## Private demo access and operational review

Use the [Haccora UK application sign-in](https://app.haccora.co.uk/login). The default identity mapping in `scripts/demo-client-config.mjs` is:

| Role             | Default test email           | Entry route     |
| ---------------- | ---------------------------- | --------------- |
| Platform owner   | saas-owner@example.test      | /platform       |
| Platform support | saas-support@example.test    | /platform       |
| Platform auditor | saas-auditor@example.test    | /platform       |
| Tenant owner     | tenant-admin@example.test    | /app            |
| Location manager | manager@example.test         | /app            |
| Chef             | chef@example.test            | /app            |
| Staff            | staff@example.test           | /app            |
| Inspector        | inspector@example.test       | /app/inspection |
| Isolation owner  | isolation-owner@example.test | /app            |

The demo domain and tenant-owner email can be overridden in private demo configuration. These are identity definitions, not proof that the accounts exist in the deployed authentication project. The seeded inspector grant has a 30-day validity window; review access expiry before assuming a login or evidence screen is broken. Never publish passwords, session tokens, service keys, or a privileged universal demo login. Platform operators must be restricted to a verified designated test environment and their governed writes require MFA. Do not run demo seeding against production.

For the live application, configure designated test identities and the corresponding private secrets in the protected production environment and manually dispatch **Production authenticated dashboards** against the deployed main revision. It runs nine accounts on each of three viewports (27 independent role journeys). This is browser acceptance, not a native device test. The protected report excludes passwords, session state, screenshots, traces, and raw browser errors. For actual record mutations, use only an isolated authorised demo workspace and existing guarded persistence checks.

Record the observed outcome separately for each role and environment: sign-in, tenant label, permitted and forbidden destinations, loaded evidence, capture controls, mobile/tablet layout, reload persistence, device/provider connectivity. A source build or a successful route visit does not prove a save, upload, model result, hardware reading or external delivery.
