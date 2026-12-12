import "server-only";
import type { Period } from "@/lib/dates";
import type { Facts } from "../data/types";
import type { Scope } from "../scope";
import { branchScopes, inPeriod, scoped, sum } from "./facts";
import { salesSummary } from "./sales";

export type ProfitFigures = {
  netSales: number;
  costOfGoodsSold: number;
  grossProfit: number;
  stockWrittenOff: number;
  expenses: number;
  netProfit: number;
};
export type ProfitAndLoss = ProfitFigures & {
  perBranch?: { branch: string; netSales: number; grossProfit: number; netProfit: number }[];
};

function figures(facts: Facts, scope: Scope, period: Period): ProfitFigures {
  const { inScope, product } = scoped(facts, scope);
  const here = <T extends { branchId: string; at: string }>(rows: readonly T[]) =>
    rows.filter((r) => inScope(r) && inPeriod(r.at, period));
  const { netSales } = salesSummary(facts, scope, period);
  const soldCost = sum(
    here(facts.sales)
      .filter((s) => s.status === "completed")
      .flatMap((s) => s.lines.map((l) => l.quantity * product(l.productId).unitCost)),
  );
  const returnedCost = sum(here(facts.returns).flatMap((r) => r.lines.map((l) => l.quantity * product(l.productId).unitCost)));
  const costOfGoodsSold = soldCost - returnedCost;
  const grossProfit = netSales - costOfGoodsSold;
  const stockWrittenOff = sum(here(facts.stockAdjustments).map((a) => -a.quantity * product(a.productId).unitCost));
  const expenses = sum(here(facts.expenses).map((e) => e.amount));
  return { netSales, costOfGoodsSold, grossProfit, stockWrittenOff, expenses, netProfit: grossProfit - stockWrittenOff - expenses };
}

/** Profit and loss for a scope and period (domain/accounting.md). */
export function profitAndLoss(facts: Facts, scope: Scope, period: Period): ProfitAndLoss {
  const per = branchScopes(scope, scoped(facts, scope).branches);
  return {
    ...figures(facts, scope, period),
    ...(per && {
      perBranch: per.map((b) => {
        const f = figures(facts, b.scope, period);
        return { branch: b.branch, netSales: f.netSales, grossProfit: f.grossProfit, netProfit: f.netProfit };
      }),
    }),
  };
}
