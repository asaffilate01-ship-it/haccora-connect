# UK product and integration readiness review — 2026-12-01

Base inspected: 0ceb01e9afd23806b7f120c58908fe93b331b718. The repository contains 799 tracked files, 88 web route components, 35 native screen components and 21 Edge Function entry points. Counts describe source, not a completed live acceptance test.

## Competitive and engineering benchmarks

- [FoodDocs](https://www.fooddocs.com/): multi-location monitoring, AI review, HACCP planning, traceability; Haccora must prove comparable end-to-end inspection and recall workflows.
- [Trail](https://www.trailapp.com/use-cases/): daily task simplicity, mobile controls, corrective prompts, attributed evidence. Prioritise one next action, clear retries, accessible inputs and accurate sync state.
- [Navitas Safety](https://www.navitassafety.com/): connected instruments; require real probe, gateway and alert tests.
- [SafetyCulture](https://safetyculture.com/): inspections, issue follow-up and enterprise analysis; benchmark multi-site drill-down and reporting.

Use the [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk), [OpenAI Agents SDK](https://github.com/openai/openai-agents-js), [Claude tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works) and [Gemini API](https://ai.google.dev/gemini-api/docs) as engineering references. Do not install another SDK simply to duplicate the existing Omniqora bridge. Validate a pinned compatible SDK, model/provider/version, cost cap, tool allowlist, authorization, input/output schemas, tenant isolation, trace redaction and human review in synthetic fixtures. Only then expose read-only domain tools. Write actions need separately authorised, idempotent and audited approvals. No model can approve allergens, critical limits, recalls, or official compliance.

## Implementation and acceptance

| Workstream                     | Existing connection                                          | Required evidence                                                                                       |
| ------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Daily operations, roles and UI | Web, native, Supabase RLS, task records                      | Authenticated mobile, laptop, tablet and large desktop journeys; keyboard and screen reader checks      |
| UK compliance                  | Safe methods, HACCP, PPDS drafts, training, supplier records | Four-nation/sector specialist review, physical label approval and training renewal history              |
| Evidence                       | Private documents and imported Dokuvera media                | Hosted malware controls, direct capture, full PDF/attachment export, physical cameras and GPS           |
| Traceability                   | Batch, recall and Dishbee projection code                    | End-to-end supplier change and controlled withdrawal drill                                              |
| AI                             | Omniqora governed reviews and evidence links                 | Actual configured model/provider verification, evals, authorization snapshots, cost and latency metrics |
| MCP                            | Design reference only                                        | Read-only scoped tools and OAuth/transport acceptance before connecting external clients                |
| Devices                        | Sensor ingestion and QR checks                               | Physical probe/printer acceptance, duplicate events and outage recovery                                 |
| Mobile                         | Secure queue and account recovery                            | Same-user multi-organisation isolation; physical offline/reconnect and secure storage recovery          |
| Platform                       | Admin roles, billing, notifications, scheduled jobs          | Hosted payment/notification checks, scheduler secrets, release SHA, independent security/backup test    |

GitHub issues #41, #56, #57 and #58 remain open; this review does not close them. The live health endpoint could not be independently verified. Do not claim production readiness from a matching Lovable editor revision. No new model or external service is activated.

## This tranche: offline evidence scope (P17)

Keep queued records for the originating actor and organisation; only expose metadata for the active organisation. Before each server upload, check current server workspace, active membership and service, eligible role, and recheck account. A conflicting, frozen, revoked or unavailable workspace retains evidence for recovery. Other organisations' evidence is not discarded. Offline capture remains possible; cached context is not live authorization. RLS remains authoritative, including during in-flight workspace changes. Dashboard queue count is organisation-wide, not per site.

The index commit is the local save boundary. Cleanup errors after a committed index do not tell users to re-enter saved evidence. Orphaned secure items may still require recovery/retention handling. No schema, production data or dependency changes. No hosted or physical-device test was run by this patch; CI and device acceptance remain required.

## UX and performance gates

- Desktop: exception-first overview, site switch, clear groups, searchable modules and direct record links.
- Tablet: large shift actions and selected-site identity.
- Mobile: native bottom navigation, quick evidence capture, one next action and transparent sync status.
- Measure request counts, p50/p95 latency, bundle and startup size, route transitions, offline queue timing and accessibility against existing baselines. Do not substitute estimated speed claims for actual measurements.
