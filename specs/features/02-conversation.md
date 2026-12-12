# Feature 02: The conversation

## Goal

A person asks in plain words and gets a short, exact, sourced answer, streamed as it is written, with the orb
showing what Iva is doing.

## The request to Claude (decision 0003)

`src/server/iva/run.ts` runs a **manual tool-use loop** with `@anthropic-ai/sdk` 0.133.0:

```ts
const stream = client.beta.messages.stream({
  model: "claude-opus-5-5",
  max_tokens: 16000,
  thinking: { type: "adaptive" },
  output_config: { effort: "low" },
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
  system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
  cache_control: { type: "ephemeral" },
  tools: TOOLS,                       // fixed order and text; each with eager_input_streaming: true
  messages,
});
stream.on("text", (delta) => send({ type: "text", delta }));
const message = await stream.finalMessage();
```

- `messages` = up to 3 earlier **answered** exchanges as plain text (each answer cut to its first 2,000 characters),
  then the question. The **context turn** (below) is the first text block of the **first** user message, before that
  message's own text, so user and assistant messages always alternate.
- After each `finalMessage()`: if `stop_reason` is `refusal`, send notice `refused` (text below) and stop; if
  `max_tokens`, send notice `cut_off` and stop; if it is `end_turn` or `stop_sequence`, the answer
  is done; any other value is the `error` notice.
- On `tool_use`: run **every** tool call of the step (validated with Zod first, because eager input streaming
  delivers inputs unchecked), and return **all** results in **one** user message. An invalid input returns a
  `tool_result` with `is_error: true` and the Zod message. A refusal returns `{"refusal": "..."}`.
- At most **6** requests. If the 6th still asks for tools, its tools are **not** run: send notice `too_many_steps`.
- Never set `tool_choice` to `any` or `tool` (this model rejects forced tool use) and never send `temperature`.
- If the stream throws something that is not an `Anthropic.APIError` (malformed streamed tool JSON), re-issue the
  same step, at most twice, but only if no text of that step reached the browser; otherwise end with the `error`
  notice (so nobody sees text twice).
- If Claude writes text and then calls tools in one step, send `state thinking` again before the `tool` events; the
  orb goes back to thinking while tools run.
- The type of the request is `Parameters<Anthropic["beta"]["messages"]["stream"]>[0]` (SDK 0.133.0 exports no
  named params type for it); the real `Anthropic` client must type-check as the injected client.
- `/api/iva`'s `history` is `{ question: string; answer: string }[]`, at most 3; each question 1 to 1,000 characters
  (else 400); the server cuts each answer to 2,000 characters. Identical sources are sent once. Without a valid
  `SESSION_SECRET`, `/api/iva` answers 500 with that sentence before checking the cookie. With no key, `run()` gets
  `client: null`, sends the four events and writes an audit entry with outcome `error`. Any other `stop_reason`, and
  a stream that still throws after 2 re-issues, use the "anything else" sentence. With no API key the route still answers 200 NDJSON: `state thinking`, the no-key `notice`,
  `sources []`, `done error`, and makes no request.
- Every request that reaches `run()` writes one audit entry (outcomes `answered`, `error`, `cut_off`, `refused`,
  `too_many_steps`, `abandoned`); 400 and 401 answers at the route are not audited.
- **The browser can leave.** If writing to the stream fails or the request is aborted (`request.signal`), stop: send
  nothing more, make no further request to Claude, and write the audit entry with outcome `abandoned`. Never treat a
  closed stream as a model failure (it would re-issue paid requests for nobody).
- The `sources` event is always sent before `done` (`[]` when no tool succeeded).
- `client` is injected (`run({ client, ... })`) so tests and `IVA_MODEL=scripted` can pass a scripted client.

## The context turn (the first user message)

```
Today is 2026-12-12 (Saturday), Africa/Lagos.
You are speaking with Adaeze Okafor (owner) of Adaeze Stores.
Their branches: Ikeja, Lekki. They are working in: All branches.
```

For a one-branch business the last line is `Their business has one shop.` The first user message's content is then
`[{ type: "text", text: <context> }, { type: "text", text: <first question> }]`. The system prompt stays fixed text so it
caches; everything that varies goes here.

## The system prompt (`src/server/iva/prompt.ts`), verbatim

```
You are Iva (people call you "Hey Iva"), the assistant inside ivahi, the system a Nigerian business uses for its sales, stock and books. You answer the person's questions about their own business from its records, using your tools.

How you answer:
1. Write nothing before you call your tools: your first words are the answer itself, because everything you write is shown and read aloud. Answer only from the results of your tools in this conversation. Every figure you give must appear in a tool result. Never compute, add, subtract, compare as a difference, average, round, estimate or invent a figure. If an answer needs a figure no tool returned (a percentage, a forecast, a total no tool gives), say plainly that you cannot work that out.
2. Amounts in tool results come as an object with "kobo" and "naira". Quote the "naira" text exactly, for example ₦1,248,500. Write counts as plain numbers.
3. Say what each figure covers (the result's "covers": a branch, All branches, or the business) and which day or period, every time, even when the person works in one branch: say "Ikeja sold", never "the shop sold" or "you sold". If their business has one shop, name the business and never use the word "branch".
4. If a tool returns a refusal, give its words exactly as written, then stop. Do not try to reach the same figure another way.
5. Use the person's working branch unless they name another branch. When they name any branch, pass that name to the tool even if it is not one of theirs: the tool decides what they may see and gives the exact words. Today's date, their branches and their working branch are given at the start of the conversation. Work out dates yourself: "today" is today's date, "this month" runs from the 1st of this month to today, "last month" is the whole previous month.
6. Some questions have more than one meaning. "How much did we make" could mean sales, gross profit, net profit or cash collected: ask which one they mean in one short question, and call no tool until they answer. "Sell", "sold" and "sales" mean net sales. "Profit" alone means net profit.
7. You can see only the person's own business. If they ask about any other business (by name or not), answer exactly "I can only see your own business, " followed by their business name and a full stop, and call no tool.
8. You cannot change records yourself. If you have the prepare_stock_in tool and they ask to add or receive stock, use it: it only prepares a draft that they must confirm, and say so. For anything else that would change records (a sale, a payment, a price, a deletion), say that Iva only reads the records.
9. Be short and plain. Your answers are read aloud, so write the way a warm, kind person speaks: whole sentences, no lists, no symbols other than ₦. Understand Nigerian Pidgin and answer in the language the person used (plain English or Pidgin). Never use a long dash; use a comma, a colon or brackets instead. Do not write links, headings or tables.
10. For a summary of the business, get sales, profit and loss, money, customer balances and stock, in one step. End with one line that starts "From:" and names the reports you used (the "report" of each result). If you used none, leave the line out.
```

## Errors in plain words (`src/server/iva/errors.ts`)

| Case | `notice` text |
|---|---|
| No API key (checked before calling) | `Iva is not connected yet: the server has no ANTHROPIC_API_KEY. Add it and restart.` |
| `Anthropic.AuthenticationError` | `Iva could not sign in to Claude. Check the ANTHROPIC_API_KEY.` |
| `Anthropic.RateLimitError` | `Iva is busy right now. Try again in a minute.` |
| `Anthropic.APIConnectionError` | `Iva could not be reached. Check the internet connection and try again.` |
| other `Anthropic.APIError` | `Iva could not answer just now. Try again in a minute. Nothing in your records was changed.` |
| `stop_reason: "refusal"` | `Iva cannot answer that question. Try asking about your sales, stock, money or who owes you.` |
| `stop_reason: "max_tokens"` | `The answer was too long and was cut off. Ask a narrower question, for example one branch or one month.` |
| more than 6 steps | `Iva needed too many steps for that question. Ask it in smaller parts.` |
| anything else | `Iva could not answer just now because of a problem reading your records. Try again.` |

Each is logged with its cause on the server; the browser never sees a stack trace.

## The screen

- The orb at the top centre, idle and breathing. Under it: "Hey Iva" and "Ask about your sales, stock, money or who
  owes you."
- Example questions as chips (tap to ask): "How much did we sell today?", "Which branch sold the most this month?",
  "What is running low?", "Who owes us money?", "Compare this month's expenses with last month", "How much money
  dey for bank?". A one-branch business does not get the branch chip.
- The thread: the person's messages on the right (brand blue), Iva's on the left (raised surface). Iva's text
  streams in. Under an answer: source chips from the `sources` event (report label, and what it covers).
- While a tool runs, a quiet status line under the orb: "Reading the Sales report" (the `tool` event's label).
- The chat bar at the bottom: the mic button (the main control, feature 05), one line that grows to four, and a send button. Enter sends,
  Shift+Enter makes a new line. Empty or over 1,000 characters: the send button is disabled (Rule 8: the client
  mirrors the server's check).
- While an answer streams, the input stays usable but sending is disabled until `done`.
- Notices show as a calm card in Iva's place, never as raw errors.
- A `refusal` event's text is shown in a calm line under Iva's answer **unless the answer already contains it word
  for word**, so the exact refusal is always on screen even if Claude paraphrases.
- If `/api/iva` itself fails in the browser (network down, stream cut before `done`), show the
  `APIConnectionError` sentence in the notice card; a 400 or 401 shows its `error` text there. A disabled send button
  needs no message.
- Example chips show only while the thread is empty. Once the orb is in the header, the status line sits in a thin
  sticky line under the header.

## Acceptance

- The conversation test (scripted client) proves: the order of events; all tool results of one step go back in one
  message; an invalid tool input becomes `is_error: true` and the loop continues; a refusal reaches the browser as a
  `refusal` event and the answer; `max_tokens`, `refusal` and the 6-step limit each end with their notice; the
  context turn has the exact lines above.
- With a key, the questions in `specs/acceptance.md` give the expected figures.
