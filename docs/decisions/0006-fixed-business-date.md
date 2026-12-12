# 0006: A fixed business date

**Decision.** "Today" is `DEMO_TODAY` (default `2026-12-12`, from `seed.meta.demoToday`) in Africa/Lagos, for every
period, every "as of" and the context turn. The real clock is read only for the session cookie's expiry, the time of an audit entry (which also
records the business date) and a draft's time of day (its date is `DEMO_TODAY`).

**Why.** The seed is a fixed month. A real clock would make "today" empty and every expected answer wrong the day
after it was generated.

**Consequences.** `src/lib/dates.ts` is the only place that knows today. Tests pass the date in.
