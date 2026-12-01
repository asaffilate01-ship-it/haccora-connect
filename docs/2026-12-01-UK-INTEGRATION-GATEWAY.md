# UK integration gateway integrity — P15/P16

Outbound webhook workers now respect the tenant attached to the claimed delivery and never enable a disabled endpoint. Disabled endpoints are not sent test deliveries and previously claimed disabled deliveries are dead-lettered. A delivery is counted only after its status is persisted against the same claimed attempt. Receiver response bodies are not retained; diagnostic codes and HTTP status remain available.

The integration console is scoped to the authenticated workspace, retires stale reads on scope changes, reports failed status reads rather than disconnected/empty state, and exposes the existing server-side disable action. A queued test is distinct from a verified successful delivery.

No new dependency, external AI provider, database migration or production mutation. This is hardening of existing integration infrastructure, not an MCP server or hardware/provider activation. In-flight requests cannot be recalled. Fully atomic delivery claiming, durable recovery of ambiguous remote success, network-level SSRF protection and live endpoint tests remain separate acceptance work.
