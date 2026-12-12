import { afterEach, describe, expect, it, vi } from "vitest";
import seed from "../data/seed.json";
import expected from "../specs/expected-answers.json";
import { formatNaira, money } from "@/lib/money";
import { SEED_DEMO_TODAY, demoToday, isRealDay, longDay, periods } from "@/lib/dates";
import { joinAnd } from "@/lib/people";

describe("formatNaira", () => {
  it.each([
    [124850000, "₦1,248,500"],
    [1250, "₦12.50"],
    [-1200000, "-₦12,000"],
    [0, "₦0"],
    [5, "₦0.05"],
    [99, "₦0.99"],
    [100, "₦1"],
    [-5, "-₦0.05"],
    [100000000, "₦1,000,000"],
    [12345678901, "₦123,456,789.01"],
  ])("%i kobo is %s", (kobo, text) => expect(formatNaira(kobo)).toBe(text));

  it("refuses anything that is not whole kobo", () => {
    expect(() => formatNaira(12.5)).toThrow("Money must be a whole number of kobo, got 12.5.");
    expect(() => formatNaira(Number.NaN)).toThrow("Money must be a whole number of kobo, got NaN.");
  });

  it("money carries kobo and text", () => expect(money(2800000)).toEqual({ kobo: 2800000, naira: "₦28,000" }));
});

describe("dates", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("the literal today matches the seed and the answer key", () => {
    expect(SEED_DEMO_TODAY).toBe(seed.meta.demoToday);
    expect(SEED_DEMO_TODAY).toBe(expected.demoToday);
  });

  it("demoToday defaults to the seed day and follows DEMO_TODAY", () => {
    vi.stubEnv("DEMO_TODAY", "");
    expect(demoToday()).toBe("2026-12-12");
    vi.stubEnv("DEMO_TODAY", "2026-11-15");
    expect(demoToday()).toBe("2026-11-15");
    vi.stubEnv("DEMO_TODAY", "2026-11-31");
    expect(() => demoToday()).toThrow('DEMO_TODAY must be a real day written YYYY-MM-DD, got "2026-11-31".');
  });

  it("the three periods equal the answer key's", () => {
    const p = periods("2026-12-12");
    expect([p.today.from, p.today.to]).toEqual(expected.periods.today);
    expect([p.thisMonth.from, p.thisMonth.to]).toEqual(expected.periods.thisMonth);
    expect([p.lastMonth.from, p.lastMonth.to]).toEqual(expected.periods.lastMonth);
  });

  it("last month crosses the year and handles short months", () => {
    expect(periods("2027-01-05").lastMonth).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(periods("2028-03-01").lastMonth).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(periods("2028-03-01").thisMonth).toEqual({ from: "2028-03-01", to: "2028-03-01" });
  });

  it.each([
    ["2026-11-30", true],
    ["2028-02-29", true],
    ["2026-11-31", false],
    ["2027-02-29", false],
    ["2026-1-01", false],
    ["yesterday", false],
  ])("isRealDay(%s) is %s", (day, ok) => expect(isRealDay(day)).toBe(ok));
});

it("longDay writes the header's date", () => {
  expect(longDay("2026-12-12")).toBe("Saturday, 12 December 2026");
  expect(longDay("2026-11-01")).toBe("Sunday, 1 November 2026");
});

it("joinAnd", () => {
  expect([joinAnd([]), joinAnd(["Ikeja"]), joinAnd(["Ikeja", "Lekki"]), joinAnd(["A", "B", "C"])]).toEqual(["", "Ikeja", "Ikeja and Lekki", "A, B and C"]);
});
