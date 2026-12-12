import { describe, expect, it, vi } from "vitest";
import type { IvaEvent } from "@/lib/events";
import { db } from "@/server/data/db";
import { NOTICES } from "@/server/iva/errors";
import { SYSTEM_PROMPT } from "@/server/iva/prompt";
import { verifySpeech } from "@/server/iva/speech";
import { type Exchange, run } from "@/server/iva/run";
import { createScriptedClient } from "@/server/iva/scripted";
import { personFor } from "@/server/session";

vi.spyOn(console, "log").mockImplementation(() => undefined); // audit lines

const TODAY = "2026-12-12";

/** The newest row of the audit_log table. */
async function lastAudit() {
  const [row] = await (await db()).query<{ user_id: string; action: string; outcome: string; scope: string; business_date: unknown; detail: { question: string; tools: string[] } }>(
    "SELECT user_id, action, outcome, scope, business_date, detail FROM audit_log ORDER BY id DESC LIMIT 1",
  );
  return row;
}
const SECRET = "s".repeat(32);

async function ask(userId: string, question: string, opts: { workingIn?: string; history?: Exchange[]; client?: ReturnType<typeof createScriptedClient> | null } = {}) {
  const person = (await personFor(userId))!;
  const client = opts.client === undefined ? createScriptedClient() : opts.client;
  const events: IvaEvent[] = [];
  const status = await run({
    client,
    person,
    workingIn: opts.workingIn ?? (person.branches.length > 1 ? "all" : person.branches[0].name),
    question,
    history: opts.history ?? [],
    today: TODAY,
    send: (e) => events.push(e),
    signal: new AbortController().signal,
    speechSecret: SECRET,
  });
  const text = events.flatMap((e) => (e.type === "text" ? [e.delta] : [])).join("");
  const kinds = events.map((e) => (e.type === "state" ? `state ${e.state}` : e.type === "done" ? `done ${e.status}` : e.type));
  return { status, events, text, kinds, requests: client?.requests ?? [] };
}

describe("the loop with a scripted model", () => {
  it("sell-today as Adaeze: events in order, sources, exact figure", async () => {
    const r = await ask("usr_adaeze", "How much did we sell today?");
    const collapsed = r.kinds.filter((k, i) => k !== "text" || r.kinds[i - 1] !== "text");
    expect(collapsed).toEqual(["state thinking", "tool", "state responding", "text", "sources", "speech", "done answered"]);
    expect(r.events.find((e) => e.type === "tool")).toEqual({ type: "tool", name: "get_sales_summary", label: "Sales report" });
    expect(r.events.find((e) => e.type === "sources")).toEqual({ type: "sources", sources: [{ label: "Sales report", covers: "All branches (Ikeja and Lekki), 2026-12-12" }] });
    expect(r.text).toBe("Net sales for All branches (Ikeja and Lekki), 2026-12-12: ₦1,248,500.\nFrom: Sales report");
    expect(await lastAudit()).toMatchObject({ user_id: "usr_adaeze", outcome: "answered", detail: { tools: ["get_sales_summary"] } });
  });

  it("two-tools: all results of one step go back in one message, in order", async () => {
    const r = await ask("usr_adaeze", "Give me sales and money");
    const last = r.requests[1].messages.at(-1)!;
    expect(last.role).toBe("user");
    const blocks = last.content as { type: string; tool_use_id: string }[];
    expect(blocks.map((b) => [b.type, b.tool_use_id])).toEqual([["tool_result", "toolu_scripted_1_0"], ["tool_result", "toolu_scripted_1_1"]]);
    expect(r.text).toBe("Net sales for All branches (Ikeja and Lekki), 2026-12-12: ₦1,248,500. Money held: ₦9,491,400.\nFrom: Sales report, Money report");
    expect(r.requests.length).toBe(2);
  });

  it("bad-input: is_error with the Zod message, then the loop continues", async () => {
    const r = await ask("usr_adaeze", "bad input please");
    const first = (r.requests[1].messages.at(-1)!.content as { is_error?: boolean; content: string }[])[0];
    expect([first.is_error, first.content]).toEqual([true, "Invalid input: from: Invalid date; to: Invalid date"]);
    expect(r.status).toBe("answered");
    expect(r.text).toContain("₦1,248,500");
    expect(r.requests.length).toBe(3);
  });

  it("profit as Chiamaka: a refusal event with the exact text, and the answer says it", async () => {
    const r = await ask("usr_chiamaka", "What was our profit this month?");
    const text = "You do not have permission to see the Profit and loss report. Ask the owner to give you access.";
    expect(r.events.filter((e) => e.type === "refusal")).toEqual([{ type: "refusal", text }]);
    expect(r.text).toBe(text);
    expect(r.status).toBe("answered");
    expect(r.events.find((e) => e.type === "sources")).toEqual({ type: "sources", sources: [] });
  });

  it("branch if named: Chiamaka asking about Lekki is refused by the tool", async () => {
    const r = await ask("usr_chiamaka", "How much did Lekki sell today?");
    expect(r.text).toBe("You can only see Ikeja. Lekki is not one of them.");
  });

  it("make: a clarifying question, no tool", async () => {
    const r = await ask("usr_adaeze", "How much did we make today?");
    expect([r.kinds.includes("tool"), r.text, r.status]).toEqual([false, "Do you mean sales, gross profit, net profit or cash collected?", "answered"]);
  });

  it("other business: refused without a tool", async () => {
    const r = await ask("usr_adaeze", "How much did Bola Stores sell today?");
    expect([r.kinds.includes("tool"), r.text]).toEqual([false, "I can only see your own business, Adaeze Stores."]);
  });

  it("milk-draft: a draft event with the exact figures, and Iva says nothing is recorded yet", async () => {
    const r = await ask("usr_adaeze", "Add 20 cartons of milk to Ikeja stock", { workingIn: "Ikeja" });
    const draft = r.events.find((e) => e.type === "draft");
    expect(r.text).toBe("I have prepared a stock-in draft. Nothing is recorded until you press Confirm.\nFrom: Stock-in draft");
    expect(draft?.type === "draft" && [draft.draft.supplier, draft.draft.total.naira, draft.draft.lines[0].stockNow, draft.draft.lines[0].stockAfter]).toEqual([
      "Coastal Distributors", "₦378,000", 11, 31,
    ]);
  });

  it("loop-forever: too_many_steps after exactly 6 requests", async () => {
    const r = await ask("usr_adaeze", "loop forever");
    expect(r.requests.length).toBe(6);
    expect(r.events.slice(-3)).toEqual([
      { type: "notice", kind: "too_many_steps", text: NOTICES.tooManySteps },
      { type: "sources", sources: [{ label: "Sales report", covers: "All branches (Ikeja and Lekki), 2026-12-12" }] },
      { type: "done", status: "too_many_steps" },
    ]);
    expect(r.kinds.filter((k) => k === "tool").length).toBe(5); // the 6th step's tools are not run
  });

  it.each([
    ["cut off", "cut_off", NOTICES.cutOff],
    ["refuse this", "refused", NOTICES.refused],
  ] as const)("%s ends with its notice", async (q, kind, text) => {
    const r = await ask("usr_adaeze", q);
    expect(r.events.slice(-3)).toEqual([{ type: "notice", kind, text }, { type: "sources", sources: [] }, { type: "done", status: kind }]);
  });

  it("no key: the no-key notice and no request", async () => {
    const r = await ask("usr_adaeze", "How much did we sell today?", { client: null });
    expect(r.events).toEqual([
      { type: "state", state: "thinking" },
      { type: "notice", kind: "error", text: NOTICES.noKey },
      { type: "sources", sources: [] },
      { type: "done", status: "error" },
    ]);
    expect(await lastAudit()).toMatchObject({ user_id: "usr_adaeze", action: "question", outcome: "error", scope: "all", detail: { question: "How much did we sell today?", tools: [] } });
  });
});

describe("the speech event", () => {
  it("carries the answer as spoken, signed for this person, just before done", async () => {
    const r = await ask("usr_adaeze", "How much did we sell today?");
    const speech = r.events.at(-2)!;
    expect(speech).toMatchObject({ type: "speech", text: "Net sales for All branches (Ikeja and Lekki), 2026-12-12: 1,248,500 naira." });
    if (speech.type !== "speech") throw new Error("no speech event");
    expect(verifySpeech("usr_adaeze", speech.text, speech.signature, SECRET)).toBe(true);
    expect(verifySpeech("usr_tunde", speech.text, speech.signature, SECRET)).toBe(false);
  });

  it("a refusal answer is spoken too", async () => {
    const r = await ask("usr_chiamaka", "What was our profit this month?");
    expect(r.events.find((e) => e.type === "speech")).toMatchObject({ text: "You do not have permission to see the Profit and loss report. Ask the owner to give you access." });
  });

  it.each(["cut off", "refuse this", "loop forever"])("no speech for %s", async (q) => {
    expect((await ask("usr_adaeze", q)).kinds.includes("speech")).toBe(false);
  });

  it("no speech with no key", async () => {
    expect((await ask("usr_adaeze", "How much did we sell today?", { client: null })).kinds.includes("speech")).toBe(false);
  });
});

describe("the request", () => {
  it("context turn first, system prompt verbatim with cache_control, no tool_choice or temperature", async () => {
    const r = await ask("usr_adaeze", "How much did we sell today?");
    for (const params of r.requests) {
      expect(params.system).toEqual([{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }]);
      expect("tool_choice" in params || "temperature" in params).toBe(false);
      expect([params.model, params.max_tokens]).toEqual(["claude-opus-5-5", 16000]);
    }
    expect(r.requests[0].messages[0]).toEqual({
      role: "user",
      content: [
        { type: "text", text: "Today is 2026-12-12 (Saturday), Africa/Lagos.\nYou are speaking with Adaeze Okafor (owner) of Adaeze Stores.\nTheir branches: Ikeja, Lekki. They are working in: All branches." },
        { type: "text", text: "How much did we sell today?" },
      ],
    });
  });

  it("Bola's context ends with one shop", async () => {
    const r = await ask("usr_bola", "How much did we sell today?");
    const first = r.requests[0].messages[0].content as { text: string }[];
    expect(first[0].text.endsWith("Their business has one shop.")).toBe(true);
    expect(r.text).toBe("Net sales for Bola Stores, 2026-12-12: ₦315,000.\nFrom: Sales report");
  });

  it("history: up to 3 exchanges, answers cut to 2,000 characters, context in the first message", async () => {
    const history = Array.from({ length: 4 }, (_, i) => ({ question: `q${i}`, answer: "a".repeat(2500) }));
    const r = await ask("usr_adaeze", "How much did we sell today?", { history });
    const m = r.requests[0].messages;
    expect(m.map((x) => x.role)).toEqual(["user", "assistant", "user", "assistant", "user", "assistant", "user"]);
    expect((m[0].content as { text: string }[])[1].text).toBe("q1");
    expect((m[1].content as string).length).toBe(2000);
    expect(m[6].content).toBe("How much did we sell today?");
  });
});

describe("the browser can leave", () => {
  it("stops sending and makes no further request; audit says abandoned", async () => {
    const client = createScriptedClient();
    const person = (await personFor("usr_adaeze"))!;
    const controller = new AbortController();
    const events: IvaEvent[] = [];
    await run({
      client, person, workingIn: "all", question: "How much did we sell today?", history: [], today: TODAY, signal: controller.signal, speechSecret: SECRET,
      send: (e) => {
        events.push(e);
        if (e.type === "tool") controller.abort();
      },
    });
    expect(events.map((e) => e.type)).toEqual(["state", "tool"]);
    expect(client.requests.length).toBe(1);
    expect((await lastAudit()).outcome).toBe("abandoned");
  });

  it("leaving during the final events is still caught and audited as abandoned", async () => {
    const client = createScriptedClient();
    await expect(
      run({
        client, person: (await personFor("usr_adaeze"))!, workingIn: "all", question: "How much did we sell today?", history: [], today: TODAY,
        signal: new AbortController().signal, speechSecret: SECRET,
        send: (e) => {
          if (e.type === "sources") throw new Error("stream closed");
        },
      }),
    ).resolves.toBe("error");
    expect((await lastAudit()).outcome).toBe("abandoned");
  });

  it("a send that throws is the browser leaving, not a model failure", async () => {
    const client = createScriptedClient();
    let sent = 0;
    await run({
      client, person: (await personFor("usr_adaeze"))!, workingIn: "all", question: "How much did we sell today?", history: [], today: TODAY,
      signal: new AbortController().signal, speechSecret: SECRET,
      send: () => {
        if (++sent > 1) throw new Error("stream closed");
      },
    });
    expect(client.requests.length).toBe(1); // made before the second event; nothing after it
    expect((await lastAudit()).outcome).toBe("abandoned");
  });
});
