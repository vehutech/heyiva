import "server-only";
import type { Facts } from "../data/types";
import type { Scope } from "../scope";
import { dayOf, saleTotal, scoped, sum } from "./facts";

export type CustomerBalances = {
  asOf: string;
  customersOwing: number;
  totalOwed: number;
  customers: { customerId: string; name: string; balance: number; creditLimit: number }[];
};

/** What customers owe across the scope's branches at the end of a day, largest first (domain/accounting.md). */
export function customerBalances(facts: Facts, scope: Scope, asOf: string): CustomerBalances {
  const { inScope } = scoped(facts, scope);
  const here = <T extends { branchId: string; customerId: string | null; at: string }>(rows: readonly T[], id: string) =>
    rows.filter((r) => r.customerId === id && inScope(r) && dayOf(r.at) <= asOf);
  // Returns name a sale, not a customer: a refund to account belongs to that sale's customer.
  const saleCustomer = new Map(facts.sales.map((s) => [s.id, s.customerId]));
  const customers = facts.customers
    .map((c) => {
      const opening = facts.opening.customerBalances.filter((o) => o.customerId === c.id && inScope(o)).map((o) => o.amount);
      const credit = here(facts.sales, c.id).filter((s) => s.status === "completed").map((s) => saleTotal(s) - sum(s.payments.map((p) => p.amount)));
      const refunds = facts.returns
        .filter((r) => r.refund.method === "account" && saleCustomer.get(r.saleId) === c.id && inScope(r) && dayOf(r.at) <= asOf)
        .map((r) => r.refund.amount);
      const paid = here(facts.customerPayments, c.id).map((p) => p.amount);
      return { customerId: c.id, name: c.name, balance: sum(opening) + sum(credit) - sum(refunds) - sum(paid), creditLimit: c.creditLimit };
    })
    .filter((c) => c.balance > 0)
    .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
  return { asOf, customersOwing: customers.length, totalOwed: sum(customers.map((c) => c.balance)), customers };
}
