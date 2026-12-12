# 0002: The seed file is the database

**Superseded by 0009** (the records live in Neon Postgres). Kept for the history of the decision.

**Decision.** `data/seed.json` is loaded once, read-only, by `src/server/data/store.ts`. There is no database and no
ORM. Confirmed drafts are appended to an in-memory list per business and count exactly like seed purchases until the
server restarts.

**Why.** This project is about specifications, not infrastructure. A file gives every run the same numbers, so
`specs/expected-answers.json` can be checked to the kobo. Facts are separate from derived values
(`domain/ontology.md`), so swapping the file for a database later changes only `store.ts`.

**Consequences.** Never write to `seed.json`. Never cache a derived figure: services compute from facts each call
(fast enough at this size). On Vercel, confirmed drafts may vanish between requests; the draft card says so.
