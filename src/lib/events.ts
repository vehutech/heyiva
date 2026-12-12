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

export type IvaEvent =
  | { type: "state"; state: "thinking" | "responding" }
  | { type: "tool"; name: ToolName; label: string }
  | { type: "refusal"; text: string }
  | { type: "text"; delta: string }
  | { type: "sources"; sources: Source[] }
  | { type: "speech"; text: string; signature: string }
  | { type: "notice"; kind: "error" | "cut_off" | "refused" | "too_many_steps"; text: string }
  | { type: "done"; status: "answered" | "error" | "cut_off" | "refused" | "too_many_steps" };
