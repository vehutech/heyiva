import "server-only";
import { randomBytes } from "node:crypto";
import type { DraftView } from "@/lib/events";
import { money } from "@/lib/money";
import { audit } from "./audit";
import { db } from "./data/db";
import { factsFor } from "./data/store";
import type { Facts, Product } from "./data/types";
import { can, STOCK_IN_REFUSAL } from "./permissions";
import type { Person, Scope } from "./scope";
import { stockLevels } from "./services/stock";
import { supplierBalances } from "./services/suppliers";

// Stock-in drafts (feature 04). A draft changes nothing; only confirm() records the purchase it describes.

export const DRAFT_MINUTES = 30;
const NOTE = "Nothing is recorded until the person presses Confirm.";

type Line = { productId: string; quantity: number; unitCost: number };

/** The draft's view, computed from the facts as they are now (stock and owed, before and after). */
function view(facts: Facts, scope: Scope, today: string, draftId: string, supplierId: string, lines: Line[]): DraftView {
  const levels = stockLevels(facts, scope, today);
  const supplier = facts.suppliers.find((s) => s.id === supplierId)!;
  const owedNow = supplierBalances(facts, scope, today).suppliers.find((s) => s.supplierId === supplierId)?.balance ?? 0;
  const total = lines.reduce((t, l) => t + l.quantity * l.unitCost, 0);
  return {
    report: "Stock-in draft",
    covers: `${scope.label}, ${today}`,
    branch: scope.label,
    draftId,
    supplier: supplier.name,
    lines: lines.map((l) => {
      const product = facts.products.find((p) => p.id === l.productId)!;
      const stockNow = levels.products.find((r) => r.productId === l.productId)?.quantity ?? 0;
      return {
        product: product.name,
        unit: product.unit,
        quantity: l.quantity,
        unitCost: money(l.unitCost),
        lineTotal: money(l.quantity * l.unitCost),
        stockNow,
        stockAfter: stockNow + l.quantity,
      };
    }),
    total: money(total),
    owedToSupplierNow: money(owedNow),
    owedToSupplierAfter: money(owedNow + total),
    note: NOTE,
  };
}

/** The usual supplier of a product at a branch: the supplier of its most recent purchase there (domain/inventory.md). */
function usualSupplier(facts: Facts, branchId: string, productId: string): string | null {
  const last = facts.purchases.filter((p) => p.branchId === branchId && p.lines.some((l) => l.productId === productId)).at(-1);
  return last?.supplierId ?? null;
}

/** Store a pending draft for products already matched (tools.ts runs Zod, branch, permission and matching first). */
export async function prepare(
  person: Person,
  scope: Scope,
  facts: Facts,
  today: string,
  items: { product: Product; quantity: number }[],
  supplierId: string | null,
): Promise<DraftView | { question: string; suppliers: string[] }> {
  const branchId = scope.branchIds[0];
  const chosen = supplierId ?? usualSupplier(facts, branchId, items[0].product.id);
  if (!chosen) return { question: "Which supplier delivered it?", suppliers: facts.suppliers.map((s) => s.name) };
  const lines = items.map((i) => ({ productId: i.product.id, quantity: i.quantity, unitCost: i.product.unitCost }));
  const id = `drf_${randomBytes(6).toString("hex")}`;
  await (await db()).query(
    "INSERT INTO drafts (id, business_id, branch_id, created_by, supplier_id, lines) VALUES ($1, $2, $3, $4, $5, $6::jsonb)",
    [id, person.businessId, branchId, person.userId, chosen, JSON.stringify(lines)],
  );
  return view(facts, scope, today, id, chosen, lines);
}

export type Decision = { status: number; body: Record<string, unknown> };

type DraftRow = { business_id: string; branch_id: string; supplier_id: string; lines: Line[]; status: string; expired: boolean };

/** Confirm or discard a draft for the signed-in person (feature 04, steps 6 to 8). Every refusal is plain words. */
export async function decide(person: Person, draftId: string, action: "confirm" | "discard", today: string): Promise<Decision> {
  const database = await db();
  const [draft] = await database.query<DraftRow>(
    `SELECT business_id, branch_id, supplier_id, lines, status, created_at < now() - interval '${DRAFT_MINUTES} minutes' AS expired
     FROM drafts WHERE id = $1`,
    [draftId],
  );
  // Another business's draft does not exist, as far as this person can tell.
  if (!draft || draft.business_id !== person.businessId) return { status: 404, body: { error: "This draft does not exist." } };
  if (draft.status !== "pending") return { status: 409, body: { error: `This draft was already ${draft.status}.` } };
  if (draft.expired) return { status: 409, body: { error: "This draft has expired. Ask Iva to prepare it again." } };
  // The same checks as when it was prepared, again now: the person may have lost the permission or the branch.
  const branch = person.branches.find((b) => b.id === draft.branch_id);
  if (!can(person.role, "drafts.stock_in") || !branch) return { status: 403, body: { error: STOCK_IN_REFUSAL } };

  const record = (outcome: string) =>
    audit({ businessDate: today, userId: person.userId, businessId: person.businessId, action: `draft.${action}`, scope: branch.name, detail: { draftId }, outcome });

  if (action === "discard") {
    await database.query(
      "UPDATE drafts SET status = 'discarded', decided_by = $2, decided_at = now() WHERE id = $1 AND status = 'pending'",
      [draftId, person.userId],
    );
    await record("discarded");
    return { status: 200, body: { status: "discarded" } };
  }

  // One transaction; every statement is conditional on the draft still being pending, and the purchase id comes from
  // the draft's id, so two confirms at once can never record the purchase twice.
  const purchaseId = `pur_${draftId}`;
  const lagosNow = `(($2::date + (now() AT TIME ZONE 'Africa/Lagos')::time) AT TIME ZONE 'Africa/Lagos')`;
  await database.transaction([
    {
      text: `INSERT INTO purchases (id, business_id, branch_id, supplier_id, at)
             SELECT $3, business_id, branch_id, supplier_id, ${lagosNow} FROM drafts WHERE id = $1 AND status = 'pending'`,
      params: [draftId, today, purchaseId],
    },
    {
      text: `INSERT INTO purchase_lines (purchase_id, line_no, business_id, product_id, quantity, unit_cost)
             SELECT $2, l.n, d.business_id, l.v->>'productId', (l.v->>'quantity')::integer, (l.v->>'unitCost')::bigint
             FROM drafts d, jsonb_array_elements(d.lines) WITH ORDINALITY AS l(v, n) WHERE d.id = $1 AND d.status = 'pending'`,
      params: [draftId, purchaseId],
    },
    {
      text: "UPDATE drafts SET status = 'confirmed', decided_by = $2, decided_at = now(), purchase_id = $3 WHERE id = $1 AND status = 'pending'",
      params: [draftId, person.userId, purchaseId],
    },
  ]);
  await record("confirmed");

  // Read back from the records, so the figures shown are the ones now stored.
  const facts = await factsFor(person.businessId);
  const scope: Scope = { businessId: person.businessId, branchIds: [draft.branch_id], label: branch.name };
  const levels = stockLevels(facts, scope, today);
  const owed = supplierBalances(facts, scope, today).suppliers.find((s) => s.supplierId === draft.supplier_id)?.balance ?? 0;
  return {
    status: 200,
    body: {
      status: "confirmed",
      stockAfter: draft.lines.map((l) => ({
        product: facts.products.find((p) => p.id === l.productId)!.name,
        quantity: levels.products.find((r) => r.productId === l.productId)?.quantity ?? 0,
      })),
      owedToSupplierAfter: money(owed),
    },
  };
}
