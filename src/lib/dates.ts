// The only place that knows today (decision 0006). Days are "YYYY-MM-DD" strings in Africa/Lagos.

/** Equals seed.meta.demoToday (tests/dates.test.ts checks); kept literal so the browser never imports the seed. */
export const SEED_DEMO_TODAY = "2026-12-12";

export type Period = { from: string; to: string };

/** A real calendar day written YYYY-MM-DD ("2026-11-31" is not). */
export function isRealDay(day: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === day;
}

/** The business date: DEMO_TODAY when set, else the seed's day. */
export function demoToday(): string {
  const day = process.env.DEMO_TODAY || SEED_DEMO_TODAY;
  if (!isRealDay(day)) throw new Error(`DEMO_TODAY must be a real day written YYYY-MM-DD, got "${day}".`);
  return day;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** today; this month = the 1st to today; last month = the whole previous calendar month. */
export function periods(today: string): { today: Period; thisMonth: Period; lastMonth: Period } {
  const [y, m] = today.split("-").map(Number);
  return {
    today: { from: today, to: today },
    thisMonth: { from: `${today.slice(0, 8)}01`, to: today },
    lastMonth: { from: ymd(new Date(Date.UTC(y, m - 2, 1))), to: ymd(new Date(Date.UTC(y, m - 1, 0))) },
  };
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12-12" → "Saturday, 12 December 2026" (the header's date). */
export function longDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return `${DAYS[date.getUTCDay()]}, ${d} ${MONTHS[m - 1]} ${y}`;
}
