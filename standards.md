# Standards

Each rule closes a failure we have paid for before. They are short so they are kept.

## Correctness

1. **Reason before building.** Before a task, read what it touches. Never assume a file, field or function exists:
   open it.
2. **Exact numbers.** Money is integer kobo from the data to the formatter. No floats, no rounding, no `toFixed` on
   money, no `Number` division. The one formatter is `src/lib/money.ts`.
3. **Facts in, figures out.** Services compute every figure from facts on each call. Nothing derived is stored,
   cached or typed in. The model only quotes figures.
4. **Source-data honesty.** Never fill a missing fact with a guess or a default that looks real. If it is missing,
   say so.
5. **Similar is not the same.** Gross sales, net sales, gross profit, net profit and cash collected are different
   things (`domain/ontology.md`). Never merge two concepts to save code.

## Boundaries

6. **The business comes from the session only.** Never from the question, the model or a parameter. Every service
   takes a `Scope`. No code path reads one business's facts while serving another.
7. **Validate at the boundary.** Every request body and every tool input passes a Zod schema before anything runs.
8. **The UI mirrors the server.** If the server rejects something, the UI prevents it first (empty or too-long
   questions, confirming without permission). The server still checks.
9. **A prompt is not a guard.** Scope and permission are enforced in code; the system prompt only explains them.
10. **Guard every change.** Confirming a draft checks its current state, the person's permission and branch, then
    records. Every refusal says exactly what went wrong and what to do.

## Code

11. **Lint is part of the build.** `eslint-config-next` 16 includes the React Compiler rules: keep `Date.now()` and
    other impure calls out of component bodies (put them in server functions), and read `localStorage` in an effect
    with one commented `eslint-disable-next-line react-hooks/set-state-in-effect` (it can only run after hydration).
12. **Strict TypeScript.** No `any` (if unavoidable, a comment says why), no unused code, no `@ts-ignore`.
13. **One module, one concern.** Dependencies flow `app → components`, `app/api → server`, `iva → services → data`.
    Services never call the model. Server code is never imported by a client component (`import "server-only"`).
14. **Delete what is not needed.** No commented-out code, no debug files, no unused exports.
15. **Errors in plain words.** Every message a person can see says what happened and what to do. Never
    "Internal server error", never a stack trace in the browser.
16. **Audit what matters.** Every question and every draft action writes an audit entry: who, when, which business
    and scope, what, the outcome.

## Tests

17. **Assert exact values.** `toBe(124850000)`, never `toBeGreaterThan(0)`. Fuzzy assertions hide the bugs they were
    written to catch.
18. **Test the flow end to end.** Unit tests are not enough: the conversation test runs the real loop, tools and
    services with only the model scripted; the browser test runs the built app.
19. **Done means observed.** A passing build is not a working feature. Run it and see the result.

## Text people read

20. **No long dash** (—) in any text a person sees: UI, answers, errors. Use a comma, a colon or brackets. Code
    comments are exempt.
21. **Never call it AI on screen.** It is "Iva". Not "AI assistant", not "chatbot", not "powered by".
22. **Naira as `₦1,248,500`.** Kobo only when not zero (`₦12.50`). Dates as tools give them
    (`2026-12-12`); the header shows today as `Saturday, 12 December 2026`.
23. **"Branch" only when there are branches.** A one-branch business never sees the word.
