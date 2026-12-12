// The one money formatter. Money is integer kobo from the data to here; nothing else formats it.

export type Money = { kobo: number; naira: string };

/** 124850000 → "₦1,248,500"; 1250 → "₦12.50"; -1200000 → "-₦12,000". */
export function formatNaira(kobo: number): string {
  if (!Number.isSafeInteger(kobo)) throw new Error(`Money must be a whole number of kobo, got ${kobo}.`);
  const abs = Math.abs(kobo);
  const rest = abs % 100;
  const whole = String((abs - rest) / 100).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${kobo < 0 ? "-" : ""}₦${whole}${rest === 0 ? "" : `.${String(rest).padStart(2, "0")}`}`;
}

export function money(kobo: number): Money {
  return { kobo, naira: formatNaira(kobo) };
}
