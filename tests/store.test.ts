import { describe, expect, it } from "vitest";
import seedJson from "../data/seed.json";
import { db } from "@/server/data/db";
import { loadSeed } from "@/server/data/load";
import { directory, factsFor } from "@/server/data/store";
import type { Facts, Seed } from "@/server/data/types";

const seed = seedJson as Seed;

/** What factsFor must return: the seed's own rows for one business, in the seed's order, nothing else. */
function fromSeed(businessId: string): Facts {
  const mine = <T extends { businessId: string }>(rows: T[]) => rows.filter((r) => r.businessId === businessId);
  const branchIds = new Set(mine(seed.branches).map((b) => b.id));
  const accountIds = new Set(mine(seed.accounts).map((a) => a.id));
  return {
    business: seed.businesses.find((b) => b.id === businessId)!,
    branches: mine(seed.branches),
    users: mine(seed.users),
    accounts: mine(seed.accounts),
    products: mine(seed.products),
    customers: mine(seed.customers),
    suppliers: mine(seed.suppliers),
    opening: {
      date: seed.opening.date,
      stock: seed.opening.stock.filter((s) => branchIds.has(s.branchId)),
      money: seed.opening.money.filter((m) => accountIds.has(m.accountId)),
      customerBalances: seed.opening.customerBalances.filter((c) => branchIds.has(c.branchId)),
      supplierBalances: seed.opening.supplierBalances.filter((s) => branchIds.has(s.branchId)),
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

describe("the records in Postgres", () => {
  it.each(["biz_adaeze", "biz_bola"])("factsFor(%s) is exactly that business's seed rows, in order", async (id) => {
    expect(await factsFor(id)).toEqual(fromSeed(id));
  });

  it("counts, to be sure the comparison above is not of two empty lists", async () => {
    const f = await factsFor("biz_adaeze");
    expect([f.sales.length, f.purchases.length, f.transfers.length, f.opening.stock.length]).toEqual([424, 25, 62, 24]);
    expect(f.sales.filter((s) => s.status === "voided").every((s) => typeof s.voidedAt === "string")).toBe(true);
    expect(f.sales.filter((s) => s.status === "completed").some((s) => "voidedAt" in s)).toBe(false);
    const b = await factsFor("biz_bola");
    expect([b.branches.map((x) => x.name), b.sales.length, b.purchases.length]).toEqual([["Yaba"], 3, 0]);
  });

  it("refuses an unknown business in plain words", async () => {
    await expect(factsFor("biz_other")).rejects.toThrow('No business with id "biz_other" in the records. Sign in again.');
  });

  it("directory lists every business, branch and user", async () => {
    const d = await directory();
    expect(d.businesses.map((b) => b.name)).toEqual(["Adaeze Stores", "Bola Stores"]);
    expect(d.branches.map((b) => b.name)).toEqual(["Ikeja", "Lekki", "Yaba"]);
    expect(d.users.map((u) => [u.name, u.branchIds])).toEqual([
      ["Adaeze Okafor", ["br_ikeja", "br_lekki"]], ["Tunde Bakare", ["br_lekki"]], ["Chiamaka Eze", ["br_ikeja"]], ["Bola Adeyemi", ["br_yaba"]],
    ]);
  });
});

describe("the database guards the books", () => {
  it("loading the seed again changes nothing and reports every row present", async () => {
    const report = await loadSeed(await db(), seed);
    expect(report.find((r) => r.table === "sales")).toEqual({ table: "sales", expected: 427, found: 427 });
    expect(report.every((r) => r.found === r.expected)).toBe(true);
    expect((await factsFor("biz_adaeze")).sales.length).toBe(424);
  });

  it("refuses a fact that mixes two businesses", async () => {
    // A Bola Stores sale at Adaeze Stores' Ikeja branch: the composite foreign key rejects it.
    await expect(
      (await db()).query(
        "INSERT INTO sales (id, number, business_id, branch_id, at, customer_id, cashier_id, status) VALUES ('sal_x', 'X-1', 'biz_bola', 'br_ikeja', now(), NULL, 'usr_bola', 'completed')",
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("refuses a voided sale without the time it was voided", async () => {
    await expect(
      (await db()).query("UPDATE sales SET status = 'voided' WHERE id = (SELECT id FROM sales WHERE status = 'completed' LIMIT 1)"),
    ).rejects.toThrow(/check constraint/);
  });
});
