import "server-only";
import type { Period } from "@/lib/dates";
import type { Facts } from "../data/types";
import type { Scope } from "../scope";
import { branchScopes, inPeriod, saleTotal, scoped, sum } from "./facts";

export type SalesFigures = {
  salesCount: number;
  grossSales: number;
  voidedCount: number;
  returnsCount: number;
  returnsValue: number;
  netSales: number;
  paidAtSale: number;
  onAccount: number;
};
export type SalesSummary = SalesFigures & { perBranch?: ({ branch: string } & SalesFigures)[] };

function figures(facts: Facts, scope: Scope, period: Period): SalesFigures {
  const { inScope } = scoped(facts, scope);
  const sales = facts.sales.filter((s) => inScope(s) && inPeriod(s.at, period));
  const completed = sales.filter((s) => s.status === "completed");
  const returns = facts.returns.filter((r) => inScope(r) && inPeriod(r.at, period));
  const grossSales = sum(completed.map(saleTotal));
  const returnsValue = sum(returns.map((r) => r.refund.amount));
  const paidAtSale = sum(completed.flatMap((s) => s.payments.map((p) => p.amount)));
  return {
    salesCount: completed.length,
    grossSales,
    voidedCount: sales.filter((s) => s.status === "voided").length,
    returnsCount: returns.length,
    returnsValue,
    netSales: grossSales - returnsValue,
    paidAtSale,
    onAccount: grossSales - paidAtSale,
  };
}

/** Sales summary for a scope and period (domain/accounting.md). */
export function salesSummary(facts: Facts, scope: Scope, period: Period): SalesSummary {
  const per = branchScopes(scope, scoped(facts, scope).branches);
  return { ...figures(facts, scope, period), ...(per && { perBranch: per.map((b) => ({ branch: b.branch, ...figures(facts, b.scope, period) })) }) };
}
