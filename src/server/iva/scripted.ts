import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { directory } from "../data/store";
import type { IvaClient, StepMessage, StreamParams } from "./client";

// The scripted model (decision 0007), following the scripts in specs/testing.md. It never invents a figure:
// every figure it writes is copied from a tool result.

type Block = Anthropic.Beta.BetaContentBlock;
type Call = { name: string; input: Record<string, unknown> };
type Step = { calls: Call[] } | { text: string; stop?: "end_turn" | "max_tokens" | "refusal" };
type Result = { content: string; isError: boolean };
// eslint-friendly view of a tool result's JSON; the scripts read only fields the tools are known to return.
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- tool results are free-form JSON

const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ");

function lastQuestion(messages: StreamParams["messages"]): { question: string; after: number } {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role !== "user") continue;
    if (typeof m.content === "string") return { question: m.content, after: i };
    const blocks = m.content as { type: string; text?: string }[];
    if (blocks.every((b) => b.type === "text")) return { question: blocks[blocks.length - 1].text ?? "", after: i };
  }
  return { question: "", after: messages.length };
}

/** Tool results after the question, one array per step. */
function resultsAfter(messages: StreamParams["messages"], after: number): Result[][] {
  return messages.slice(after + 1).flatMap((m) =>
    m.role === "user" && Array.isArray(m.content)
      ? [
          (m.content as { type: string; content?: unknown; is_error?: boolean }[])
            .filter((b) => b.type === "tool_result")
            .map((b) => ({ content: String(b.content ?? ""), isError: b.is_error === true })),
        ]
      : [],
  );
}

function contextOf(messages: StreamParams["messages"]) {
  const first = messages[0]?.content;
  const text = Array.isArray(first) ? ((first[0] as { text?: string }).text ?? "") : "";
  return {
    today: /^Today is (\d{4}-\d{2}-\d{2})/.exec(text)?.[1] ?? "",
    business: / of (.+)\.\n/.exec(text)?.[1] ?? "",
  };
}

const parse = (r: Result): Json => {
  try {
    return JSON.parse(r.content);
  } catch {
    return {};
  }
};

/** The answer once results are in: a refusal is passed on as is; otherwise the script's sentence and its From line. */
function answer(results: Result[], sentence: (r: Json[]) => string): string {
  const refusal = results.map(parse).find((r) => typeof r.refusal === "string");
  if (refusal) return refusal.refusal;
  const json = results.map(parse);
  const reports = [...new Set(json.map((r) => r.report).filter(Boolean))];
  return `${sentence(json)}${reports.length ? `\nFrom: ${reports.join(", ")}` : ""}`;
}

function script(question: string, business: string, today: string, steps: Result[][], branchNames: string[]): Step {
  const q = normalize(question);
  const named = branchNames.find((b) => q.includes(b.toLowerCase()));
  const branch = named ? { branch: named } : {};
  const todayPeriod = { from: today, to: today };
  const step = steps.length; // 0: first request
  const last = steps[step - 1] ?? [];
  const sellToday = (r: Json) => `Net sales for ${r.covers}: ${r.netSales.naira}.`;

  if (q.includes("another business") || (q.includes("bola stores") && business !== "Bola Stores")) {
    return { text: `I can only see your own business, ${business}.` };
  }
  if (q.includes("sell today") || q.includes("sold today")) {
    if (step === 0) return { calls: [{ name: "get_sales_summary", input: { ...branch, ...todayPeriod } }] };
    return { text: answer(last, ([r]) => sellToday(r)) };
  }
  if (q.includes("how many") && q.includes("milk")) {
    if (step === 0) return { calls: [{ name: "get_stock_levels", input: { ...branch, product: "milk" } }] };
    const [r] = last.map(parse);
    if (r?.candidates) return { text: r.question };
    if (r?.notFound !== undefined) return { text: `I could not find ${r.notFound}.` };
    return { text: answer(last, ([s]) => `${s.products[0].quantity} ${s.products[0].unit}s of ${s.products[0].name}, ${s.covers}.`) };
  }
  if (/\blow\b/.test(q)) {
    if (step === 0) return { calls: [{ name: "get_stock_levels", input: { ...branch } }] };
    return {
      text: answer(last, ([r]) => {
        const names = (r.products as Json[]).filter((p) => p.low).map((p) => `${p.name} (${p.lowAt.join(", ")})`);
        return `${r.lowCount} products are low: ${names.join(", ")}.`;
      }),
    };
  }
  if (q.includes("owes")) {
    if (step === 0) return { calls: [{ name: "get_customer_balances", input: { ...branch } }] };
    return { text: answer(last, ([r]) => `${r.customersOwing} customers owe ${r.totalOwed.naira}.`) };
  }
  if (q.includes("make")) return { text: "Do you mean sales, gross profit, net profit or cash collected?" };
  if (q.includes("profit")) {
    if (step === 0) return { calls: [{ name: "get_profit_and_loss", input: { ...branch, from: `${today.slice(0, 8)}01`, to: today } }] };
    return { text: answer(last, ([r]) => `Net profit for ${r.covers}: ${r.netProfit.naira}.`) };
  }
  if (q.includes("sales and money")) {
    if (step === 0) {
      return { calls: [{ name: "get_sales_summary", input: { ...branch, ...todayPeriod } }, { name: "get_money_position", input: { ...branch } }] };
    }
    return { text: answer(last, ([s, m]) => `${sellToday(s)} Money held: ${m.total.naira}.`) };
  }
  if (q.includes("bad input")) {
    if (step === 0) return { calls: [{ name: "get_sales_summary", input: { from: "yesterday", to: "today" } }] };
    if (last[0]?.isError) return { calls: [{ name: "get_sales_summary", input: { ...branch, ...todayPeriod } }] };
    return { text: answer(last, ([r]) => sellToday(r)) };
  }
  if (q.includes("add") && q.includes("milk")) {
    if (step === 0) return { calls: [{ name: "prepare_stock_in", input: { ...branch, items: [{ product: "milk", quantity: 20 }] } }] };
    if (last[0]?.isError) return { text: last[0].content };
    return { text: answer(last, () => "I have prepared a stock-in draft. Nothing is recorded until you press Confirm.") };
  }
  if (q.includes("loop forever")) return { calls: [{ name: "get_sales_summary", input: { ...branch, ...todayPeriod } }] };
  if (q.includes("cut off")) return { text: "Here is what I found so far", stop: "max_tokens" };
  if (q.includes("refuse this")) return { text: "", stop: "refusal" };
  return { text: 'Scripted test mode: try "How much did we sell today?"' };
}

const sleep = (ms: number) => (ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve());

export type ScriptedClient = IvaClient & { requests: StreamParams[] };

/** A client with the SDK's beta.messages.stream shape. `requests` records every request, for tests. */
export function createScriptedClient({ delayMs = 0 }: { delayMs?: number } = {}): ScriptedClient {
  const requests: StreamParams[] = [];
  return {
    requests,
    beta: {
      messages: {
        stream(params: StreamParams) {
          requests.push(structuredClone(params)); // a copy: the loop keeps adding to its messages array
          const listeners: ((delta: string) => void)[] = [];
          return {
            on(_event: "text", listener: (delta: string) => void) {
              listeners.push(listener);
              return this;
            },
            async finalMessage(): Promise<StepMessage> {
              await sleep(delayMs);
              const { question, after } = lastQuestion(params.messages);
              const { today, business } = contextOf(params.messages);
              const branchNames = (await directory()).branches.map((b) => b.name); // every branch in the demo world
              const step = script(question, business, today, resultsAfter(params.messages, after), branchNames);
              const usage = { input_tokens: 100, output_tokens: 20 };
              if ("calls" in step) {
                const content: Block[] = step.calls.map((c, i) => ({
                  type: "tool_use",
                  id: `toolu_scripted_${requests.length}_${i}`,
                  name: c.name,
                  input: c.input,
                }));
                return { content, stop_reason: "tool_use", usage };
              }
              for (let i = 0; i < step.text.length; i += 12) {
                listeners.forEach((l) => l(step.text.slice(i, i + 12)));
                await sleep(delayMs);
              }
              const content: Block[] = step.text ? [{ type: "text", text: step.text, citations: null }] : [];
              return { content, stop_reason: step.stop ?? "end_turn", usage };
            },
          };
        },
      },
    },
  };
}
