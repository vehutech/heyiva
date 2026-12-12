# Architecture

Decisions behind each choice are in `docs/decisions/`. Do not change a decision without saying so and why.

## Stack (exact versions: decision 0001)

| Area | Choice |
|---|---|
| Runtime | Node.js 22, pnpm 10 |
| App | Next.js 16.1.6 (App Router, `src/` directory), React 18.3.1, TypeScript 5.9.3 strict |
| Styling | Tailwind CSS 4.2.1 (`@tailwindcss/postcss` 4.2.1) over `assets/brand/tokens.css` |
| Fonts | `@fontsource-variable/geist`, `/inter`, `/jetbrains-mono` (5.x) |
| Icons | `lucide-react` 0.400.0 |
| Validation | Zod 3.25.76 |
| Database | Neon Postgres through `@neondatabase/serverless` 1.2.2 (HTTP, plain SQL); tests use `@electric-sql/pglite` 0.6.3 (decision 0009) |
| Model | `@anthropic-ai/sdk` 0.133.0, model `claude-opus-5-5` (decision 0003) |
| Voice | Listening: the browser's `SpeechRecognition`. Speaking: Gemini TTS `gemini-3.8-flash-tts` over REST with `fetch` (no SDK), voice `Sulafat` (decision 0008) |
| Tests | Vitest 5.1.2 (unit, service, tool, conversation); `@playwright/test` 1.65.2 (browser) |
| Deploy | Vercel |

No ORM, no auth library, no state library, no component library: decisions 0005 and 0009.

## Layout

```
data/seed.json                    the demo world (read-only, given): loaded into Postgres once, and the answer key's source
db/schema.sql                     the tables, idempotent (decision 0009)
tools/load-seed.ts                applies db/schema.sql and loads data/seed.json into DATABASE_URL, then verifies counts
src/
  app/
    layout.tsx  globals.css       fonts, tokens, Tailwind
    page.tsx                      the Hey Iva screen (redirects to /sign-in without a session)
    sign-in/page.tsx              choose a demo user
    api/session/route.ts          GET who am I · POST { userId } sign in · DELETE sign out
    api/iva/route.ts              POST a question → NDJSON event stream
    api/speak/route.ts            POST { text, signature } → audio/wav of Iva's voice (feature 05)
    api/drafts/[id]/route.ts      POST { action: "confirm" | "discard" }
  components/
    orb/                          the orb (from assets/orb) and useOrb(state)
    Header.tsx, IvaScreen.tsx     the header (logo, business, Working in, person, Sign out) and the screen
    chat/                         Thread, Message, ChatBar, Sources, DraftCard (milestone 2), Examples, WorkingIn
    ui/                           Button, Chip, Card (styled only from tokens)
  server/                         server-only code; never imported by a client component
    data/types.ts                 the types of seed.json (and of the Facts read from Postgres)
    data/db.ts                    the one database client: Neon over HTTP, or PGlite for tests (DATABASE_URL=pglite)
    data/load.ts                  applies the schema and loads a seed into a database (used by tools/load-seed.ts and tests)
    data/store.ts                 one query per call: a business's facts, shaped as Facts; users and branches for sign-in
    session.ts                    signed cookie ⇄ person; resolve the person's business and branches
    scope.ts                      requested branch → branch ids, or the refusal text
    services/                     one file per report: sales, profit, money, customers, suppliers, stock, expenses
    iva/prompt.ts                 the system prompt (verbatim from specs/features/02-conversation.md)
    iva/tools.ts                  tool definitions, Zod inputs, permission + scope checks, refusal texts
    iva/run.ts                    the tool-use loop (manual, streaming)
    iva/events.ts                 re-exports the event types from src/lib/events.ts
    iva/scripted.ts               the scripted model for tests (decision 0007)
    iva/speech.ts                 spokenText(answer), signing it, and the Gemini TTS call (feature 05)
    drafts.ts                     prepare, confirm, discard (in Postgres)
    audit.ts                      audit entries (the audit_log table + one JSON line to the server log)
  lib/
    money.ts                      kobo → "₦1,248,500" (the one formatter)
    dates.ts                      DEMO_TODAY and the periods; holds SEED_DEMO_TODAY = "2026-12-12" as a literal
                                  (a test asserts it equals seed.meta.demoToday; the client must not import the seed)
    events.ts                     IvaEvent, ToolName and DraftView types, shared by server and browser
                                  (server code is never imported by a client component)
tests/
  services.test.ts                every figure for every scope and period = specs/expected-answers.json
  tools.test.ts                   scope, permission and isolation refusals, word for word
  conversation.test.ts            the loop with a scripted model: events, sources, refusals, errors
  e2e/hey-iva.spec.ts             the browser flow (Playwright, scripted model)
```

Dependencies point one way: `app → components`, `app → server` (server pages and routes may read the session and the
store), `server/iva → server/services → server/data`, and `lib/` is shared by all. Client components never import
`server/`. Also in `server/`: `permissions.ts` (role → permissions), `iva/client.ts` (the injected client's type),
`iva/model.ts` (Claude, scripted, or none when there is no key), `iva/errors.ts` (feature 02's sentences). Shared by
server and browser: `lib/events.ts`, `lib/people.ts` (role labels, "All branches").
Services never call the model; tools call services; nothing in `server/` imports from `app/` or `components/`.

## A question, end to end

1. The browser posts `{ question, history, workingIn }` to `/api/iva`. `history` is at most the last 3 exchanges,
   as plain text.
2. The route reads the session cookie (`server/session.ts`). No valid session: 401
   `Sign in to ask Iva a question.`. The person's business, role and branches come from the session only.
3. The route validates the body with Zod (question 1 to 1,000 characters; `workingIn` one of the person's branch
   names or `all`), then starts the stream.
4. `server/iva/run.ts` sends the system prompt, the tools and the messages to the model, with a first user turn
   giving today's date, the person's name, role, business, working branch and branches (see feature 02).
5. Each tool call: the input is validated with Zod; the branch is resolved against the person's branches; the
   permission is checked; then the service runs with the session's business id. The result (or the refusal) goes
   back to the model. The browser gets a `tool` event (and a `refusal` event if refused).
6. Text streams to the browser as `text` events. At the end, a `sources` event lists the reports used, a `speech`
   event carries the words to say aloud (signed), and `done`. The browser posts the `speech` event to `/api/speak`
   and plays Iva's voice.
7. An audit entry records who asked what, in which scope, which tools ran, the outcome and the tokens.

## The event stream (`application/x-ndjson`, one JSON object per line)

```ts
type IvaEvent =
  | { type: "state"; state: "thinking" | "responding" }
  | { type: "tool"; name: ToolName; label: string }          // label: the report's name, e.g. "Sales report"
  | { type: "refusal"; text: string }                        // a tool was refused (scope or permission)
  | { type: "text"; delta: string }
  | { type: "draft"; draft: DraftView }                      // milestone 2
  | { type: "sources"; sources: { label: string; covers: string }[] }
  | { type: "speech"; text: string; signature: string }        // the answer as spoken; only when Iva wrote text
  | { type: "notice"; kind: "error" | "cut_off" | "refused" | "too_many_steps"; text: string }
  | { type: "done"; status: "answered" | "error" | "cut_off" | "refused" | "too_many_steps" };
```

## Environment variables

| Name | Needed | Meaning |
|---|---|---|
| `ANTHROPIC_API_KEY` | for live answers | The Claude API key. Missing: the stream sends `notice` `Iva is not connected yet: the server has no ANTHROPIC_API_KEY. Add it and restart.` |
| `SESSION_SECRET` | always | At least 32 characters; signs the session cookie. Missing or short: the server refuses to start a session with `SESSION_SECRET must be set to at least 32 characters.` |
| `DEMO_TODAY` | no | The business date. Defaults to `seed.meta.demoToday` (`2026-12-12`). |
| `DATABASE_URL` | always | The Neon connection string (Vercel's Neon integration sets it). `pglite` runs an in-memory database loaded from the seed (browser tests). Missing: pages and routes answer `The records are not connected: the server has no DATABASE_URL. Add it and restart.` |
| `IVA_MODEL` | no | `claude` (default) or `scripted` (tests and offline runs; the screen then shows a "Scripted test mode" chip). |
| `GEMINI_API_KEY` | for Iva's voice | The Gemini API key (Google AI Studio). Missing: answers still stream and show; `/api/speak` answers 503 with `Iva's voice is not connected yet: the server has no GEMINI_API_KEY. Add it and restart.` |
| `IVA_VOICE` | no | The Gemini prebuilt voice. Default `Sulafat` (warm). Others worth trying: `Achernar` (soft), `Vindemiatrix` (gentle). |

`.env.example` lists them; `.env.local` is never committed.

## Deploy

Vercel, framework preset Next.js, Node 22, connected to the GitHub repository: a push to `main` deploys (never the
Vercel CLI). Add Neon from Vercel's Storage tab (it sets `DATABASE_URL`), and set `ANTHROPIC_API_KEY`,
`GEMINI_API_KEY` and `SESSION_SECRET`. Before the first push that needs the database: `pnpm db:load` against that
`DATABASE_URL` (schema, seed, verified counts). Environment variables are read at build time: after changing one,
redeploy.
