# 0003: Claude, with a manual tool loop

**Decision.** `claude-opus-5-5` through `@anthropic-ai/sdk` `client.beta.messages.stream`, adaptive thinking, effort
`low`, server-side fallback (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`), prompt caching on
the system block and at the top level, every tool with `eager_input_streaming: true` and validated with Zod, at most
6 steps. The exact request is in `specs/features/02-conversation.md`.

**Why manual, not the SDK's tool runner.** Every tool call must pass the server's scope and permission checks with
the session's person, emit browser events, and (milestone 2) stop at a draft for a human. A visible loop of ~80
lines makes all of that explicit and testable with a scripted client.

**Why effort low.** Questions are short and the tools do the work; low effort keeps answers fast. Raise it
only if answers miss tools, and say so.

**Consequences.** No `temperature`, no forced `tool_choice`, no `budget_tokens` (rejected by this model). Check
`stop_reason` for `refusal` and `max_tokens` before running tools.
