// Feature 04 and acceptance D1 to D6, through the same runTool the loop uses and the real confirm route.
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/drafts/[id]/route";
import type { DraftView } from "@/lib/events";
import { db } from "@/server/data/db";
import { runTool } from "@/server/iva/tools";
import type { Person } from "@/server/scope";
import { personFor, SESSION_COOKIE, signSession } from "@/server/session";

const TODAY = "2026-12-12";
const SECRET = "d".repeat(32);
let adaeze: Person, tunde: Person, chiamaka: Person, bola: Person;
beforeAll(async () => {
  [adaeze, tunde, chiamaka, bola] = (await Promise.all(["usr_adaeze", "usr_tunde", "usr_chiamaka", "usr_bola"].map(personFor))) as Person[];
});
beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", SECRET);
  vi.stubEnv("DEMO_TODAY", TODAY);
  vi.spyOn(console, "log").mockImplementation(() => undefined); // audit lines
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const json = (r: { content: string }) => JSON.parse(r.content);
const milkInIkeja = async () => json(await runTool(adaeze, "Ikeja", "get_stock_levels", { product: "milk" }, TODAY)).products[0].quantity;
const owedInIkeja = async () => json(await runTool(adaeze, "Ikeja", "get_money_position", {}, TODAY)).owedToSuppliers;

async function draftMilk(person: Person, quantity = 20): Promise<DraftView> {
  const r = await runTool(person, "Ikeja", "prepare_stock_in", { items: [{ product: "cartons of milk", quantity }] }, TODAY);
  return r.draft!;
}

function decide(person: Person, id: string, action: string) {
  const cookie = `${SESSION_COOKIE}=${signSession(person.userId, SECRET, Date.now())}`;
  return POST(new NextRequest(`http://test/api/drafts/${id}`, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ action }) }), {
    params: Promise.resolve({ id }),
  });
}

describe("stock-in drafts", () => {
  it("D1, D2: the draft has the exact figures and changes nothing", async () => {
    const d = await draftMilk(adaeze);
    expect({ ...d, draftId: "x" }).toEqual({
      report: "Stock-in draft",
      covers: "Ikeja, 2026-12-12",
      branch: "Ikeja",
      draftId: "x",
      supplier: "Coastal Distributors",
      lines: [{ product: "Milk 1L (carton of 12)", unit: "carton", quantity: 20, unitCost: { kobo: 1890000, naira: "₦18,900" }, lineTotal: { kobo: 37800000, naira: "₦378,000" }, stockNow: 11, stockAfter: 31 }],
      total: { kobo: 37800000, naira: "₦378,000" },
      owedToSupplierNow: { kobo: 0, naira: "₦0" },
      owedToSupplierAfter: { kobo: 37800000, naira: "₦378,000" },
      note: "Nothing is recorded until the person presses Confirm.",
    });
    expect(d.draftId).toMatch(/^drf_[0-9a-f]{12}$/);
    expect(await milkInIkeja()).toBe(11);
    const res = await decide(adaeze, d.draftId, "discard");
    expect([res.status, await res.json()]).toEqual([200, { status: "discarded" }]);
    expect(await milkInIkeja()).toBe(11);
  });

  it("refuses all branches, no permission, a branch not theirs, and asks about an ambiguous product", async () => {
    const items = [{ product: "milk", quantity: 5 }];
    expect((await runTool(adaeze, "all", "prepare_stock_in", { items }, TODAY)).refusal).toBe("Stock is added to one branch at a time. Say which branch.");
    const c = await runTool(chiamaka, "Ikeja", "prepare_stock_in", { items }, TODAY);
    expect([c.refusal, c.draft]).toEqual(["You do not have permission to add stock. Ask the owner or a manager.", undefined]); // D6
    expect((await runTool(tunde, "Lekki", "prepare_stock_in", { branch: "Ikeja", items }, TODAY)).refusal).toBe("You can only see Lekki. Ikeja is not one of them.");
    const amb = await runTool(adaeze, "Ikeja", "prepare_stock_in", { items: [{ product: "1kg", quantity: 5 }] }, TODAY);
    expect([json(amb).candidates, amb.draft]).toEqual([["Sugar 1kg", "Detergent 1kg"], undefined]);
    const sup = await runTool(adaeze, "Ikeja", "prepare_stock_in", { items, supplier: "Nobody Ltd" }, TODAY);
    expect(json(sup).question).toBe("Which supplier delivered it?");
    const [{ n }] = await (await db()).query<{ n: number }>("SELECT count(*)::int AS n FROM drafts WHERE status = 'pending'");
    expect(n).toBe(0);
  });

  it("only the same business can decide; a draft is decided once", async () => {
    const d = await draftMilk(adaeze, 3);
    expect([(await decide(bola, d.draftId, "confirm")).status]).toEqual([404]);
    const nope = await decide(chiamaka, d.draftId, "confirm");
    expect([nope.status, await nope.json()]).toEqual([403, { error: "You do not have permission to add stock. Ask the owner or a manager." }]);
    expect([(await decide(adaeze, "drf_missing", "confirm")).status]).toEqual([404]);
    expect(await (await decide(adaeze, d.draftId, "discard")).json()).toEqual({ status: "discarded" });
    const twice = await decide(adaeze, d.draftId, "confirm");
    expect([twice.status, await twice.json()]).toEqual([409, { error: "This draft was already discarded." }]);
  });

  it("an expired draft cannot be confirmed", async () => {
    const d = await draftMilk(adaeze, 2);
    await (await db()).query("UPDATE drafts SET created_at = now() - interval '31 minutes' WHERE id = $1", [d.draftId]);
    const res = await decide(adaeze, d.draftId, "confirm");
    expect([res.status, await res.json()]).toEqual([409, { error: "This draft has expired. Ask Iva to prepare it again." }]);
  });

  it("D3 to D5: Confirm records one purchase; stock 31, owed ₦1,194,000; a second confirm is 409", async () => {
    expect((await owedInIkeja()).total.naira).toBe("₦816,000");
    const d = await draftMilk(adaeze);
    const res = await decide(adaeze, d.draftId, "confirm");
    expect([res.status, await res.json()]).toEqual([
      200,
      { status: "confirmed", stockAfter: [{ product: "Milk 1L (carton of 12)", quantity: 31 }], owedToSupplierAfter: { kobo: 37800000, naira: "₦378,000" } },
    ]);
    expect(await milkInIkeja()).toBe(31);
    expect(await owedInIkeja()).toEqual({
      total: { kobo: 119400000, naira: "₦1,194,000" },
      suppliers: [
        { name: "Lagos Grains Ltd", balance: { kobo: 81600000, naira: "₦816,000" } },
        { name: "Coastal Distributors", balance: { kobo: 37800000, naira: "₦378,000" } },
      ],
    });
    // Sales, profit and money do not change.
    expect(json(await runTool(adaeze, "Ikeja", "get_sales_summary", { from: TODAY, to: TODAY }, TODAY)).netSales.naira).toBe("₦812,000");
    const again = await decide(adaeze, d.draftId, "confirm");
    expect([again.status, await again.json()]).toEqual([409, { error: "This draft was already confirmed." }]);
    const rows = await (await db()).query("SELECT p.id, p.supplier_id, to_char(p.at AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD') AS day, l.quantity, l.unit_cost::int AS unit_cost FROM purchases p JOIN purchase_lines l ON l.purchase_id = p.id WHERE p.id LIKE 'pur_drf_%'");
    expect(rows).toEqual([{ id: `pur_${d.draftId}`, supplier_id: "sup_coastal", day: TODAY, quantity: 20, unit_cost: 1890000 }]);
    const audit = await (await db()).query("SELECT action, outcome, scope FROM audit_log WHERE action LIKE 'draft.%' ORDER BY id");
    expect(audit.at(-1)).toEqual({ action: "draft.confirm", outcome: "confirmed", scope: "Ikeja" });
  });
});
