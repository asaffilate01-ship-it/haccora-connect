# Selected-company Stripe billing

Checkout and recovery use the current authenticated owner context and the exact
active membership. Provider customers are matched by company ID, never by email
or a user ID shared across companies. Legacy customers missing company metadata
require support review. Existing subscriptions, negotiated contracts, open
checkout sessions and price/currency mismatches block a new subscription.
An existing open checkout for the same company and plan can be resumed.
Stripe idempotency protects repeated requests within a daily checkout window;
a durable transactional checkout intent is still required before asserting
race-free billing across all retries and day boundaries.

The account recovery screen uses the same Lovable-routed portal. The older
direct Edge billing endpoint requires explicit direct-stripe configuration and
must not run alongside the Lovable gateway. Hosted activation requires verified
credentials, webhook processing and actual payment lifecycle tests. The demo
remains blocked from live payment actions. No price, provider or customer
record was changed by this source change.
