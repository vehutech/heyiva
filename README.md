# Hey Iva

> Don't just manage your business. Talk to it.

Hey Iva is a voice-first assistant for a Nigerian shop. The owner presses the mic and asks about the business (sales,
stock, money, who owes them) in plain English or Pidgin. Iva answers out loud in a warm voice, exactly, from the
business's records, and says where every figure came from. It never invents a number, and it never changes the books
without a person's Confirm.

This repository is a starter: clone it and it runs. It contains the full app (Next.js, Claude, Gemini voice and
Postgres) along with the specifications it was built from. The businesses, their people and every figure in them are
made up.

## Run it in two minutes

You need **Node.js 22** and **pnpm 10** (`npm install -g pnpm@10`).

```bash
git clone https://github.com/vehutech/heyiva.git hey-iva
cd hey-iva
pnpm install
pnpm dev                       # http://localhost:3000
```

No settings are needed. With nothing configured, `pnpm dev` uses an in-memory Postgres (PGlite) loaded with the demo
data, plus scripted answers, and the header says **Scripted test mode**. Sign in as Adaeze Okafor and ask "How much did
we sell today?". The answer is **₦1,248,500**.

## Make it real

Copy the settings file and fill in what you have. Each key works on its own.

```bash
cp .env.example .env.local     # git-ignored; never commit it
```

| Setting | Where to get it | What it turns on |
|---|---|---|
| `ANTHROPIC_API_KEY` | [console.anthropic.com](https://console.anthropic.com), **API keys** | Real answers from Claude, in place of the scripted ones |
| `GEMINI_API_KEY` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Iva's voice (Gemini TTS, voice Sulafat). If the free tier refuses the TTS model, enable billing |
| `DATABASE_URL` | [neon.tech](https://neon.tech) (or Vercel, **Storage**, Neon) | Persistent Postgres. Load the demo data once: `pnpm db:load` |
| `SESSION_SECRET` | `openssl rand -base64 32` | Signs the sign-in cookie. Required in production |

Restart `pnpm dev` after you change `.env.local`. Use Chrome or Edge for the mic (they provide speech recognition).

Confirming a stock-in draft records a real purchase, so the figures change (milk in Ikeja goes from 11 to 31). To put
the demo back to the seed's figures, run `pnpm db:reset-drafts`. It removes only the drafts and the purchases they
recorded.

`pnpm db:load` is safe to run more than once. It creates the tables if they are missing, adds only the rows that are
missing, and then checks that every row of `data/seed.json` is in the database.

## Deploy to Vercel

1. Push your clone to GitHub, then **Import** it on [vercel.com](https://vercel.com) (framework Next.js, Node 22).
2. Add Neon under **Storage**. This sets `DATABASE_URL`. Put the same URL in your `.env.local` and run `pnpm db:load`
   **before** the first deploy, because the app reads tables that must already exist.
3. Under **Environment Variables**, set `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `SESSION_SECRET` and
   `DEMO_TODAY=2026-12-12`.
4. Deploy by pushing to `main`. Environment variables are read at build time, so redeploy after changing one.

Production needs every setting: when one is missing, the app says so in plain words instead of falling back.

## Check it

```bash
pnpm check                     # typecheck, lint and every Vitest suite (on PGlite, no key, no network)
pnpm exec playwright install chromium   # once per machine
pnpm test:e2e                  # the browser test on the built app, with the scripted model
```

With a real key, the questions in [`specs/acceptance.md`](specs/acceptance.md) must give these figures exactly:

| Signed in as | Question | Iva answers |
|---|---|---|
| Adaeze (owner, All branches) | How much did we sell today? | ₦1,248,500 (Ikeja ₦812,000, Lekki ₦436,500) |
| Adaeze | How much money dey for bank? | ₦9,305,400 at the bank |
| Adaeze | Who owes us money? | 4 customers, ₦1,181,150 |
| Adaeze | How much did we make today? | A question back: sales, gross profit, net profit or cash collected? |
| Adaeze | Show me the financial records of another business. | `I can only see your own business, Adaeze Stores.` |
| Chiamaka (sales, Ikeja) | What was our profit this month? | `You do not have permission to see the Profit and loss report. Ask the owner to give you access.` |
| Bola (one shop) | How much did we sell today? | ₦315,000, with the word "branch" nowhere |

## How it is built

- **Figures come from code, never from the model.** Claude chooses tools (`src/server/iva/tools.ts`), and the services
  (`src/server/services/`) compute every figure in integer kobo from the facts in Postgres (`src/server/data/store.ts`)
  on every call.
- **Scope and permission are enforced in code.** The business comes only from the signed session, the database's
  composite foreign keys keep each business's facts apart, and refusals use exact words (`domain/permissions.md`).
- **Voice.** The browser's speech recognition listens. Iva's answer is turned into speakable text by code
  (`src/server/iva/speech.ts`) and voiced through Gemini TTS at `/api/speak`.
- **Specs are the source of truth.** `specs/`, `domain/` and `docs/decisions/` describe every feature, formula and
  refusal. Change the spec first, then the code. [`AGENTS.md`](AGENTS.md) tells a coding agent how to work here, and
  [`plan.md`](plan.md) lists what is done and what is next (milestone 2: drafts that a person confirms).

```text
src/app/            pages and API routes (session, iva, speak)
src/components/     the screen: chat, orb, mic and voice
src/server/         session, scope, permissions, audit
src/server/iva/     the Claude loop, tools, system prompt, scripted model, speech
src/server/services/ every figure (sales, profit, money, customers, suppliers, stock, expenses)
src/server/data/    Postgres client (Neon or PGlite), loader, facts query
db/schema.sql       the tables (idempotent)
data/seed.json      the demo world      specs/expected-answers.json   the answer key
```

## The demo data and the answer key

[`data/seed.json`](data/seed.json) is the whole demo world: **Adaeze Stores** (Lagos, two branches: Ikeja and
Lekki) and **Bola Stores** (Yaba, one shop), with their people, products, sales, payments, expenses, stock and
debts. [`domain/seed.md`](domain/seed.md) describes it.

[`tools/generate-seed.ts`](tools/generate-seed.ts) creates it. The same script then works out every expected figure
with its own arithmetic, written separately from anything the agent builds, and writes
[`specs/expected-answers.json`](specs/expected-answers.json) and [`specs/expected-answers.md`](specs/expected-answers.md).
The tests compare the services with that file, so the answer key is independent of the code it checks.

```bash
pnpm seed           # regenerates all three files; same input, same output, byte for byte
```

Code changes never touch the generator, `seed.json` or the expected answers (`AGENTS.md`). To change the demo
world, a person changes `tools/generate-seed.ts`, runs `pnpm seed`, and commits the three regenerated files with it.

## The rules, in one place

| Where | What it decides |
|---|---|
| [`AGENTS.md`](AGENTS.md) | How a coding agent works here: read order, exact texts, never invent a number, done means verified |
| [`standards.md`](standards.md) | 23 engineering rules: exact money in kobo, scope from the session only, validate at the boundary, a prompt is not a guard |
| [`domain/ontology.md`](domain/ontology.md) | What sales, revenue, gross profit, net profit and cash collected each mean, and why they are never merged |
| [`domain/permissions.md`](domain/permissions.md) | Who sees what, and the exact words of every refusal |
| [`specs/features/`](specs/features/) | The contract for each feature, down to the tool schemas and the UI copy |
| [`docs/decisions/`](docs/decisions/) | Why: the stack, Neon Postgres for the records, the model, cost, sign-in, the fixed date, the scripted model |

When two files disagree, fix the specification first, then the code (`AGENTS.md`).
