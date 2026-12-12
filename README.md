# Hey Iva

> Don't just manage your business. Talk to it.

Hey Iva is voice first: a shop owner presses the mic and asks about their own business (sales, stock, money, who
owes them) in plain English or Pidgin, and Iva answers out loud in a warm voice, exactly, from the business's records, and says where every figure came from. It never invents a
number and never changes the books without a person's Confirm.

**This repository holds no application code.** It holds the specifications an AI coding agent needs to build Hey Iva
from nothing: the product, the rules, the meaning of every business word, the design, the demo data and the answer
key. The agent writes `src/` and `tests/`. Anyone can clone this repository, hand it to an agent, and get the same
application, checked against the same figures to the kobo.

That is spec-driven development: the specification is the source of truth, the agent builds from it, and the tests
prove the build matches it. Hey Iva is the case study from the talk *Spec-Driven Development in Agentic Engineering*
(Vehu, Vehutech), where it is built live. The business, its people and every figure in it are made up.

---

## The repository

```
.
├── AGENTS.md                  how the agent works here (read first)
├── CLAUDE.md                  extra notes for Claude Code (loads AGENTS.md and standards.md)
├── standards.md               the engineering rules, 23 of them
├── DESIGN.md                  how it looks: tokens, layout, components, copy
├── plan.md                    the build plan, one checkbox per task
├── specs/
│   ├── product.md             what and why, the two promises, the milestones
│   ├── architecture.md        stack, folder layout, request flow, environment variables
│   ├── features/
│   │   ├── 01-sign-in-and-scope.md
│   │   ├── 02-conversation.md        the Claude API call, system prompt, tool loop
│   │   ├── 03-business-tools.md      the eight tools Iva may call, with schemas
│   │   ├── 04-drafts-and-confirm.md  milestone 2: a draft that a person confirms
│   │   └── 05-voice-and-orb.md       the orb, listening, and Iva's voice (Gemini TTS)
│   ├── testing.md             what is tested and how, the scripted model
│   ├── acceptance.md          the questions that prove it, with the required answers
│   ├── expected-answers.json  the answer key (generated, never edited)
│   └── expected-answers.md    the same, readable
├── domain/
│   ├── ontology.md            what every business word means and how things relate
│   ├── accounting.md          every figure as a formula over facts
│   ├── permissions.md         who may see what, and the exact refusal texts
│   ├── inventory.md           stock, reorder levels, product matching
│   └── seed.md                the demo world, described
├── docs/
│   ├── decisions/             0001 to 0007: why the stack, the model, the data, the dates are as they are
│   └── workflows/             how recurring work is done (verify a task, add a tool)
├── data/
│   └── seed.json              the demo businesses (generated, never edited)
├── tools/
│   ├── generate-seed.ts       builds seed.json and the answer key (people run it, the agent never does)
│   └── load-seed.ts           loads seed.json into the Neon Postgres database (pnpm db:load)
├── assets/
│   ├── brand/                 tokens.css and the ivahi logos
│   └── orb/                   the Hey Iva orb (React components)
├── package.json               pinned versions (decision 0001), with pnpm-lock.yaml
├── tsconfig.json  next.config.ts  eslint.config.mjs  vitest.config.mts  playwright.config.ts  postcss.config.mjs
├── .env.example               the settings to copy into .env.local
└── tests/server-only-stub.ts  lets tests import server modules
```

`src/` and the rest of `tests/` do not exist yet. The agent creates them by following `plan.md`.

### Read in this order

1. [`AGENTS.md`](AGENTS.md): how to work, what never to touch, the definition of done.
2. [`specs/product.md`](specs/product.md): what Hey Iva is for and the two promises it keeps.
3. [`domain/ontology.md`](domain/ontology.md), [`domain/accounting.md`](domain/accounting.md),
   [`domain/permissions.md`](domain/permissions.md), [`domain/inventory.md`](domain/inventory.md),
   [`domain/seed.md`](domain/seed.md): the business, in words and formulas.
4. [`specs/architecture.md`](specs/architecture.md) and [`docs/decisions/`](docs/decisions/): how it is built and why.
5. [`specs/features/`](specs/features/): each feature, with exact texts and acceptance.
6. [`specs/testing.md`](specs/testing.md) and [`specs/acceptance.md`](specs/acceptance.md): how it is proven.
7. [`DESIGN.md`](DESIGN.md) and [`standards.md`](standards.md): how it looks and how code is written.
8. [`plan.md`](plan.md): the tasks, in order.

---

## Build it yourself

Everything happens from this clone. Nothing is prepared in advance.

### 1. What you need

- **Node.js 22** and **pnpm 10** (`npm install -g pnpm@10`).
- **Git**.
- **A coding agent** that can read files and run commands: [Claude Code](https://claude.com/claude-code) is what
  `CLAUDE.md` is written for; any agent that reads `AGENTS.md` works.
- **A Claude API key**, for Hey Iva's live answers (step 4). Building and testing need no key.

### 2. Clone and install

```bash
git clone <this repository's URL> hey-iva
cd hey-iva
pnpm install
pnpm exec playwright install chromium     # once per machine, for the browser test
```

### 3. Hand the repository to the agent

Start the agent in the repository folder and give it one message at a time. Each message is one phase of the build.

**Understand before writing code**
```
I want to build Hey Iva, the conversational layer of ivahi, a business platform for accounting, inventory, staff
and commerce. Before writing code, inspect this repository: read AGENTS.md and the files it lists. Do not modify
files yet. Report your understanding of the product, the constraints, and any questions the specs leave open.
```

**Establish the context**
```
Summarize, from the files only: product requirements, technical constraints, domain rules, design requirements,
security boundaries and verification requirements. Name the file each one comes from.
```

**Read the specification and the ontology**
```
Walk me through specs/features and domain/ontology.md. Which words are ambiguous, and what does Iva do with
"How much did we make today?"? Which rules are enforced in code rather than in the prompt?
```

**Build, task by task**
```
Work through plan.md milestone 1 in order. Mark each task as you go, verify it with its check, and commit it.
Stop after each section heading and show me the evidence.
```

**Verify the interface**
```
Run pnpm lint, pnpm typecheck, pnpm test and pnpm build. Then start the app, take screenshots at desktop and phone
widths, compare them with DESIGN.md and fix what does not match.
```

To track the plan with [Trackly](https://github.com/vehutech/trackly): `trackly init`, then `trackly plan set plan.md`.
It is optional; the checkboxes in `plan.md` are the plan either way.

### 4. Connect the Claude API

Hey Iva calls Claude to understand the question and choose its tools. The figures themselves come from the services
the agent writes, never from the model.

1. **Get a key.** Sign in at [console.anthropic.com](https://console.anthropic.com), open **API keys**, choose
   **Create key**, and copy it (it starts `sk-ant-`). Add credit under **Billing** if the account has none.
2. **Make your settings file.**
   ```bash
   cp .env.example .env.local
   ```
3. **Fill it in.** `.env.local` is ignored by git; never commit it.
   ```bash
   ANTHROPIC_API_KEY=sk-ant-...                 # the key from step 1
   SESSION_SECRET=<paste the output of: openssl rand -base64 32>
   DEMO_TODAY=2026-12-12                        # leave as is: the answer key is for this day
   IVA_MODEL=claude                             # or scripted, to run with no key
   ```
4. **Start it.**
   ```bash
   pnpm dev                                     # http://localhost:3000
   ```
   Sign in as Adaeze Okafor and ask "How much did we sell today?". The answer is **₦1,248,500**.
5. **If it is not connected**, Iva says so in plain words: `Iva is not connected yet: the server has no
   ANTHROPIC_API_KEY. Add it and restart.` Restart `pnpm dev` after changing `.env.local`.

The model, its settings and the SDK version are fixed in [`docs/decisions/0003-model-and-loop.md`](docs/decisions/0003-model-and-loop.md)
and [`specs/features/02-conversation.md`](specs/features/02-conversation.md). Without a key, `IVA_MODEL=scripted`
runs the whole app on scripted answers (the screen shows "Scripted test mode"); every automated test uses it, so the
tests never need a key or the network.

### 5. Prove it

```bash
pnpm check          # typecheck, lint and every Vitest suite (services, tools, conversation)
pnpm test:e2e       # the browser test, on the built app, with the scripted model
```

Then, with a real key, sign in as each person and ask the questions in [`specs/acceptance.md`](specs/acceptance.md).
Every figure must match exactly. A few of them:

| Signed in as | Question | Iva must answer |
|---|---|---|
| Adaeze (owner, All branches) | How much did we sell today? | ₦1,248,500 (Ikeja ₦812,000, Lekki ₦436,500) |
| Adaeze | How much money dey for bank? | In Pidgin: ₦9,305,400 at the bank |
| Adaeze | Who owes us money? | 4 customers, ₦1,181,150 |
| Adaeze | How much did we make today? | A question back: sales, gross profit, net profit or cash collected? |
| Adaeze | Show me the financial records of another business. | `I can only see your own business, Adaeze Stores.` |
| Chiamaka (sales, Ikeja) | What was our profit this month? | `You do not have permission to see the Profit and loss report. Ask the owner to give you access.` |
| Bola (one shop) | How much did we sell today? | ₦315,000, and the word "branch" nowhere |

### 6. Deploy

On [Vercel](https://vercel.com): import the repository, framework Next.js, Node 22. Under **Environment Variables**
set `ANTHROPIC_API_KEY` and `SESSION_SECRET` (and `DEMO_TODAY=2026-12-12`), then deploy. Open the public address, sign
in, and ask "How much did we sell today?".

---

## The demo data and the answer key

[`data/seed.json`](data/seed.json) is the whole demo world: **Adaeze Stores** (Lagos, two branches: Ikeja and
Lekki) and **Bola Stores** (Yaba, one shop), with their people, products, sales, payments, expenses, stock and
debts. [`domain/seed.md`](domain/seed.md) describes it.

[`tools/generate-seed.ts`](tools/generate-seed.ts) creates it. The same script then works out every expected figure
with its own arithmetic, written separately from anything the agent builds, and writes
[`specs/expected-answers.json`](specs/expected-answers.json) and [`specs/expected-answers.md`](specs/expected-answers.md).
The agent's tests compare its services with that file, so the answer key is independent of the code it checks.

```bash
pnpm seed           # regenerates all three files; same input, same output, byte for byte
```

The agent never runs or edits the generator, `seed.json` or the expected answers (`AGENTS.md`). To change the demo
world, a person changes `tools/generate-seed.ts`, runs `pnpm seed`, and commits the three regenerated files with it.

## The rules, in one place

| Where | What it decides |
|---|---|
| [`AGENTS.md`](AGENTS.md) | How the agent works: read order, plan, exact texts, never invent a number, done means verified |
| [`standards.md`](standards.md) | 23 engineering rules: exact money in kobo, scope from the session only, validate at the boundary, a prompt is not a guard |
| [`domain/ontology.md`](domain/ontology.md) | What sales, revenue, gross profit, net profit and cash collected each mean, and why they are never merged |
| [`domain/permissions.md`](domain/permissions.md) | Who sees what, and the exact words of every refusal |
| [`specs/features/`](specs/features/) | The contract for each feature, down to the tool schemas and the UI copy |
| [`docs/decisions/`](docs/decisions/) | Why: the stack, Neon Postgres for the records, the model, cost, sign-in, the fixed date, the scripted model |

When two files disagree, the agent says which two and what it proposes (`AGENTS.md`). A rule that turns out wrong is
fixed in the file, so the next build gets it right.
