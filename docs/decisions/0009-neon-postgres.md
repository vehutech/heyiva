# 0009: The records live in Neon Postgres

Supersedes 0002.

**Decision.** Every record of every business lives in a Neon Postgres database, in normal relational tables
(`db/schema.sql`): businesses, branches, users and their branches, accounts, products, customers, suppliers, the
opening position, sales with their lines and payments, returns with their lines, customer payments, purchases with
their lines, supplier payments, expenses, transfers, stock adjustments, the audit log and (milestone 2) drafts.
Money is `bigint` kobo; times are `timestamptz`. `data/seed.json` is loaded into it once by `tools/load-seed.ts`.
The app talks to it through `@neondatabase/serverless` 1.2.2 over HTTP with plain SQL and no ORM.
`DATABASE_URL` names the database.

**Why.** Hey Iva models a real ivahi deployment: an agentic, voice-first layer over a business's live books. A real
deployment reads a real database, keeps its audit log and writes confirmed drafts so they survive restarts. Vercel
runs many short-lived instances; memory is not a place to keep records. The driver's HTTP mode suits serverless and
needs no pool. Plain SQL keeps the one query the services need visible on stage.

**How it keeps the promises.**
- Tenant isolation is enforced in the database too: every fact table carries `business_id`, and composite foreign
  keys (`(branch_id, business_id)`, `(product_id, business_id)` ...) make it impossible to store a fact that mixes
  two businesses (ontology rule 1).
- Facts, not figures: the database stores only facts. `store.ts` reads one business's facts in **one** query that
  returns them shaped as `Facts`, on every call, never cached; the services compute every figure from them with
  `domain/accounting.md`, unchanged. So the answer key still proves every figure to the kobo.
- Row order is kept by an identity column `seq` per table, filled in seed order, so "in the seed's order" still holds.

**Tests.** Vitest runs the same `db/schema.sql` and the same loader against PGlite (`@electric-sql/pglite` 0.6.3,
real Postgres in-process, dev only): no network, no key, the real SQL. The browser test does the same through the
app with `DATABASE_URL` set to `pglite` (a fresh in-memory database loaded at start).

**Consequences.** The schema and seed load run **before** a push that needs them (DDL, then verify by query, then
push). The schema is additive and idempotent (`CREATE TABLE IF NOT EXISTS`); the loader inserts each row once
(`ON CONFLICT DO NOTHING`) and then checks the row counts against `seed.json`. Without `DATABASE_URL` the server
refuses plainly: `The records are not connected: the server has no DATABASE_URL. Add it and restart.`
