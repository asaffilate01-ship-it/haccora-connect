# UK governed AI review recovery and operational UX direction

## Implemented in this release

The Omniqora bridge gains an authenticated ai_recent action. It returns only metadata for the requesting user's recorded runs in the current active organisation. It reads up to 12 unresolved runs and 12 recently finished runs, with exact group counts, and does not start a new model invocation or return questions, provider credentials or draft output. The existing ai_status action remains responsible for authorising and retrieving an individual run from the governed runtime.

The browser assistant verifies the returned actor and organisation, separates unresolved and finished runs, displays last recorded status rather than live status, and lets staff resume an existing run. The composer is locked while history is unavailable or locally recorded unresolved runs remain. The result appears above the composer, and a desktop review rail becomes a stacked, bounded-list layout on phones and tablets. Existing human-review and data-sharing confirmation remain in place.

This requires the updated Edge Function to be deployed before the new assistant can start a review. The server-side authorization map predates this feature; no new database schema or direct browser grants are added. Input counts from recovered runs are not reconstructed. This does not prove exactly-once provider invocation across concurrent sessions, and a provider run that never reached the local authorization map cannot be recovered here.

## Competitive and open-source references

- FoodDocs: mobile scanning and recipe-linked lot preparation: https://www.fooddocs.com/knowledge/how-to-complete-a-traceability-log
- Winnow: site and portfolio waste trends and production planning: https://www.winnowsolutions.com/solutions
- Trail: offline evidence, exports and task integrations: https://www.trailapp.com/features/
- Radix Primitives: accessible, customisable interface foundations: https://github.com/radix-ui/primitives
- Shopify FlashList: native list recycling and performance patterns: https://github.com/Shopify/flash-list
- Vercel AI SDK: structured tool calls and approval workflows: https://github.com/vercel/ai
- Model Context Protocol TypeScript SDK: typed tool and resource interfaces: https://github.com/modelcontextprotocol/typescript-sdk

These are references, not installed packages or working Haccora integrations.

## Next acceptance gates

1. Verify hosted migrations and actual provider connectivity. Do not infer model availability or RAG retrieval success from entitlement flags.
2. Design typed, read-only evidence tools for selected-kitchen summaries, unresolved checks, lot investigations and verified waste periods. Bind actor, organisation, role, location and source-record identity on the server.
3. Benchmark candidate LLMs against synthetic food-safety evidence and explicit uncertainty cases. Keep raw personal and health data out of prompts by default.
4. Connect MCP resources and tools only after approval, authentication, least-privilege scopes, bounded inputs and outputs, and invocation audit are verified.
5. Treat any suggested stock adjustment, supplier order, recall action or HACCP change as a proposal requiring separate authorised human approval. Never execute a write from model text.
6. Add native review recovery once the updated endpoint is deployed; retain clear online/offline boundaries and do not queue new model requests.
7. Profile long mobile lists before adopting a new dependency. Use Haccora's existing design tokens, accessible primitives, native bottom navigation and tablet split views rather than importing another generic dashboard template.

No live provider call, production data mutation, package installation, or deployment is performed by committing this release.
