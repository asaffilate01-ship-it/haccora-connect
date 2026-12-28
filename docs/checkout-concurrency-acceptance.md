# Checkout switching after PR #319

Synthetic acceptance on 28 December 2026 against the UK application at `329499a`.

## What the owner sees

- Selecting the same plan resumes the current unpaid checkout.
- Selecting a different plan requests confirmation in the billing panel. The confirmation applies only to the unpaid session the server identified. A competing switch, conflicting create or stale confirmation asks the owner to check billing again.
- Returning to a tab checks the displayed session without creating a customer or starting or expiring a checkout. A timeout after 45 seconds releases the tab's queue. The server may still finish the request. No replacement is automatically retried.
- A completed checkout, including one still processing, blocks creation during subscription sync. A historical completion can be followed by another checkout only when its subscription is confirmed ended and the existing owner, contract and subscription checks allow it.

## Reproduce

Run from the repository root with Node 22.18+ or 24 and project dependencies installed.

```sh
node --test --test-timeout=10000 tests/checkout*.test.mjs tests/commercial-plans.test.mjs tests/lovable-payments-hardening.test.mjs tests/tenant-approval-billing-lifecycle.test.mjs tests/tenant-billing-boundary.test.mjs
node tests/checkout-browser.mjs
```

The standalone browser check needs esbuild, playwright-core and Chromium. If needed, install the test tools in a disposable checkout with `npm install --no-save --package-lock=false esbuild@0.25.12 playwright-core@1.66.1` and set `CHROMIUM_PATH` to the Chromium executable. The check intercepts page requests locally. No environment file or account credentials are needed.

## Observations

The original four checkout tests passed on the merge commit. Ten of the first eleven additional cases failed there, including stale secrets, payment completion before sync and unconfirmed replacement.

The revised branch passed 33 targeted Node tests, including 17 concurrency and recovery tests. Chromium 143 passed all five browser scenarios in three consecutive runs.

| Browser scenario                                                                | Expected result                                                                                        |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Two desktop tabs choose Complete while an isolated mobile context chooses Group | Three overlapping create attempts use one key. Both tabs share the same checkout. The phone can retry. |
| A tab switches to Essentials before the phone confirms Group                    | Stale consent cannot close Essentials. A focus event removes the old form.                             |
| The phone loses the response after switching                                    | Checking again resumes Group without an additional create.                                             |
| A tab receives no response until after timeout and a competing switch           | The queue recovers and the late secret stays discarded.                                                |
| Payment completes before subscription sync                                      | The returning phone and desktop both stop. The number of create attempts stays unchanged.              |

The browser runs the billing route, checkout component, catalogue and server handler. Authentication, database responses, Stripe and the embedded card form are simulated. The handler tests also cover ownership and customer changes, mismatched prices, multiple open sessions, interrupted writes, expiry races and conflicting or replayed keys.

## Limits

The shared provider key and Stripe's open-session expiry semantics coordinate writers. There is no distributed database lock. A session can change after the final read. Returning tabs recheck on focus, visibility or page restoration. A tab that stays visible relies on Stripe to reject an expired session.

This evidence excludes physical devices, full application builds, hosted checkout, real webhooks and payment settlement. Before release, verify provider responses and webhook reconciliation in an authorised sandbox and run the repository quality and native release checks. No database changes are required.
