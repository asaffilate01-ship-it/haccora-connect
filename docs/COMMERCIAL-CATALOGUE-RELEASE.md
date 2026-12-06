# Commercial catalogue release

Essentials replaces Food Cart in presentation; the stable database and Stripe
lookup code remains solo. A legacy essential subscription is displayed as
Essentials but is not automatically rewritten. Group replaces Small Group.

| Package    | Current price (pence) | Planned standard (pence) | Status                           |
| ---------- | --------------------: | -----------------------: | -------------------------------- |
| Essentials |                   999 |                      999 | Existing checkout                |
| Complete   |                  2499 |                     2999 | Founding offer; standard pending |
| Group      |                  5999 |                     7999 | Founding offer; standard pending |
| Franchise  |                 14999 |                    14999 | Inactive catalogue / quote only  |
| Enterprise |               Bespoke |                  Bespoke | Reviewed contract                |

The original offer is still the only self-service checkout catalogue. No
automatic transition, founding eligibility expiry or repricing is implemented.
Do not raise existing provider prices or amend an existing contract without a
reviewed rate and explicit commercial agreement. Complete and Group advertise
their actual technical seat ceilings (1,000 and 5,000) rather than claiming
unlimited users while those caps remain enforced.

The data-only script scripts/reconcile-commercial-catalogue.sql aligns catalogue
names and the Essentials seven-seat allowance, and reserves an inactive franchise
catalogue row. It does not update subscriptions, financial state, providers,
entitlements or the managed schema journal. Review and verify each target
environment before execution. The legacy essential contract needs owner and
platform review; it must not be silently changed.

Before activating standard or franchise pricing, configure verified provider
prices, transactional checkout and billing-event reconciliation, plan capacity
updates, network-wide licensing, contract rules, tax and cancellation terms.
Run protected test-mode payment acceptance and exact hosted release acceptance.
