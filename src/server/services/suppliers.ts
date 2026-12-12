import "server-only";
import type { Facts } from "../data/types";
import type { Scope } from "../scope";
import { dayOf, scoped, sum } from "./facts";

export type SupplierBalances = {
  asOf: string;
  totalOwed: number;
  suppliers: { supplierId: string; name: string; balance: number }[];
};

/** What the business owes its suppliers across the scope's branches at the end of a day (domain/accounting.md). */
export function supplierBalances(facts: Facts, scope: Scope, asOf: string): SupplierBalances {
  const { inScope } = scoped(facts, scope);
  const here = <T extends { branchId: string; supplierId: string; at: string }>(rows: readonly T[], id: string) =>
    rows.filter((r) => r.supplierId === id && inScope(r) && dayOf(r.at) <= asOf);
  const suppliers = facts.suppliers
    .map((s) => {
      const opening = facts.opening.supplierBalances.filter((o) => o.supplierId === s.id && inScope(o)).map((o) => o.amount);
      const owed = here(facts.purchases, s.id).map((p) => sum(p.lines.map((l) => l.quantity * l.unitCost)) - (p.payment?.amount ?? 0));
      const paid = here(facts.supplierPayments, s.id).map((p) => p.amount);
      return { supplierId: s.id, name: s.name, balance: sum(opening) + sum(owed) - sum(paid) };
    })
    .filter((s) => s.balance > 0)
    .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
  return { asOf, totalOwed: sum(suppliers.map((s) => s.balance)), suppliers };
}
