import "server-only";
import type { Product } from "../data/types";
import type { Facts } from "../data/types";
import type { Scope } from "../scope";
import { dayOf, scoped, sum } from "./facts";

export type StockRow = {
  productId: string;
  name: string;
  unit: string;
  quantity: number;
  reorderLevel: number;
  low: boolean;
  lowAt: string[];
  valueAtCost: number;
  byBranch?: { branch: string; quantity: number }[];
};
export type StockLevels = { products: StockRow[]; lowCount: number; low: string[]; unitsInStock: number; valueAtCost: number };

/** Stock on hand in the scope as of today, per product of the business (domain/accounting.md, domain/inventory.md). */
export function stockLevels(facts: Facts, scope: Scope, today: string): StockLevels {
  const { branches } = scoped(facts, scope);
  const by = (at: string) => dayOf(at) <= today;
  const at = (branchId: string, productId: string) =>
    sum([
      ...facts.opening.stock.filter((s) => s.branchId === branchId && s.productId === productId).map((s) => s.quantity),
      ...facts.sales
        .filter((s) => s.status === "completed" && s.branchId === branchId && by(s.at))
        .flatMap((s) => s.lines.filter((l) => l.productId === productId).map((l) => -l.quantity)),
      ...facts.returns
        .filter((r) => r.branchId === branchId && by(r.at))
        .flatMap((r) => r.lines.filter((l) => l.productId === productId).map((l) => l.quantity)),
      ...facts.purchases
        .filter((p) => p.branchId === branchId && by(p.at))
        .flatMap((p) => p.lines.filter((l) => l.productId === productId).map((l) => l.quantity)),
      ...facts.stockAdjustments.filter((a) => a.branchId === branchId && a.productId === productId && by(a.at)).map((a) => a.quantity),
    ]);
  const several = branches.length > 1;
  const products: StockRow[] = facts.products.map((p) => {
    const perBranch = branches.map((b) => ({ branch: b.name, quantity: at(b.id, p.id) }));
    const quantity = sum(perBranch.map((b) => b.quantity));
    const lowAt = perBranch.filter((b) => b.quantity <= p.reorderLevel).map((b) => b.branch);
    return {
      productId: p.id,
      name: p.name,
      unit: p.unit,
      quantity,
      reorderLevel: p.reorderLevel,
      low: lowAt.length > 0,
      lowAt,
      ...(several && { byBranch: perBranch }),
      valueAtCost: quantity * p.unitCost,
    };
  });
  const lowRows = products.filter((r) => r.low);
  return {
    products,
    lowCount: lowRows.length,
    low: lowRows.map((r) => (several ? `${r.name} (${r.lowAt.join(", ")})` : r.name)),
    unitsInStock: sum(products.map((r) => r.quantity)),
    valueAtCost: sum(products.map((r) => r.valueAtCost)),
  };
}

const DROPPED = new Set(["the", "of", "a", "an", "some", "carton", "cartons", "bag", "bags", "pack", "packs", "bottle", "bottles", "tube", "tubes"]);
const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !DROPPED.has(w))
    .map((w) => w.replace(/s$/, ""));

export type ProductMatch =
  | { kind: "one"; product: Product }
  | { kind: "several"; products: Product[] }
  | { kind: "none"; categories: string[] };

/** Every word of the query is a word of the name: one supplier, or null (none or several). Same word rule as products. */
export function matchSupplier<T extends { name: string }>(query: string, suppliers: readonly T[]): T | null {
  const q = words(query);
  const found = q.length === 0 ? [] : suppliers.filter((s) => q.every((w) => new Set(words(s.name)).has(w)));
  return found.length === 1 ? found[0] : null;
}

/** Find a product from a person's words by whole words (domain/inventory.md). Never guesses. */
export function matchProducts(query: string, products: readonly Product[]): ProductMatch {
  const q = words(query);
  const own = (p: Product) => new Set(words(`${p.name} ${p.category}`));
  const found = q.length === 0 ? [] : products.filter((p) => q.every((w) => own(p).has(w)));
  if (found.length === 1) return { kind: "one", product: found[0] };
  if (found.length > 1) return { kind: "several", products: found };
  const near = products.filter((p) => q.some((w) => own(p).has(w)));
  return { kind: "none", categories: [...new Set((near.length ? near : products).map((p) => p.category))] };
}
