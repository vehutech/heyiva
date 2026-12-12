import "server-only";
import type { Period } from "@/lib/dates";
import type { Facts } from "../data/types";
import type { Scope } from "../scope";
import { inPeriod, scoped, sum } from "./facts";

export type Expenses = { total: number; byCategory: { category: string; total: number }[] };
export type ExpenseComparison = { current: Expenses; previous: Expenses; difference: number };

/** Expenses in a period: the total and each category's total, largest first (domain/accounting.md). */
export function expenses(facts: Facts, scope: Scope, period: Period): Expenses {
  const { inScope } = scoped(facts, scope);
  const rows = facts.expenses.filter((e) => inScope(e) && inPeriod(e.at, period));
  const totals = new Map<string, number>();
  for (const e of rows) totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount);
  const byCategory = [...totals]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
  return { total: sum(rows.map((e) => e.amount)), byCategory };
}

/** Two periods' expenses and the difference, current minus previous (negative: less was spent). */
export function compareExpenses(facts: Facts, scope: Scope, current: Period, previous: Period): ExpenseComparison {
  const c = expenses(facts, scope, current);
  const p = expenses(facts, scope, previous);
  return { current: c, previous: p, difference: c.total - p.total };
}
