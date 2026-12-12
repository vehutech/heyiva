import "server-only";
import seedJson from "../../../data/seed.json";
import type { Facts, Id, Seed, User } from "./types";

// JSON imports widen string unions (role, kind, status) to string, so the file is typed by assertion.
// types.ts mirrors the generator's own types (tools/generate-seed.ts); tests/store.test.ts checks the partition.
const seed = seedJson as Seed;

function partition(business: Seed["businesses"][number]): Facts {
  const mine = <T extends { businessId: Id }>(rows: T[]) => rows.filter((r) => r.businessId === business.id);
  const branchIds = new Set(mine(seed.branches).map((b) => b.id));
  const accountIds = new Set(mine(seed.accounts).map((a) => a.id));
  const { opening } = seed;
  return {
    business,
    branches: mine(seed.branches),
    users: mine(seed.users),
    accounts: mine(seed.accounts),
    products: mine(seed.products),
    customers: mine(seed.customers),
    suppliers: mine(seed.suppliers),
    opening: {
      date: opening.date,
      stock: opening.stock.filter((s) => branchIds.has(s.branchId)),
      money: opening.money.filter((m) => accountIds.has(m.accountId)),
      customerBalances: opening.customerBalances.filter((c) => branchIds.has(c.branchId)),
      supplierBalances: opening.supplierBalances.filter((s) => branchIds.has(s.branchId)),
    },
    sales: mine(seed.sales),
    returns: mine(seed.returns),
    customerPayments: mine(seed.customerPayments),
    purchases: mine(seed.purchases),
    supplierPayments: mine(seed.supplierPayments),
    expenses: mine(seed.expenses),
    transfers: mine(seed.transfers),
    stockAdjustments: mine(seed.stockAdjustments),
  };
}

// Facts split by business once at load. These are facts, not derived figures: services compute from them each call.
const byBusiness = new Map(seed.businesses.map((b) => [b.id, partition(b)]));

/** The facts of one business. The id must come from the session, never from a question or the model. */
export function factsFor(businessId: Id): Facts {
  const facts = byBusiness.get(businessId);
  if (!facts) throw new Error(`No business with id "${businessId}" in the demo data. Sign in again.`);
  return facts;
}

/** Every demo user, for the sign-in page and the session. Users carry their own business id. */
export function demoUsers(): readonly User[] {
  return seed.users;
}

/** The first day of records (seed.meta.periodStart): no period may start before it. */
export function recordsStart(): string {
  return seed.meta.periodStart;
}

/** Every branch name in the demo world, for the scripted model's "branch if named" (specs/testing.md) only. */
export function demoBranchNames(): string[] {
  return seed.branches.map((b) => b.name);
}
