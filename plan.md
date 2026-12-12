# Hey Iva build plan

## Milestone 1: Foundation

- [x] Install dependencies with pnpm install and confirm pnpm typecheck runs on the empty app
- [x] Create src/app layout with fonts, globals.css importing tailwindcss and assets/brand/tokens.css, and a placeholder page that builds
- [x] Create src/server/data/types.ts and store.ts loading data/seed.json per business
- [x] Create src/lib/money.ts and src/lib/dates.ts with unit tests for the formatter and the three periods

## Milestone 1: Business services

- [x] Implement services for sales and profit and loss per domain/accounting.md
- [x] Implement services for money position, supplier balances and customer balances
- [x] Implement services for stock levels with per-branch low and product matching from domain/inventory.md
- [x] Implement services for expenses and the expense comparison
- [x] Write tests/services.test.ts looping over specs/expected-answers.json and make every case pass

## Milestone 1: Session and scope

- [x] Implement signed session cookies and the session API routes per feature 01
- [x] Implement resolveScope and permissions with the exact refusal texts
- [x] Build the sign-in page and the header with Working in

## Milestone 1: Iva

- [x] Define the tools, Zod inputs and runTool per feature 03
- [x] Write tests/tools.test.ts for every refusal and isolation case
- [x] Add the system prompt, context turn and plain-language errors per feature 02
- [x] Implement the streaming tool loop in src/server/iva/run.ts and the NDJSON route
- [x] Implement the scripted client and tests/conversation.test.ts per specs/testing.md
- [x] Implement spokenText, the signed speech event and /api/speak with Gemini TTS, with tests/speech.test.ts, per feature 05

## Milestone 1: The screen

- [x] Copy assets/orb into src/components/orb and wire useOrbState to the events
- [x] Build the thread, messages, example chips, source chips, status line and chat bar per DESIGN.md
- [x] Add the mic button, speech recognition and Iva's voice (on by default, header toggle) per feature 05
- [x] Write tests/e2e/hey-iva.spec.ts with the scripted model and make it pass

## Milestone 1: Records in Neon Postgres (decision 0009)

- [x] Add db/schema.sql, the database client (Neon or PGlite), the loader and tools/load-seed.ts with verified counts
- [x] Read facts, users and branches from Postgres in store.ts (one query per call) and make services, tools and the loop async
- [x] Write the audit log to Postgres and run every test (Vitest and Playwright) against PGlite
- [x] Create the Neon database, run pnpm db:load, and verify the rows by query

## Milestone 1: Ship

- [x] Run pnpm check and pnpm build and fix everything they report
- [x] Ask the acceptance questions A, C, T and B with a real key and compare every figure
- [ ] Check voice V1 to V5 by hand in Chrome with a real GEMINI_API_KEY
- [ ] Deploy to Vercel from GitHub with DATABASE_URL, ANTHROPIC_API_KEY, GEMINI_API_KEY and SESSION_SECRET set

## Milestone 2: Drafts

- [ ] Implement prepare_stock_in, the draft store and the confirm and discard route per feature 04
- [ ] Build the DraftCard and extend the conversation and browser tests for drafts
- [ ] Run acceptance D1 to D6 with a real key
