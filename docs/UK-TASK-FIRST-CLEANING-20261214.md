# Task-first cleaning and governed intelligence — 14 December 2026

## Product evidence and decisions

- [Food Alert / Alert65](https://www.foodalert.com/software/alert65/) advertises incident follow-up, supporting evidence, multi-site visibility and offline access. Haccora should shorten the journey from a cleaning exception to the original task and corrective procedure.
- [TanStack DB offline transactions](https://github.com/TanStack/db/blob/main/docs/guides/offline-transactions.md) uses a durable outbox with server-recognised idempotency keys. Retain the existing native queue and assess acknowledged, uncertain and conflicting web writes before adopting another persistence engine.
- [OWASP MCP Security](https://cheatsheetseries.owasp.org/cheatsheets/MCP_Security_Cheat_Sheet.html) and the [MCP tool annotation discussion](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/blog/content/posts/2026-03-16-tool-annotations.md) reinforce that metadata is not an access-control boundary. Enforce read-only permissions at the data source, verify scope and token audience, pin reviewed tool definitions and test denied writes.
- [Promptfoo agent evaluation guidance](https://github.com/promptfoo/promptfoo/blob/main/site/docs/guides/evaluate-coding-agents.md) recommends isolated evaluation with mock services and restricted tools. Evaluate OpenAI, Claude and Gemini using fictional evidence, adversarial inputs, source attribution, permission denials, and human-review gates before new provider activation.

## Implemented

The native and web cleaning views now use identical pure task-review helpers. They preserve the existing evidence filters, offer local search by area, approved method, chemical or frequency, and put reported exceptions, invalid evidence and pending confirmation before missing and positive results. The overview remains based on all loaded active methods, not filtered search results. No task due date, corrective-action closure or compliance conclusion is inferred. Existing server permissions and native offline queue remain unchanged.

## Next acceptance

Exercise kitchen staff and managers on phone, tablet and desktop, including screen reader, keyboard and long search terms. Verify the managed cleaning boundary independently. Extend the same exception-first pattern to incident follow-up and supplier specification review only after verifying their underlying persisted evidence. Use the existing Omniqora bridge for governed agent evaluations; no new AI dependency, external tool grant or provider activation is included.
