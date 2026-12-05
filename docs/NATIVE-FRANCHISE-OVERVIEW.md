# Native franchise overview

The owner-only Business network screen is reachable from More on iOS and Android.
It uses the existing guarded get_my_business_network RPC, refreshes on focus or
foreground, rejects mismatched workspace data and presents only branch and consented
franchise aggregate counts. Unavailable linked summaries are explicitly partial.
Pending invitation counts do not include invitation codes.

This is not a new membership grant or a franchise licensing entitlement. Management
and workspace switching remain separate work; the web organisation workspace
continues to handle relationship lifecycle. No billing or database schema changes
are included.

Hosted acceptance requires the deployed franchise RPC, an approved HQ owner with
own branches and a linked independent franchisee, an unrelated owner and a staff
identity. On physical iOS and Android verify navigation, refresh, partial/frozen
partner results, role denial, sign-out and revocation. Check the server response
against the web aggregate and confirm no underlying franchisee records are exposed.
