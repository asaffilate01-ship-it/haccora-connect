# Adyen for Platforms acceptance

Adyen and Stripe serve distinct purposes until a reviewed, provider-owned
invoice and settlement model is implemented. Stripe remains the existing SaaS
subscription processor. Do not use a second processor to overwrite Stripe
customer or subscription identifiers.

The protected platform readiness function checks the real Adyen test Balance
Platform Configuration API v2 using separate server-only test credentials.
It returns only connected/unavailable status. The operator dashboard shows
this connection separately from Stripe configuration.

The protected Adyen test platform acceptance workflow additionally uses the
Checkout API v72 to create a non-reusable GBP 1 test hosted payment link,
read back its amount, merchant and reference, and expire it. It never submits
a payment, stores a card or mutates any Haccora subscription. Test credentials
are configured only as protected environment secrets; test account identifiers
are protected variables. No provider URLs or keys appear in the output report.

References:

- https://docs.adyen.com/api-explorer/balanceplatform/2/get/balancePlatforms/%28id%29
- https://docs.adyen.com/unified-commerce/pay-by-link/create-payment-links/api/
- https://docs.adyen.com/platforms/quickstart-guide

Remaining before commercial use: approved merchant and balance platform,
legal-entity verification, capability checks, tenant-bound account holders,
token consent and recurring collection, durable invoice/payment-intent ledger,
authenticated HMAC event processing, idempotent reconciliation, refunds,
chargebacks, split settlement, payouts and signed production acceptance.
Never use the test link as a real subscription checkout. The isolated
application demo and full provider sandbox lifecycle are not activated by
this change.
