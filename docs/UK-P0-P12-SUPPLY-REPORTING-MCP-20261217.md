# Haccora UK — supply, reporting and internal MCP increment

This work follows #307. It adds source functionality without claiming that
managed production schema reconciliation, hosted authenticated acceptance or
partner connections are complete. No production migration, outbound message,
billing or provider activation is part of this source increment.

## Implemented

- **P3/P4:** native inventory cards now support online movement history, with
  one scoped item per review, 30 UK days, checked paging, balance evidence,
  and adjacent visible-record continuity. Missing ledger columns are an
  unavailable state, not zero movements. It does not post new movements.
- **P5:** owner/manager native supplier directory (role-gated direct route,
  workspace search, scoped complete paging, expiry and pending review, date
  ordering, contact details for authorised managers only). Web adds counts
  and review order, filtered CSV (excludes contact fields and notes; protects
  spreadsheet formula prefixes), and a manual supplier evidence request draft.
  New supplier records remain pending, never automatically approved. A pending
  submission retains its exact UUID and submitted fields in memory; retries
  read back and confirm the same immutable request identity.
- **P8:** owner/manager premises evidence comparison on the inspection page,
  active sites only, five sites per review page, scoped count reads, explicit
  unavailable counts, UK calendar period and page-only CSV export. The existing
  inspection PDF remains workspace-wide. The count review is not a compliance
  decision or a transaction snapshot.
- **P9:** internal **stdio** Model Context Protocol prototype, deliberately
  disabled by default. It supports a pinned 2025-11-25 handshake and two fixed
  read-only tools: selected-premises check/temperature counts and visible
  company supplier review counts. It does not accept a tenant identifier,
  dynamic query, arbitrary hostname, write tools, service key or model output
  as an action. Supabase validates the user token; every call re-reads active
  membership, organisation, premises and service state. Exact API counts only,
  no sensitive staff or supplier contact data in tool responses. Local stderr
  diagnostic events do not constitute durable audit evidence.

- **P11/P12:** twelve existing solution landing pages now retain a validated enquiry topic into the existing consent-based contact flow, with explicit supplier and integration enquiry links. No analytics tracker, personal targeting, marketing message or integration activation is introduced.

## Internal MCP setup (not production activation)

The private process can be started by an authorised MCP client with command
`node scripts/mcp/stdio.mjs`, using the repository root as working directory.
Use the following environment keys from a protected user-session provisioning
mechanism, never source control, command-line arguments, screenshots or model
prompts:

- `HACCORA_INTERNAL_MCP_ENABLED`: `true` only during an approved internal pilot.
- `HACCORA_MCP_PUBLISHABLE_KEY`: the exact UK project's publishable key.
- `HACCORA_MCP_ACCESS_TOKEN`: short-lived authenticated user JWT belonging to
  the authorised owner or manager, not a service-role credential.

No listener, HTTP transport, external OAuth client or remote model provider is
installed. The integration deliberately uses the pinned handshake protocol for
initial internal testing; later MCP revisions, client interoperability and
token refresh require separate verification. Only synthetic fetch adapters
are used by regression tests. Before a hosted pilot, arrange user consent,
token provisioning and rotation, quotas, durable actor-bound audit and actual
two-tenant tests; prove the agent's review and approval boundary. Never use
the tool output as automatic HACCP or regulatory certification.

Reference (protocol, not copied interface): [MCP stdio transport](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports),
[tool discovery and calls](https://modelcontextprotocol.io/specification/2025-11-25/server/tools).

## Remaining P0–P12 gates

| Phase | Remaining high-priority work                                                                                                 |
| ----- | ---------------------------------------------------------------------------------------------------------------------------- |
| P0    | Managed migration ledger, backup, exact schema reconciliation and live scheduler configuration.                              |
| P1–P2 | Hosted role acceptance for all users, real shift/offline recovery on devices.                                                |
| P3    | Managed asset workspace, stock batch and observation functions; physical stock verification.                                 |
| P4    | Source-specific transactional waste/usage/transfer posting; purchase-order and receiving reconciliation.                     |
| P5    | Supplier self-service identity, invitation, secure submission, signed specification changes and authorised approval.         |
| P6    | Actual Café 1, Dulcis, MealDeck and Dishbee mappings and authorised signed-event acceptance.                                 |
| P7    | Label/QR printers, sensors, pairing and device health evidence.                                                              |
| P8    | Hosted multi-site report and inspector grant acceptance; investigate scope-aware site PDF expansion.                         |
| P9    | Approved model routing, client compatibility, consent, durable audit, quotas, scoped credentials and approval-bound actions. |
| P10   | Native store/device, hosted auth and deployment verification.                                                                |
| P11   | Confirm canonical domain, Google Search Console ownership and indexing; measure qualified enquiries.                         |
| P12   | Pilot contracts, supplier onboarding and verified partner activation.                                                        |

The currently blocked managed production database is not modified by this
change. The existing migration repair candidates must be reconciled against
actual installed definitions and backup evidence. Do not replay old history
or mark migrations applied to bypass the tracked process.
