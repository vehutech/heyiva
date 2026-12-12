# Testing

Tests are how this build proves itself. They run with no network and no API key: the database is PGlite (real
Postgres in-process) built from `db/schema.sql` and loaded from `data/seed.json` by the same loader as production
(decision 0009). Vitest loads it once per test file (`tests/setup.ts`).

| Command | What it runs |
|---|---|
| `pnpm test` | Vitest: `tests/services.test.ts`, `tests/tools.test.ts`, `tests/conversation.test.ts` |
| `pnpm exec playwright install chromium` | once per machine, before the first `pnpm test:e2e` |
| `pnpm test:e2e` | Playwright: `tests/e2e/hey-iva.spec.ts` against `pnpm build && pnpm start` with `IVA_MODEL=scripted`, `SESSION_SECRET` set to a fixed 32+ character test value, `DATABASE_URL=pglite`, port 3100 |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | `eslint .` with the `eslint-config-next` flat config (Next 16 has no `next lint`) |
| `pnpm check` | typecheck, lint, test, in that order |

## Service tests (`tests/services.test.ts`)

For each business key (`adaeze`, `bola`), each scope key in `specs/expected-answers.json` (`all` and each branch id),
and each period (`today`, `thisMonth`, `lastMonth`): call the service and compare **every** figure to the JSON, to the
kobo, with `toBe` / `toEqual` (never `toBeGreaterThan`, never `toBeCloseTo`). Also: moneyToday, customersToday,
suppliersToday, stockNow (each product's quantity, lowAt and valueAtCost, and the totals). Generate the cases by
looping over the JSON so nothing is missed. `byCategory` in the JSON is an object already largest first; the
service returns an array of `{ category, total }`: compare `[category, total]` pairs with
`Object.entries(json.byCategory)` so the order is checked. Grow the file from t5 on, as each service lands; t9 completes it. Plus one invariant: for every amount and quantity, `all` equals the sum of
the branches (not `customersOwing` or `lowCount`: domain/ontology.md rule 9). The JSON has no `perBranch`: check
each `perBranch` entry against that branch's own figures. The JSON's field names are the services' names (`name`,
`balance`); the tools use the same names (feature 03).

## Tool tests (`tests/tools.test.ts`)

Every case under Acceptance in `specs/features/03-business-tools.md`, through `runTool`. Refusal texts are compared
with `toBe` against the exact strings.

## Conversation tests (`tests/conversation.test.ts`)

`run()` with a **scripted client** (`src/server/iva/scripted.ts`, decision 0007) and a collector for the events.

### The scripted client

It has the one method the loop uses, `beta.messages.stream(params)`, returning an object with `on("text", fn)` and
`finalMessage()`, shaped like the SDK's (`content`, `stop_reason`, `usage`). It reads the **last user question** in
`params.messages` (the last `user` message that is not tool results: its content is a string, or an array of text blocks whose last
block is the question, as in the first request where the context turn comes first) and the **tool results** so far, and follows
the first matching script below (match: lower-cased, punctuation removed, `includes`). The person's business name
comes from the context turn. **Branch if named** applies to every script that calls a tool: if the question contains
any branch name from the seed, pass it as `branch` (so Chiamaka asking about Lekki is refused by the tool). When a
tool result is a refusal, the step 2 text is the refusal text. `<names with lowAt>` is `Name (Ikeja, Lekki)` joined
with `, `. `two-tools` answers `Net sales for <covers>: <naira>. Money held: <total.naira>.` then `From: Sales report, Money
report`; `bad-input` ends with the sell-today sentence; a `candidates` or `notFound` result gets the tool's `question`
or `I could not find <notFound>.`; `cut-off` streams
`Here is what I found so far` and stops.

| Script | Matches | Step 1 | Step 2 (after the tool results) |
|---|---|---|---|
| other-business | "another business", or "bola stores" and the person is not Bola (checked **before** every other script) | none: text `I can only see your own business, <business>.` | |
| sell-today | "sell today" or "sold today" | `tool_use` get_sales_summary `{ from: today, to: today }` | text: `Net sales for <covers>: <netSales.naira>.` then `\nFrom: <report>` |
| milk-stock | "how many" and "milk" | `tool_use` get_stock_levels `{ product: "milk" }` (and branch if named) | text: `<quantity> <unit>s of <product>, <covers>.` then From |
| low | the whole word "low" (not "below", "allow") | `tool_use` get_stock_levels `{}` | text: `<lowCount> products are low: <names with lowAt>.` then From |
| owes | "owes" | `tool_use` get_customer_balances `{}` | text: `<customersOwing> customers owe <totalOwed.naira>.` then From |
| make | "make" | none: text `Do you mean sales, gross profit, net profit or cash collected?` | |
| profit | "profit" | `tool_use` get_profit_and_loss `{ from: 1st of month, to: today }` | if the result is a refusal: text = the refusal; else `Net profit for <covers>: <netProfit.naira>.` then From |
| two-tools | "sales and money" | **two** `tool_use` blocks in one message: get_sales_summary (today) and get_money_position | one text using both results |
| bad-input | "bad input" | `tool_use` get_sales_summary `{ from: "yesterday", to: "today" }` | on the `is_error` result: `tool_use` again with valid dates; then text |
| milk-draft | "add" and "milk" | `tool_use` prepare_stock_in `{ items: [{ product: "milk", quantity: 20 }] }` (and branch if the question names one) | text: `I have prepared a stock-in draft. Nothing is recorded until you press Confirm.`; if the result is `is_error` (milestone 1 has no such tool), the text is the tool's error text instead, so it never claims a draft that does not exist |
| loop-forever | "loop forever" | `tool_use` get_sales_summary every step | |
| cut-off | "cut off" | `stop_reason: "max_tokens"` with partial text | |
| refuse | "refuse this" | `stop_reason: "refusal"` | |
| fallback | anything else | text `Scripted test mode: try "How much did we sell today?"` | |

In the app (`IVA_MODEL=scripted`) the client waits `delayMs` = 40 ms before each step and between text pieces, so
the orb's states are visible; in Vitest `delayMs` is 0. Streaming: the text of a step is emitted to `on("text")` in pieces of up to 12 characters before `finalMessage()`
resolves. `usage` is `{ input_tokens: 100, output_tokens: 20 }` per step. `IVA_MODEL=scripted` makes `/api/iva` use
it, and the screen shows a "Scripted test mode" chip.

### The cases

- sell-today as Adaeze: events in order `state thinking` → `tool` (Sales report) → `state responding` → `text`… →
  `sources` [{ label: "Sales report", covers: "All branches (Ikeja and Lekki), 2026-12-12" }] → `done answered`; the
  joined text contains `₦1,248,500`.
- two-tools: the second request's last message is **one** user message with **two** `tool_result` blocks, in the
  order of the `tool_use` blocks, each with its `tool_use_id`.
- bad-input: the first `tool_result` has `is_error: true` and the Zod message; the loop continues; answered.
- profit as Chiamaka: a `refusal` event with the exact text; the answer contains it; `done answered`.
- make: no `tool` event; `done answered`.
- loop-forever: `notice too_many_steps` after exactly 6 requests; `done too_many_steps`.
- cut-off and refuse: their notices (feature 02), `done cut_off` / `done refused`.
- No key and `IVA_MODEL` unset: the no-key notice, no request made.
- The context turn of the first request equals the text in feature 02 for Adaeze, and for Bola ends
  `Their business has one shop.`
- The system block is the prompt verbatim and has `cache_control`; no request has `tool_choice` or `temperature`.

## Browser test (`tests/e2e/hey-iva.spec.ts`)

1. `/` redirects to `/sign-in`. Sign in as Adaeze. The header says Adaeze Stores, Working in All branches.
2. Click the chip "How much did we sell today?". Record `[data-orb-state]` on every animation frame
   (`page.evaluate` with `requestAnimationFrame`) and assert the exact sequence of distinct values
   `idle, thinking, responding, done, idle`. The answer shows ₦1,248,500 and a source chip "Sales report".
3. Ask "How much did we make today?": the clarifying question appears.
4. Sign out, sign in as Chiamaka; ask "What was our profit this month?": the refusal text appears and the orb shows
   `refusing`.
5. Sign in as Bola: the page contains no "branch" (case-insensitive) and no Working in select.
6. (milestone 2) Sign in as Adaeze, set Working in to Ikeja. Ask "How many cartons of milk do we have?": the
   answer contains `11`. Ask "Add 20 cartons of milk to Ikeja stock": a DraftCard shows ₦378,000 and Coastal
   Distributors. Press Confirm: the card shows "Recorded". Ask the milk question again: the answer contains `31`.
