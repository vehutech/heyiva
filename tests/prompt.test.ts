import Anthropic from "@anthropic-ai/sdk";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NOTICES, errorNotice } from "@/server/iva/errors";
import { SYSTEM_PROMPT, contextTurn } from "@/server/iva/prompt";
import { personFor } from "@/server/session";

describe("system prompt", () => {
  it("is the spec's text, verbatim", () => {
    const spec = readFileSync("specs/features/02-conversation.md", "utf8");
    const block = /## The system prompt[\s\S]*?```\n([\s\S]*?)\n```/.exec(spec)![1];
    expect(SYSTEM_PROMPT).toBe(block);
  });
});

describe("context turn", () => {
  it("Adaeze, working in All branches", async () => {
    expect(contextTurn((await personFor("usr_adaeze"))!, "all", "2026-12-12")).toBe(
      "Today is 2026-12-12 (Saturday), Africa/Lagos.\nYou are speaking with Adaeze Okafor (owner) of Adaeze Stores.\nTheir branches: Ikeja, Lekki. They are working in: All branches.",
    );
  });
  it("Tunde, one branch of two", async () => {
    expect(contextTurn((await personFor("usr_tunde"))!, "Lekki", "2026-12-12").split("\n")[2]).toBe("Their branches: Lekki. They are working in: Lekki.");
  });
  it("Bola, a one-shop business", async () => {
    expect(contextTurn((await personFor("usr_bola"))!, "Yaba", "2026-11-01")).toBe(
      "Today is 2026-11-01 (Sunday), Africa/Lagos.\nYou are speaking with Bola Adeyemi (owner) of Bola Stores.\nTheir business has one shop.",
    );
  });
});

describe("errors in plain words", () => {
  const headers = new Headers();
  it.each([
    [new Anthropic.AuthenticationError(401, undefined, "bad key", headers), NOTICES.auth],
    [new Anthropic.RateLimitError(429, undefined, "slow down", headers), NOTICES.rateLimit],
    [new Anthropic.APIConnectionError({ message: "offline" }), NOTICES.connection],
    [new Anthropic.APIConnectionTimeoutError(), NOTICES.connection],
    [new Anthropic.InternalServerError(500, undefined, "boom", headers), NOTICES.api],
    [new SyntaxError("Unexpected token"), NOTICES.other],
  ])("%s", (error, text) => expect(errorNotice(error)).toBe(text));

  it("no sentence uses a long dash or says AI", () => {
    for (const text of [...Object.values(NOTICES), SYSTEM_PROMPT]) {
      expect(text).not.toContain("—");
      expect(text).not.toMatch(/\bAI\b|chatbot/);
    }
  });
});
