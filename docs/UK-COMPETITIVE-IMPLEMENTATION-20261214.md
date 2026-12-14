# UK competitive implementation notes — 14 December 2026

Sources reviewed:
- https://www.fooddocs.com/food-safety-solutions — role-relevant task lists,
  equipment/room grouping, production batch monitoring and cross-site reporting.
- https://www.trailapp.com/ — task-first opening/service/closing, attributed
  shared-device evidence, offline recovery, corrective-action links and site roll-up.
- https://www.navitassafety.com/platform/digital-food-safety — touchscreen
  routines, connected probes, escalation and asset history.
- https://github.com/shadcn-ui/ui — composable accessible design primitives.
- https://github.com/microsoft/playwright-mcp — browser accessibility snapshots.
- https://github.com/modelcontextprotocol/typescript-sdk — typed tool contracts,
  server/client separation and authenticated transports.
- https://github.com/openai/openai-agents-python — guardrails, human approval,
  tool execution and traces.
- https://github.com/langfuse/langfuse — redacted telemetry, evaluations and cost visibility.

## Implementation in this revision

Web/PWA: active company, premises and role remain visible on small screens;
responsive controls wrap instead of hiding the workspace. Native: operational
screen headers include current company and premises with screen-reader context;
public, platform and inactive screens do not receive that banner. Existing role
navigation, bottom tabs and server permission checks remain in place.

AI: the read interface validates provider step numbers, shape, status and bounded
reference lists before displaying a run. Duplicates and malformed steps fail
closed rather than being removed and risking incorrect final-step attribution.
Non-final step payloads are not rendered. Existing allowlisted register links,
human approval and retry/backoff remain. No AI call, MCP server or new dependency
is introduced.

## Follow-on acceptance and build order

- P0: tracked managed repair and two-tenant tests, scheduler heartbeat and exact
  hosted revision. Preserve unknown vs confirmed zero; no marketing claim of
  legal compliance from a dashboard score.
- P1: measure opening/check/record/resolve flows using staff and manager roles
  at 320, 390, 768, 1024 and desktop widths plus real iOS/Android. Prioritise
  current premises, assigned task, exception resolution and linked evidence.
  Verify shared equipment and physical printer/sensor evidence before automation.
- P2: evaluate TypeScript MCP SDK within Omniqora, not a parallel agent gateway.
  Start with scoped, read-only tools, schema validation, rate/cost caps and
  expiring tokens. No arbitrary SQL or service-key passthrough. Model providers
  (OpenAI, Claude, Gemini) require evaluation with synthetic fixtures and
  specialist-reviewed UK evidence. Keep deterministic food safety rules and
  human approval; trace metadata and redacted outcomes only. Playwright MCP is
  a candidate for isolated exploratory QA; existing CI stays authoritative.

No dependency has been installed or competitor design/assets copied. These are
research-led decisions and candidate evaluations, not assertions of live parity.
