import { beforeAll, describe, expect, it, vi } from "vitest";
import { TOOLS, reportLabel, runTool } from "@/server/iva/tools";
import type { Person } from "@/server/scope";
import { personFor } from "@/server/session";
import * as sales from "@/server/services/sales";

let adaeze: Person, tunde: Person, chiamaka: Person, bola: Person;
beforeAll(async () => {
  [adaeze, tunde, chiamaka, bola] = (await Promise.all(["usr_adaeze", "usr_tunde", "usr_chiamaka", "usr_bola"].map(personFor))) as Person[];
});
const TODAY = "2026-12-12";
const today = { from: TODAY, to: TODAY };
const json = (content: string) => JSON.parse(content);

describe("definitions", () => {
  it("are the eight tools in order (prepare_stock_in last, for the cache), each eager", async () => {
    expect(TOOLS.map((t) => t.name)).toEqual([
      "get_sales_summary", "get_profit_and_loss", "get_money_position", "get_customer_balances", "get_stock_levels", "get_expenses", "compare_expenses", "prepare_stock_in",
    ]);
    expect(TOOLS.every((t) => t.eager_input_streaming === true)).toBe(true);
    expect(reportLabel("get_stock_levels")).toBe("Stock report");
    expect(reportLabel("prepare_stock_in")).toBe("Stock-in draft");
    expect(reportLabel("make_tea")).toBeUndefined();
  });
});

describe("refusals, word for word", () => {
  it("Chiamaka may not see profit and loss", async () => {
    const out = await runTool(chiamaka, "Ikeja", "get_profit_and_loss", today, TODAY);
    const text = "You do not have permission to see the Profit and loss report. Ask the owner to give you access.";
    expect(out).toEqual({ content: JSON.stringify({ refusal: text }), isError: false, refusal: text });
  });

  it.each(["get_money_position", "get_expenses"] as const)("Chiamaka may not use %s", async (name) => {
    const input = name === "get_expenses" ? today : {};
    const report = name === "get_expenses" ? "Expenses report" : "Money report";
    expect((await runTool(chiamaka, "Ikeja", name, input, TODAY)).refusal).toBe(`You do not have permission to see the ${report}. Ask the owner to give you access.`);
  });

  it("Chiamaka cannot see Lekki", async () => {
    expect((await runTool(chiamaka, "Ikeja", "get_sales_summary", { branch: "Lekki", ...today }, TODAY)).refusal).toBe("You can only see Ikeja. Lekki is not one of them.");
  });

  it("Adaeze cannot see Yaba (another business's branch)", async () => {
    expect((await runTool(adaeze, "all", "get_sales_summary", { branch: "Yaba", ...today }, TODAY)).refusal).toBe("You can only see Ikeja and Lekki. Yaba is not one of them.");
  });

  it("the branch check comes before the permission check", async () => {
    expect((await runTool(chiamaka, "Ikeja", "get_profit_and_loss", { branch: "Lekki", ...today }, TODAY)).refusal).toBe("You can only see Ikeja. Lekki is not one of them.");
  });

  it.each([
    [{ from: "2026-12-10", to: "2026-12-01" }, "The first day must be on or before the last day."],
    [{ from: "2026-10-31", to: "2026-11-05" }, "The records cover 2026-11-01 to 2026-12-12. Ask about a day in that range."],
    [{ from: "2026-12-12", to: "2026-12-13" }, "The records cover 2026-11-01 to 2026-12-12. Ask about a day in that range."],
  ])("records range %j", async (period, text) => {
    expect((await runTool(adaeze, "all", "get_sales_summary", period, TODAY)).refusal).toBe(text);
  });

  it("compare_expenses checks both periods", async () => {
    const out = await runTool(adaeze, "all", "compare_expenses", { current: { from: "2026-12-01", to: "2026-12-12" }, previous: { from: "2026-10-01", to: "2026-10-31" } }, TODAY);
    expect(out.refusal).toBe("The records cover 2026-11-01 to 2026-12-12. Ask about a day in that range.");
  });
});

describe("invalid input fails Zod and runs no service", () => {
  it.each([
    [{ from: "yesterday", to: "2026-12-12" }, "Invalid input: from: Invalid date"],
    [{ from: "2026-11-31", to: "2026-12-12" }, "Invalid input: from: Invalid date"],
    [{ from: "2026-12-12", to: "2026-12-12", shop: "Ikeja" }, "Invalid input: Unrecognized key(s) in object: 'shop'"],
    [{ to: "2026-12-12" }, "Invalid input: from: Required"],
  ])("%j", async (input, text) => {
    const spy = vi.spyOn(sales, "salesSummary");
    expect(await runTool(adaeze, "all", "get_sales_summary", input, TODAY)).toEqual({ content: text, isError: true });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("an unknown tool runs nothing", async () => {
    expect(await runTool(adaeze, "all", "make_tea", {}, TODAY)).toEqual({ content: "Unknown tool make_tea.", isError: true });
  });

  it("prepare_stock_in: quantity 0 fails Zod and makes no draft", async () => {
    const r = await runTool(adaeze, "Ikeja", "prepare_stock_in", { items: [{ product: "milk", quantity: 0 }] }, TODAY);
    expect([r.isError, r.content.startsWith("Invalid input: items.0.quantity:"), r.draft]).toEqual([true, true, undefined]);
  });
});

describe("results", () => {
  it("A1: sales today for All branches, with each branch", async () => {
    const out = await runTool(adaeze, "all", "get_sales_summary", today, TODAY);
    const r = json(out.content);
    expect(out.source).toEqual({ label: "Sales report", covers: "All branches (Ikeja and Lekki), 2026-12-12" });
    expect(r.netSales).toEqual({ kobo: 124850000, naira: "₦1,248,500" });
    expect(r.perBranch.map((b: { branch: string; netSales: { naira: string } }) => [b.branch, b.netSales.naira])).toEqual([["Ikeja", "₦812,000"], ["Lekki", "₦436,500"]]);
  });

  it("Tunde's all is his one branch, Lekki", async () => {
    const r = json((await runTool(tunde, "Lekki", "get_sales_summary", { branch: "all", ...today }, TODAY)).content);
    expect([r.covers, r.netSales.naira, r.perBranch]).toEqual(["Lekki, 2026-12-12", "₦436,500", undefined]);
  });

  it("Bola: every tool reads only Bola Stores and covers starts with its name", async () => {
    const period = { from: "2026-12-01", to: TODAY };
    const calls: [string, unknown][] = [
      ["get_sales_summary", today], ["get_profit_and_loss", period], ["get_money_position", {}], ["get_customer_balances", {}],
      ["get_stock_levels", {}], ["get_expenses", period], ["compare_expenses", { current: period, previous: { from: "2026-11-01", to: "2026-11-30" } }],
    ];
    for (const [name, input] of calls) {
      const r = json((await runTool(bola, "Yaba", name, input, TODAY)).content);
      expect(r.covers.startsWith("Bola Stores")).toBe(true);
      expect(JSON.stringify(r)).not.toMatch(/Ikeja|Lekki|Adaeze|branch/i);
    }
    expect(json((await runTool(bola, "Yaba", "get_sales_summary", today, TODAY)).content).netSales.naira).toBe("₦315,000");
  });

  it("A4 and A6: customers owe and money at the bank", async () => {
    const c = json((await runTool(adaeze, "all", "get_customer_balances", {}, TODAY)).content);
    expect([c.covers, c.customersOwing, c.totalOwed.naira, c.customers[0].name, c.customers[0].balance.naira])
      .toEqual(["All branches (Ikeja and Lekki), end of 2026-12-12", 4, "₦1,181,150", "Mama Ngozi Provisions", "₦561,300"]);
    const m = json((await runTool(adaeze, "all", "get_money_position", {}, TODAY)).content);
    expect([m.cashAtBank.naira, m.cashInTill.naira, m.total.naira, m.owedToSuppliers.total.naira]).toEqual(["₦9,305,400", "₦186,000", "₦9,491,400", "₦816,000"]);
  });

  it("A5: compare expenses", async () => {
    const r = json((await runTool(adaeze, "all", "compare_expenses", { current: { from: "2026-12-01", to: TODAY }, previous: { from: "2026-11-01", to: "2026-11-30" } }, TODAY)).content);
    expect(r.covers).toBe("All branches (Ikeja and Lekki), 2026-12-01 to 2026-12-12 compared with 2026-11-01 to 2026-11-30");
    expect([r.current.covers, r.current.total.naira, r.previous.total.naira, r.difference]).toEqual([
      "All branches (Ikeja and Lekki), 2026-12-01 to 2026-12-12", "₦554,000", "₦1,270,000", { kobo: -71600000, naira: "-₦716,000" },
    ]);
  });

  it("A3 and T2: what is low", async () => {
    const all = json((await runTool(adaeze, "all", "get_stock_levels", {}, TODAY)).content);
    expect([all.covers, all.lowCount]).toEqual(["All branches (Ikeja and Lekki), now", 8]);
    const lekki = json((await runTool(tunde, "Lekki", "get_stock_levels", {}, TODAY)).content);
    expect(lekki.products.filter((p: { low: boolean }) => p.low).map((p: { name: string }) => p.name)).toEqual([
      "Rice 50kg", "Semovita 10kg", "Milk 1L (carton of 12)", "Bottled water (pack of 12)", "Toothpaste 140g",
    ]);
  });

  it("C2: one product, with totals for that row", async () => {
    const out = await runTool(chiamaka, "Ikeja", "get_stock_levels", { product: "cartons of milk" }, TODAY);
    const r = json(out.content);
    expect([r.covers, r.unitsInStock, r.products.length, r.products[0].name, r.products[0].quantity, r.products[0].unit, "productId" in r.products[0]])
      .toEqual(["Ikeja, now", 11, 1, "Milk 1L (carton of 12)", 11, "carton", false]);
  });

  it("several matches ask which; none lists categories; neither is a source", async () => {
    const several = await runTool(adaeze, "all", "get_stock_levels", { product: "1kg" }, TODAY);
    expect(json(several.content)).toEqual({ report: "Stock report", covers: "All branches (Ikeja and Lekki), now", candidates: ["Sugar 1kg", "Detergent 1kg"], question: "Which one do you mean?" });
    const none = await runTool(adaeze, "all", "get_stock_levels", { product: "  the cartons " }, TODAY);
    expect(json(none.content)).toEqual({ report: "Stock report", covers: "All branches (Ikeja and Lekki), now", notFound: "the cartons", categories: ["Grains", "Cooking", "Drinks", "Household"] });
    expect([several.source, none.source]).toEqual([undefined, undefined]);
  });
});
