import "server-only";
import type { Period } from "@/lib/dates";
import type { Branch, Facts, Product, Sale } from "../data/types";
import type { Scope } from "../scope";

/** Day of a fact: the first 10 characters of its Lagos-time timestamp. */
export const dayOf = (at: string) => at.slice(0, 10);
export const inPeriod = (at: string, p: Period) => dayOf(at) >= p.from && dayOf(at) <= p.to;
export const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
export const saleTotal = (s: Sale) => sum(s.lines.map((l) => l.quantity * l.unitPrice));

/**
 * The scope's branches (seed order) and product lookup over facts read once per tool call (store.factsFor).
 * The facts must be the scope's own business: anything else is a bug, and nothing is computed.
 */
export function scoped(facts: Facts, scope: Scope) {
  if (facts.business.id !== scope.businessId) {
    throw new Error(`These records belong to ${facts.business.name}, not the business being asked about. Nothing was read.`);
  }
  const branches: Branch[] = facts.branches.filter((b) => scope.branchIds.includes(b.id));
  if (branches.length !== scope.branchIds.length) {
    throw new Error(`Scope names a branch that is not in ${facts.business.name}. Sign in again.`);
  }
  const inScope = (r: { branchId: string }) => scope.branchIds.includes(r.branchId);
  const products = new Map<string, Product>(facts.products.map((p) => [p.id, p]));
  const product = (id: string) => {
    const p = products.get(id);
    if (!p) throw new Error(`Product ${id} is missing from ${facts.business.name}'s records.`);
    return p;
  };
  return { facts, branches, inScope, product };
}

/** A single-branch scope for each branch, for perBranch figures (only when the scope has several). */
export const branchScopes = (scope: Scope, branches: Branch[]): { branch: string; scope: Scope }[] | undefined =>
  branches.length > 1
    ? branches.map((b) => ({ branch: b.name, scope: { businessId: scope.businessId, branchIds: [b.id], label: b.name } }))
    : undefined;
