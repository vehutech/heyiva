import { describe, expect, it } from "vitest";
import expected from "../specs/expected-answers.json";
import { periods } from "@/lib/dates";
import { factsFor } from "@/server/data/store";
import type { Scope } from "@/server/scope";
import { customerBalances } from "@/server/services/customers";
import { compareExpenses, expenses } from "@/server/services/expenses";
import { moneyPosition } from "@/server/services/money";
import { profitAndLoss } from "@/server/services/profit";
import { salesSummary } from "@/server/services/sales";
import { matchProducts, stockLevels } from "@/server/services/stock";
import { supplierBalances } from "@/server/services/suppliers";

// Every case comes from looping over the answer key, so nothing is missed (specs/testing.md).
const PERIODS = ["today", "thisMonth", "lastMonth"] as const;
const p = periods(expected.demoToday);
const businesses = { adaeze: "biz_adaeze", bola: "biz_bola" } as const;

function scopeOf(businessId: string, key: string): Scope {
  const branchIds = key === "all" ? factsFor(businessId).branches.map((b) => b.id) : [key];
  return { businessId, branchIds, label: key };
}

const cases = [
  ...Object.entries(expected.adaeze).map(([key, answers]) => ({ key, businessId: businesses.adaeze, answers })),
  ...Object.entries(expected.bola).map(([key, answers]) => ({ key, businessId: businesses.bola, answers })),
].map(({ key, businessId, answers }) => ({ name: `${businessId} ${key}`, scope: scopeOf(businessId, key), answers }));
const branchId = (scope: Scope, name: string) => factsFor(scope.businessId).branches.find((x) => x.name === name)!.id as "br_ikeja" | "br_lekki";

describe.each(cases)("$name", ({ scope, answers }) => {
  it.each(PERIODS)("sales %s", (k) => {
    const { perBranch, ...got } = salesSummary(scope, p[k]);
    const want = answers.sales[k];
    expect({ from: want.from, to: want.to, ...got }).toEqual(want);
    for (const b of perBranch ?? []) {
      const own = expected.adaeze[branchId(scope, b.branch)].sales[k];
      expect({ from: own.from, to: own.to, ...b }).toEqual({ branch: b.branch, ...own });
    }
    expect(perBranch?.length).toBe(scope.branchIds.length > 1 ? scope.branchIds.length : undefined);
  });

  it.each(PERIODS)("profit and loss %s", (k) => {
    const { perBranch, ...got } = profitAndLoss(scope, p[k]);
    const want = answers.profitAndLoss[k];
    expect({ from: want.from, to: want.to, ...got }).toEqual(want);
    for (const b of perBranch ?? []) {
      const own = expected.adaeze[branchId(scope, b.branch)].profitAndLoss[k];
      expect(b).toEqual({ branch: b.branch, netSales: own.netSales, grossProfit: own.grossProfit, netProfit: own.netProfit });
    }
  });
});

describe.each(cases)("$name expenses", ({ scope, answers }) => {
  it.each(PERIODS)("expenses %s", (k) => {
    const got = expenses(scope, p[k]);
    const want = answers.expenses[k];
    expect(got.total).toBe(want.total);
    expect(got.byCategory.map((c) => [c.category, c.total])).toEqual(Object.entries(want.byCategory));
  });

  it("this month compared with last month", () => {
    const got = compareExpenses(scope, p.thisMonth, p.lastMonth);
    expect([got.current.total, got.previous.total]).toEqual([answers.expenses.thisMonth.total, answers.expenses.lastMonth.total]);
    expect(got.difference).toBe(answers.expenses.thisMonth.total - answers.expenses.lastMonth.total);
  });
});

it("A5: Adaeze Stores spent exactly 71,600,000 kobo less this month than last", () => {
  const all = scopeOf("biz_adaeze", "all");
  expect(compareExpenses(all, p.thisMonth, p.lastMonth).difference).toBe(-71600000);
});

describe.each(cases)("$name as of today", ({ scope, answers }) => {
  it("money position", () => expect(moneyPosition(scope, expected.demoToday)).toEqual(answers.moneyToday));
  it("customer balances", () => expect(customerBalances(scope, expected.demoToday)).toEqual(answers.customersToday));
  it("supplier balances", () => expect(supplierBalances(scope, expected.demoToday)).toEqual(answers.suppliersToday));
  it("stock now", () => expect(stockLevels(scope, expected.demoToday)).toEqual(answers.stockNow));
});

describe("All branches is the sum of the branches", () => {
  it.each(PERIODS)("sales and profit %s", (k) => {
    const all = scopeOf("biz_adaeze", "all");
    const parts = all.branchIds.map((id) => scopeOf("biz_adaeze", id));
    const s = salesSummary(all, p[k]);
    const pl = profitAndLoss(all, p[k]);
    for (const f of ["salesCount", "grossSales", "voidedCount", "returnsCount", "returnsValue", "netSales", "paidAtSale", "onAccount"] as const) {
      expect(s[f]).toBe(parts.reduce((t, x) => t + salesSummary(x, p[k])[f], 0));
    }
    for (const f of ["netSales", "costOfGoodsSold", "grossProfit", "stockWrittenOff", "expenses", "netProfit"] as const) {
      expect(pl[f]).toBe(parts.reduce((t, x) => t + profitAndLoss(x, p[k])[f], 0));
    }
  });

  it("money, customers and suppliers", () => {
    const all = scopeOf("biz_adaeze", "all");
    const parts = all.branchIds.map((id) => scopeOf("biz_adaeze", id));
    const total = (f: (s: Scope) => number) => parts.reduce((t, x) => t + f(x), 0);
    const day = expected.demoToday;
    const m = moneyPosition(all, day);
    for (const f of ["cashInTill", "cashAtBank", "total"] as const) expect(m[f]).toBe(total((s) => moneyPosition(s, day)[f]));
    expect(customerBalances(all, day).totalOwed).toBe(total((s) => customerBalances(s, day).totalOwed));
    expect(supplierBalances(all, day).totalOwed).toBe(total((s) => supplierBalances(s, day).totalOwed));
    for (const k of PERIODS) expect(expenses(all, p[k]).total).toBe(total((s) => expenses(s, p[k]).total));
    const st = stockLevels(all, day);
    expect(st.unitsInStock).toBe(total((s) => stockLevels(s, day).unitsInStock));
    expect(st.valueAtCost).toBe(total((s) => stockLevels(s, day).valueAtCost));
    for (const row of st.products) expect(row.byBranch!.map((b) => b.quantity).reduce((a, b) => a + b, 0)).toBe(row.quantity);
  });
});

describe("matchProducts (domain/inventory.md)", () => {
  const products = factsFor("biz_adaeze").products;
  const names = (q: string) => {
    const m = matchProducts(q, products);
    return m.kind === "one" ? [m.product.name] : m.kind === "several" ? m.products.map((p) => p.name) : m;
  };
  it.each([
    ["paste", ["Tomato paste (carton of 50)"]],
    ["cartons of milk", ["Milk 1L (carton of 12)"]],
    ["milk", ["Milk 1L (carton of 12)"]],
    ["rice", ["Rice 50kg"]],
    ["the 50kg rice", ["Rice 50kg"]],
    ["Toothpaste", ["Toothpaste 140g"]],
    ["1kg", ["Sugar 1kg", "Detergent 1kg"]],
  ])("%s", (q, want) => expect(names(q)).toEqual(want));

  it("no words left after dropping is not found, with every category", () =>
    expect(matchProducts("the cartons", products)).toEqual({ kind: "none", categories: ["Grains", "Cooking", "Drinks", "Household"] }));

  it("not found lists categories of products sharing a word", () =>
    expect(matchProducts("rice flour", products)).toEqual({ kind: "none", categories: ["Grains"] }));
});
