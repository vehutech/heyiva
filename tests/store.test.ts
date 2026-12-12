import { describe, expect, it } from "vitest";
import { factsFor } from "@/server/data/store";
import type { Facts } from "@/server/data/types";

const owned = (f: Facts) => [
  ...f.branches, ...f.users, ...f.accounts, ...f.products, ...f.customers, ...f.suppliers, ...f.sales, ...f.returns,
  ...f.customerPayments, ...f.purchases, ...f.supplierPayments, ...f.expenses, ...f.transfers, ...f.stockAdjustments,
];

describe("factsFor", () => {
  it("gives Adaeze Stores exactly its own facts", () => {
    const f = factsFor("biz_adaeze");
    expect(f.business.name).toBe("Adaeze Stores");
    expect(f.branches.map((b) => b.name)).toEqual(["Ikeja", "Lekki"]);
    expect([f.users.length, f.accounts.length, f.products.length, f.customers.length, f.suppliers.length]).toEqual([3, 4, 12, 4, 3]);
    expect([f.sales.length, f.returns.length, f.customerPayments.length, f.purchases.length]).toEqual([424, 4, 22, 25]);
    expect([f.supplierPayments.length, f.expenses.length, f.transfers.length, f.stockAdjustments.length]).toEqual([12, 28, 62, 2]);
    expect(f.opening.date).toBe("2026-11-01");
    const o = f.opening;
    expect([o.stock.length, o.money.length, o.customerBalances.length, o.supplierBalances.length]).toEqual([24, 4, 2, 1]);
  });

  it("gives Bola Stores exactly its own facts", () => {
    const f = factsFor("biz_bola");
    expect(f.branches.map((b) => b.name)).toEqual(["Yaba"]);
    expect([f.users.length, f.accounts.length, f.products.length, f.sales.length, f.purchases.length]).toEqual([1, 2, 2, 3, 0]);
    const o = f.opening;
    expect([o.stock.length, o.money.length, o.customerBalances.length, o.supplierBalances.length]).toEqual([2, 2, 0, 0]);
  });

  it("never mixes two businesses", () => {
    for (const id of ["biz_adaeze", "biz_bola"]) {
      const f = factsFor(id);
      expect(owned(f).filter((x) => x.businessId !== id)).toEqual([]);
      const branchIds = new Set(f.branches.map((b) => b.id));
      const accountIds = new Set(f.accounts.map((a) => a.id));
      const productIds = new Set(f.products.map((p) => p.id));
      expect(f.opening.stock.every((s) => branchIds.has(s.branchId) && productIds.has(s.productId))).toBe(true);
      expect(f.opening.money.every((m) => accountIds.has(m.accountId))).toBe(true);
      expect(f.sales.every((s) => branchIds.has(s.branchId) && s.lines.every((l) => productIds.has(l.productId)))).toBe(true);
    }
  });

  it("refuses an unknown business in plain words", () => {
    expect(() => factsFor("biz_other")).toThrow('No business with id "biz_other" in the demo data. Sign in again.');
  });
});
