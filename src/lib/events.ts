// The NDJSON event stream between /api/iva and the browser (specs/architecture.md). Shared by server and browser.

export type ToolName =
  | "get_sales_summary"
  | "get_profit_and_loss"
  | "get_money_position"
  | "get_customer_balances"
  | "get_stock_levels"
  | "get_expenses"
  | "compare_expenses"
  | "prepare_stock_in";

export type Source = { label: string; covers: string };

type Money = { kobo: number; naira: string };

/** A stock-in draft as the tool returns it (feature 04), plus the branch for the card's title. */
export type DraftView = {
  report: "Stock-in draft";
  covers: string;
  branch: string;
  draftId: string;
  supplier: string;
  lines: { product: string; unit: string; quantity: number; unitCost: Money; lineTotal: Money; stockNow: number; stockAfter: number }[];
  total: Money;
  owedToSupplierNow: Money;
  owedToSupplierAfter: Money;
  note: "Nothing is recorded until the person presses Confirm.";
};

export type IvaEvent =
  | { type: "state"; state: "thinking" | "responding" }
  | { type: "tool"; name: ToolName; label: string }
  | { type: "refusal"; text: string }
  | { type: "draft"; draft: DraftView }
  | { type: "text"; delta: string }
  | { type: "sources"; sources: Source[] }
  | { type: "speech"; text: string; signature: string }
  | { type: "notice"; kind: "error" | "cut_off" | "refused" | "too_many_steps"; text: string }
  | { type: "done"; status: "answered" | "error" | "cut_off" | "refused" | "too_many_steps" };
