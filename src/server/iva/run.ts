import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { IvaEvent, Source } from "@/lib/events";
import { audit } from "../audit";
import type { Person } from "../scope";
import type { IvaClient, StepMessage, StreamParams } from "./client";
import { NOTICES, errorNotice } from "./errors";
import { SYSTEM_PROMPT, contextTurn } from "./prompt";
import { signSpeech, spokenText } from "./speech";
import { TOOLS, reportLabel, runTool } from "./tools";

export const MAX_STEPS = 6;
const MAX_REISSUES = 2;
const ANSWER_CHARS = 2000;

export type Exchange = { question: string; answer: string };
type Status = Extract<IvaEvent, { type: "done" }>["status"];
type NoticeKind = Extract<IvaEvent, { type: "notice" }>["kind"];

export type RunInput = {
  client: IvaClient | null;
  person: Person;
  workingIn: string;
  question: string;
  history: Exchange[];
  today: string;
  send: (event: IvaEvent) => void; // throws once the browser has gone
  signal: AbortSignal;
  speechSecret: string; // signs the speech event so /api/speak reads only Iva's own answers
};

/** Thrown when the browser has left: stop at once, spend nothing more. */
class Abandoned extends Error {}

function buildMessages(history: Exchange[], context: string, question: string): StreamParams["messages"] {
  const turns = history.slice(-3).flatMap((h) => [
    { role: "user" as const, text: h.question },
    { role: "assistant" as const, text: h.answer.slice(0, ANSWER_CHARS) },
  ]);
  turns.push({ role: "user", text: question });
  return turns.map((t, i) =>
    i === 0
      ? { role: t.role, content: [{ type: "text" as const, text: context }, { type: "text" as const, text: t.text }] }
      : { role: t.role, content: t.text },
  );
}

/** The manual, streaming tool-use loop (feature 02, decision 0003). */
export async function run(input: RunInput): Promise<Status> {
  const { client, person, workingIn, today, signal } = input;
  const tools: string[] = [];
  const sources = new Map<string, Source>();
  const tokens = { input: 0, output: 0 };
  let answer = "";

  const send = (event: IvaEvent) => {
    if (signal.aborted) throw new Abandoned();
    try {
      input.send(event);
    } catch {
      throw new Abandoned();
    }
  };
  const finish = async (status: Status, notice?: { kind: NoticeKind; text: string }): Promise<Status> => {
    if (notice) send({ type: "notice", ...notice });
    send({ type: "sources", sources: [...sources.values()] });
    const said = status === "answered" || status === "refused" ? spokenText(answer) : "";
    if (said) send({ type: "speech", text: said, signature: signSpeech(person.userId, said, input.speechSecret) });
    send({ type: "done", status });
    await record(status);
    return status;
  };
  const record = (outcome: Status | "abandoned") =>
    audit({
      businessDate: today,
      userId: person.userId,
      businessId: person.businessId,
      action: "question",
      scope: workingIn,
      detail: { question: input.question, tools, tokens },
      outcome,
    });

  try {
    send({ type: "state", state: "thinking" });
    if (!client) return await finish("error", { kind: "error", text: NOTICES.noKey });

    const messages = buildMessages(input.history, contextTurn(person, workingIn, today), input.question);
    // An object, because the text listener changes it between awaits (TypeScript would narrow a plain let).
    const orb: { phase: "thinking" | "responding" } = { phase: "thinking" };

    for (let step = 1; step <= MAX_STEPS; step++) {
      if (signal.aborted) throw new Abandoned(); // never pay for a request nobody will read
      let message: StepMessage | null = null;
      let stepText = false;
      for (let attempt = 0; message === null; attempt++) {
        try {
          const stream = client.beta.messages.stream(
            {
              model: "claude-opus-5-5",
              max_tokens: 16000,
              thinking: { type: "adaptive" },
              output_config: { effort: "low" },
              betas: ["server-side-fallback-2026-07-01"],
              fallbacks: "default",
              system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
              cache_control: { type: "ephemeral" },
              tools: TOOLS,
              messages,
            },
            { signal },
          );
          stream.on("text", (delta) => {
            if (orb.phase !== "responding") {
              orb.phase = "responding";
              send({ type: "state", state: "responding" });
            }
            stepText = true;
            answer += delta;
            send({ type: "text", delta });
          });
          message = await stream.finalMessage();
        } catch (error) {
          if (error instanceof Abandoned || signal.aborted) throw new Abandoned();
          // Malformed streamed tool JSON is not an APIError: re-issue the step, but never after text reached the browser.
          if (!(error instanceof Anthropic.APIError) && !stepText && attempt < MAX_REISSUES) continue;
          console.error("Iva could not finish a step", error);
          return await finish("error", { kind: "error", text: errorNotice(error) });
        }
      }
      tokens.input += message.usage.input_tokens;
      tokens.output += message.usage.output_tokens;

      switch (message.stop_reason) {
        case "refusal":
          return await finish("refused", { kind: "refused", text: NOTICES.refused });
        case "max_tokens":
          return await finish("cut_off", { kind: "cut_off", text: NOTICES.cutOff });
        case "end_turn":
        case "stop_sequence":
          return await finish("answered");
        case "tool_use":
          break;
        default:
          console.error("Iva got an unexpected stop_reason", message.stop_reason);
          return await finish("error", { kind: "error", text: NOTICES.other });
      }

      if (step === MAX_STEPS) return await finish("too_many_steps", { kind: "too_many_steps", text: NOTICES.tooManySteps });
      if (orb.phase === "responding") {
        orb.phase = "thinking";
        send({ type: "state", state: "thinking" });
      }
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const block of message.content) {
        if (block.type !== "tool_use") continue;
        const label = reportLabel(block.name);
        tools.push(block.name);
        if (label) send({ type: "tool", name: block.name as Extract<IvaEvent, { type: "tool" }>["name"], label });
        let outcome;
        try {
          outcome = await runTool(person, workingIn, block.name, block.input, today);
        } catch (cause) {
          console.error("A tool could not read the records", cause);
          return await finish("error", { kind: "error", text: NOTICES.other });
        }
        if (outcome.refusal) send({ type: "refusal", text: outcome.refusal });
        if (outcome.draft) send({ type: "draft", draft: outcome.draft });
        if (outcome.source) sources.set(`${outcome.source.label}|${outcome.source.covers}`, outcome.source);
        results.push({ type: "tool_result", tool_use_id: block.id, content: outcome.content, ...(outcome.isError && { is_error: true }) });
      }
      messages.push({ role: "assistant", content: message.content }, { role: "user", content: results });
    }
    return await finish("too_many_steps", { kind: "too_many_steps", text: NOTICES.tooManySteps });
  } catch (error) {
    if (!(error instanceof Abandoned)) throw error;
    await record("abandoned");
    return "error";
  }
}
