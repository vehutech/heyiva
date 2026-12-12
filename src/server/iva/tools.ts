import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { demoToday, isRealDay, type Period } from "@/lib/dates";
import type { DraftView, Source, ToolName } from "@/lib/events";
import { money } from "@/lib/money";
import { factsFor } from "../data/store";
import type { Facts } from "../data/types";
import { prepare } from "../drafts";
import { can, reportRefusal, STOCK_IN_REFUSAL, type Permission } from "../permissions";
import { resolveScope, type Person, type Scope } from "../scope";
import { customerBalances } from "../services/customers";
import { compareExpenses, expenses, type Expenses } from "../services/expenses";
import { moneyPosition } from "../services/money";
import { profitAndLoss } from "../services/profit";
import { salesSummary, type SalesFigures } from "../services/sales";
import { matchProducts, matchSupplier, stockLevels, type StockRow } from "../services/stock";
import { supplierBalances } from "../services/suppliers";

export type { ToolName } from "@/lib/events";

// ── Definitions, verbatim from specs/features/03-business-tools.md (order and text keep the prompt cache warm) ──

const branch = { type: "string", description: 'A branch name, or "all" for all of the person\'s branches. Leave out to use their working branch.' };
const day = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" };

// Typed as the SDK's tool type (not `as const`, whose readonly arrays the SDK does not accept).
export const TOOLS: Anthropic.Beta.BetaTool[] = [
  { name: "get_sales_summary", eager_input_streaming: true,
    description: "Sales for a period: number of sales, gross sales, voided sales (counted only), returns, net sales and the part sold on credit. Use for any question about selling, sales or takings. Net sales is what was sold. With several branches it also gives each branch's figures.",
    input_schema: { type: "object", properties: { branch, from: { ...day, description: "First day, inclusive." }, to: { ...day, description: "Last day, inclusive." } }, required: ["from", "to"], additionalProperties: false } },
  { name: "get_profit_and_loss", eager_input_streaming: true,
    description: "Profit and loss for a period: net sales, cost of goods sold, gross profit, stock written off, expenses and net profit.",
    input_schema: { type: "object", properties: { branch, from: day, to: day }, required: ["from", "to"], additionalProperties: false } },
  { name: "get_money_position", eager_input_streaming: true,
    description: "Money held at the end of today: cash in the till, money at the bank, the total, each account, and what the business owes its suppliers.",
    input_schema: { type: "object", properties: { branch }, additionalProperties: false } },
  { name: "get_customer_balances", eager_input_streaming: true,
    description: "Customers who owe the business money at the end of today, largest first, with each one's credit limit and the total owed. A credit limit applies at each branch separately, so across all branches a balance can be above it without the customer being over their limit.",
    input_schema: { type: "object", properties: { branch }, additionalProperties: false } },
  { name: "get_stock_levels", eager_input_streaming: true,
    description: "Stock on hand now: quantity of each product in its unit, its reorder level, where it is low, and value at cost. Give product to ask about one product (words like \"milk\" or \"50kg rice\").",
    input_schema: { type: "object", properties: { branch, product: { type: "string" } }, additionalProperties: false } },
  { name: "get_expenses", eager_input_streaming: true,
    description: "Expenses for a period: the total and the total for each category.",
    input_schema: { type: "object", properties: { branch, from: day, to: day }, required: ["from", "to"], additionalProperties: false } },
  { name: "compare_expenses", eager_input_streaming: true,
    description: "Compares expenses in two periods: each period's total and categories, and the difference (current minus previous; negative means less was spent).",
    input_schema: { type: "object", properties: { branch,
      current: { type: "object", properties: { from: day, to: day }, required: ["from", "to"], additionalProperties: false },
      previous: { type: "object", properties: { from: day, to: day }, required: ["from", "to"], additionalProperties: false } },
      required: ["current", "previous"], additionalProperties: false } },
  // milestone 2: appended last, so milestone 1's cache prefix is unchanged
  { name: "prepare_stock_in", eager_input_streaming: true,
    description: "Prepares a stock-in draft: goods received into one branch from a supplier. It changes nothing; the person must press Confirm. Quantities are in each product's unit (\"20 cartons of milk\" is quantity 20). Leave supplier out to use the product's usual supplier at that branch.",
    input_schema: { type: "object", properties: { branch,
      items: { type: "array", minItems: 1, maxItems: 10, items: { type: "object", properties: { product: { type: "string" }, quantity: { type: "integer", minimum: 1, maximum: 10000 } }, required: ["product", "quantity"], additionalProperties: false } },
      supplier: { type: "string" } }, required: ["items"], additionalProperties: false } },
];

// ── Zod mirrors of the schemas ──

const zDay = z.string().refine(isRealDay, "Invalid date");
const zBranch = z.string().optional();
const zPeriod = { from: zDay, to: zDay };
const INPUTS = {
  get_sales_summary: z.object({ branch: zBranch, ...zPeriod }).strict(),
  get_profit_and_loss: z.object({ branch: zBranch, ...zPeriod }).strict(),
  get_money_position: z.object({ branch: zBranch }).strict(),
  get_customer_balances: z.object({ branch: zBranch }).strict(),
  get_stock_levels: z.object({ branch: zBranch, product: z.string().optional() }).strict(),
  get_expenses: z.object({ branch: zBranch, ...zPeriod }).strict(),
  compare_expenses: z
    .object({ branch: zBranch, current: z.object(zPeriod).strict(), previous: z.object(zPeriod).strict() })
    .strict(),
  prepare_stock_in: z
    .object({
      branch: zBranch,
      items: z.array(z.object({ product: z.string(), quantity: z.number().int().min(1).max(10000) }).strict()).min(1).max(10),
      supplier: z.string().optional(),
    })
    .strict(),
} satisfies Record<ToolName, z.ZodTypeAny>;
type ReportTool = Exclude<ToolName, "prepare_stock_in">;
const DRAFT_LABEL = "Stock-in draft";
export const ONE_BRANCH = "Stock is added to one branch at a time. Say which branch.";

const REPORTS: Record<ReportTool, { label: string; permission: Permission }> = {
  get_sales_summary: { label: "Sales report", permission: "reports.sales" },
  get_profit_and_loss: { label: "Profit and loss report", permission: "reports.profit" },
  get_money_position: { label: "Money report", permission: "reports.money" },
  get_customer_balances: { label: "Customer balances report", permission: "reports.customers" },
  get_stock_levels: { label: "Stock report", permission: "reports.stock" },
  get_expenses: { label: "Expenses report", permission: "reports.expenses" },
  compare_expenses: { label: "Expenses report", permission: "reports.expenses" },
};

/** The report label for a tool name, or undefined for an unknown tool (which gets no browser `tool` event). */
export const reportLabel = (name: string): string | undefined =>
  name === "prepare_stock_in" ? DRAFT_LABEL : name in REPORTS ? REPORTS[name as ReportTool].label : undefined;

// ── Results ──

export type ToolOutcome = {
  content: string; // the tool_result content: a JSON string, or the error text when isError
  isError: boolean;
  refusal?: string;
  source?: Source; // only for a result with figures
  draft?: DraftView; // only when a draft was prepared
};

const ok = (result: { report: string; covers: string } & Record<string, unknown>, withSource = true): ToolOutcome => ({
  content: JSON.stringify(result),
  isError: false,
  ...(withSource && { source: { label: result.report, covers: result.covers } }),
});
const refused = (text: string): ToolOutcome => ({ content: JSON.stringify({ refusal: text }), isError: false, refusal: text });
const failed = (text: string): ToolOutcome => ({ content: text, isError: true });

const periodCovers = (scope: Scope, p: Period) => `${scope.label}, ${p.from === p.to ? p.from : `${p.from} to ${p.to}`}`;

const salesView = (f: SalesFigures) => ({
  salesCount: f.salesCount,
  grossSales: money(f.grossSales),
  voidedCount: f.voidedCount,
  returnsCount: f.returnsCount,
  returnsValue: money(f.returnsValue),
  netSales: money(f.netSales),
  paidAtSale: money(f.paidAtSale),
  onAccount: money(f.onAccount),
});

const expensesView = (report: string, covers: string, e: Expenses) => ({
  report,
  covers,
  total: money(e.total),
  byCategory: e.byCategory.map((c) => ({ category: c.category, total: money(c.total) })),
});

const stockRowView = (r: StockRow) => ({
  name: r.name,
  unit: r.unit,
  quantity: r.quantity,
  reorderLevel: r.reorderLevel,
  low: r.low,
  lowAt: r.lowAt,
  valueAtCost: money(r.valueAtCost),
  ...(r.byBranch && { byBranch: r.byBranch }),
});

function rangeRefusal(periods: Period[], today: string, start: string): string | null {
  if (periods.some((p) => p.from > p.to)) return "The first day must be on or before the last day.";
  if (periods.some((p) => p.from < start || p.to > today)) {
    return `The records cover ${start} to ${today}. Ask about a day in that range.`;
  }
  return null;
}

function issuesText(error: z.ZodError): string {
  return `Invalid input: ${error.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)).join("; ")}`;
}

type Guarded<T> = { args: T; scope: Scope; report: string; facts: Facts } | { outcome: ToolOutcome };

/** Zod → branch → permission → records range, in that order (feature 03). Reads the business's facts once. */
async function guard<T extends { branch?: string }>(
  tool: ReportTool,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  input: unknown,
  ctx: { person: Person; workingIn: string; today: string },
  periodsOf: (args: T) => Period[] = () => [],
): Promise<Guarded<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { outcome: failed(issuesText(parsed.error)) };
  const scope = resolveScope(ctx.person, parsed.data.branch, ctx.workingIn);
  if ("refusal" in scope) return { outcome: refused(scope.refusal) };
  const { label: report, permission } = REPORTS[tool];
  if (!can(ctx.person.role, permission)) return { outcome: refused(reportRefusal(report)) };
  const facts = await factsFor(ctx.person.businessId); // the session's business, never the model's
  const outOfRange = rangeRefusal(periodsOf(parsed.data), ctx.today, facts.opening.date);
  if (outOfRange) return { outcome: refused(outOfRange) };
  return { args: parsed.data, scope, report, facts };
}

/**
 * Run one tool call for a signed-in person (feature 03). The business comes from `person` (the session) only.
 */
export async function runTool(person: Person, workingIn: string, name: string, input: unknown, today: string = demoToday()): Promise<ToolOutcome> {
  if (!(name in INPUTS)) return failed(`Unknown tool ${name}.`);
  const ctx = { person, workingIn, today };
  if (name === "prepare_stock_in") return prepareStockIn(input, ctx);
  const tool = name as ReportTool;

  switch (tool) {
    case "get_sales_summary": {
      const g = await guard(tool, INPUTS[tool], input, ctx, (a) => [a]);
      if ("outcome" in g) return g.outcome;
      const s = salesSummary(g.facts, g.scope, g.args);
      return ok({
        report: g.report,
        covers: periodCovers(g.scope, g.args),
        ...salesView(s),
        ...(s.perBranch && { perBranch: s.perBranch.map((b) => ({ branch: b.branch, ...salesView(b) })) }),
      });
    }
    case "get_profit_and_loss": {
      const g = await guard(tool, INPUTS[tool], input, ctx, (a) => [a]);
      if ("outcome" in g) return g.outcome;
      const p = profitAndLoss(g.facts, g.scope, g.args);
      return ok({
        report: g.report,
        covers: periodCovers(g.scope, g.args),
        netSales: money(p.netSales),
        costOfGoodsSold: money(p.costOfGoodsSold),
        grossProfit: money(p.grossProfit),
        stockWrittenOff: money(p.stockWrittenOff),
        expenses: money(p.expenses),
        netProfit: money(p.netProfit),
        ...(p.perBranch && {
          perBranch: p.perBranch.map((b) => ({ branch: b.branch, netSales: money(b.netSales), grossProfit: money(b.grossProfit), netProfit: money(b.netProfit) })),
        }),
      });
    }
    case "get_money_position": {
      const g = await guard(tool, INPUTS[tool], input, ctx);
      if ("outcome" in g) return g.outcome;
      const m = moneyPosition(g.facts, g.scope, today);
      const s = supplierBalances(g.facts, g.scope, today);
      return ok({
        report: g.report,
        covers: `${g.scope.label}, end of ${today}`,
        cashInTill: money(m.cashInTill),
        cashAtBank: money(m.cashAtBank),
        total: money(m.total),
        accounts: m.accounts.map((a) => ({ name: a.name, kind: a.kind, balance: money(a.balance) })),
        owedToSuppliers: { total: money(s.totalOwed), suppliers: s.suppliers.map((x) => ({ name: x.name, balance: money(x.balance) })) },
      });
    }
    case "get_customer_balances": {
      const g = await guard(tool, INPUTS[tool], input, ctx);
      if ("outcome" in g) return g.outcome;
      const c = customerBalances(g.facts, g.scope, today);
      return ok({
        report: g.report,
        covers: `${g.scope.label}, end of ${today}`,
        customersOwing: c.customersOwing,
        totalOwed: money(c.totalOwed),
        customers: c.customers.map((x) => ({ name: x.name, balance: money(x.balance), creditLimit: money(x.creditLimit) })),
      });
    }
    case "get_stock_levels": {
      const g = await guard(tool, INPUTS[tool], input, ctx);
      if ("outcome" in g) return g.outcome;
      const { report } = g;
      const covers = `${g.scope.label}, now`;
      const levels = stockLevels(g.facts, g.scope, today);
      if (g.args.product === undefined) {
        return ok({
          report,
          covers,
          unitsInStock: levels.unitsInStock,
          valueAtCost: money(levels.valueAtCost),
          lowCount: levels.lowCount,
          products: levels.products.map(stockRowView),
        });
      }
      const match = matchProducts(g.args.product, g.facts.products);
      if (match.kind === "several") {
        return ok({ report, covers, candidates: match.products.map((p) => p.name), question: "Which one do you mean?" }, false);
      }
      if (match.kind === "none") return ok({ report, covers, notFound: g.args.product.trim(), categories: match.categories }, false);
      const row = levels.products.find((r) => r.productId === match.product.id)!;
      return ok({
        report,
        covers,
        unitsInStock: row.quantity,
        valueAtCost: money(row.valueAtCost),
        lowCount: row.low ? 1 : 0,
        products: [stockRowView(row)],
      });
    }
    case "get_expenses": {
      const g = await guard(tool, INPUTS[tool], input, ctx, (a) => [a]);
      if ("outcome" in g) return g.outcome;
      return ok(expensesView(g.report, periodCovers(g.scope, g.args), expenses(g.facts, g.scope, g.args)));
    }
    case "compare_expenses": {
      const g = await guard(tool, INPUTS[tool], input, ctx, (a) => [a.current, a.previous]);
      if ("outcome" in g) return g.outcome;
      const { current, previous } = g.args;
      const c = compareExpenses(g.facts, g.scope, current, previous);
      const span = (p: Period) => `${p.from} to ${p.to}`;
      return ok({
        report: g.report,
        covers: `${g.scope.label}, ${span(current)} compared with ${span(previous)}`,
        current: expensesView(g.report, periodCovers(g.scope, current), c.current),
        previous: expensesView(g.report, periodCovers(g.scope, previous), c.previous),
        difference: money(c.difference),
      });
    }
  }
}

/** Zod → one branch → permission → products → supplier, then a stored pending draft (feature 04). */
async function prepareStockIn(input: unknown, ctx: { person: Person; workingIn: string; today: string }): Promise<ToolOutcome> {
  const parsed = INPUTS.prepare_stock_in.safeParse(input);
  if (!parsed.success) return failed(issuesText(parsed.error));
  const args = parsed.data;
  const scope = resolveScope(ctx.person, args.branch, ctx.workingIn);
  if ("refusal" in scope) return refused(scope.refusal);
  if (scope.branchIds.length !== 1) return refused(ONE_BRANCH);
  if (!can(ctx.person.role, "drafts.stock_in")) return refused(STOCK_IN_REFUSAL);
  const facts = await factsFor(ctx.person.businessId); // the session's business, never the model's
  const covers = `${scope.label}, ${ctx.today}`;
  const items = [];
  for (const item of args.items) {
    const match = matchProducts(item.product, facts.products);
    if (match.kind === "several") {
      return ok({ report: DRAFT_LABEL, covers, candidates: match.products.map((p) => p.name), question: "Which one do you mean?" }, false);
    }
    if (match.kind === "none") return ok({ report: DRAFT_LABEL, covers, notFound: item.product.trim(), categories: match.categories }, false);
    items.push({ product: match.product, quantity: item.quantity });
  }
  let supplierId: string | null = null;
  if (args.supplier !== undefined) {
    const supplier = matchSupplier(args.supplier, facts.suppliers);
    if (!supplier) {
      return ok({ report: DRAFT_LABEL, covers, question: "Which supplier delivered it?", suppliers: facts.suppliers.map((x) => x.name) }, false);
    }
    supplierId = supplier.id;
  }
  const draft = await prepare(ctx.person, scope, facts, ctx.today, items, supplierId);
  if ("question" in draft) return ok({ report: DRAFT_LABEL, covers, ...draft }, false);
  return { ...ok(draft, false), draft };
}
