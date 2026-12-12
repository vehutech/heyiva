import "server-only";
import type { Facts } from "../data/types";
import type { Scope } from "../scope";
import { dayOf, scoped, sum } from "./facts";

export type MoneyPosition = {
  asOf: string;
  cashInTill: number;
  cashAtBank: number;
  total: number;
  accounts: { accountId: string; name: string; kind: "till" | "bank"; balance: number }[];
};

/** Money held in the scope's accounts at the end of a day (domain/accounting.md). */
export function moneyPosition(facts: Facts, scope: Scope, asOf: string): MoneyPosition {
  const { inScope } = scoped(facts, scope);
  const by = (at: string) => dayOf(at) <= asOf;
  const into = (id: string) => [
    ...facts.opening.money.filter((m) => m.accountId === id).map((m) => m.amount),
    ...facts.sales.filter((s) => s.status === "completed" && by(s.at)).flatMap((s) => s.payments.filter((p) => p.accountId === id).map((p) => p.amount)),
    ...facts.customerPayments.filter((c) => c.accountId === id && by(c.at)).map((c) => c.amount),
    ...facts.transfers.filter((t) => t.toAccountId === id && by(t.at)).map((t) => t.amount),
  ];
  const outOf = (id: string) => [
    ...facts.returns.filter((r) => r.refund.accountId === id && by(r.at)).map((r) => r.refund.amount),
    ...facts.purchases.filter((p) => p.payment?.accountId === id && by(p.at)).map((p) => p.payment!.amount),
    ...facts.supplierPayments.filter((s) => s.accountId === id && by(s.at)).map((s) => s.amount),
    ...facts.expenses.filter((e) => e.accountId === id && by(e.at)).map((e) => e.amount),
    ...facts.transfers.filter((t) => t.fromAccountId === id && by(t.at)).map((t) => t.amount),
  ];
  const accounts = facts.accounts
    .filter(inScope)
    .map((a) => ({ accountId: a.id, name: a.name, kind: a.kind, balance: sum(into(a.id)) - sum(outOf(a.id)) }));
  const cashInTill = sum(accounts.filter((a) => a.kind === "till").map((a) => a.balance));
  const cashAtBank = sum(accounts.filter((a) => a.kind === "bank").map((a) => a.balance));
  return { asOf, cashInTill, cashAtBank, total: cashInTill + cashAtBank, accounts };
}
