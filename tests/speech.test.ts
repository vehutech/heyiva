import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/speak/route";
import { signSpeech, spokenText, synthesize, verifySpeech } from "@/server/iva/speech";
import { SESSION_COOKIE, signSession } from "@/server/session";

describe("spokenText (feature 05)", () => {
  it.each([
    ["Net sales for All branches (Ikeja and Lekki), 2026-12-12: ₦1,248,500.\nFrom: Sales report", "Net sales for All branches (Ikeja and Lekki), 2026-12-12: 1,248,500 naira."],
    ["It cost ₦12.50 today.", "It cost 12 naira 50 kobo today."],
    ["Just ₦0.05.", "Just 5 kobo."],
    ["You spent ₦716,000 less (-₦716,000).", "You spent 716,000 naira less (minus 716,000 naira)."],
    ["Nobody owes: ₦0.", "Nobody owes: 0 naira."],
    ["Till ₦186,000 and bank ₦9,305,400.", "Till 186,000 naira and bank 9,305,400 naira."],
    ["**Ikeja** sold _more_\n\n# `today`", "Ikeja sold more today"],
    ["Line one.\n  From: Money report\nLine two.", "Line one. Line two."],
    ["From: Sales report", ""],
  ])("%j", (answer, said) => expect(spokenText(answer)).toBe(said));

  it("keeps at most 2,000 characters, cut after the last sentence", () => {
    const answer = `${"Ikeja sold well. ".repeat(117)}And then the rest of a very long sentence`;
    const said = spokenText(answer);
    expect(said.length).toBe(1988);
    expect(said.endsWith("Ikeja sold well.")).toBe(true);
    expect(spokenText("x".repeat(2500)).length).toBe(2000);
  });
});

describe("the speech signature", () => {
  const secret = "k".repeat(32);
  it("verifies only for the same person and text", () => {
    const sig = signSpeech("usr_adaeze", "Hello", secret);
    expect(verifySpeech("usr_adaeze", "Hello", sig, secret)).toBe(true);
    expect(verifySpeech("usr_tunde", "Hello", sig, secret)).toBe(false);
    expect(verifySpeech("usr_adaeze", "Hello!", sig, secret)).toBe(false);
    expect(verifySpeech("usr_adaeze", "Hello", sig, "j".repeat(32))).toBe(false);
    expect(verifySpeech("usr_adaeze", "Hello", "short", secret)).toBe(false);
  });
});

const WAV = Buffer.from("RIFF....WAVEfmt fake audio");
const geminiOk = () =>
  new Response(JSON.stringify({ steps: [
    { type: "user_input", content: [{ type: "text", text: "x" }] },
    { type: "model_output", content: [{ type: "audio", data: Buffer.from("first").toString("base64") }, { type: "audio", data: WAV.toString("base64") }] },
  ] }), { status: 200, headers: { "content-type": "application/json" } });

describe("synthesize", () => {
  it("sends exactly the spec's request and returns the last audio block", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => geminiOk());
    const audio = await synthesize("1,248,500 naira.", "gem-key", "Sulafat", fetcher);
    expect(Buffer.from(audio).toString()).toBe(WAV.toString());
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect([init!.method, init!.headers]).toEqual(["POST", { "x-goog-api-key": "gem-key", "content-type": "application/json" }]);
    expect(JSON.parse(init!.body as string)).toEqual({
      model: "gemini-3.8-flash-tts",
      input: [{ type: "user_input", content: [{ type: "text", text: "1,248,500 naira.", annotations: [{ type: "speech_metadata", style: "warm, gentle and caring, like a trusted friend" }] }] }],
      response_format: { type: "audio", mime_type: "audio/wav" },
      generation_config: { speech_config: [{ voice: "Sulafat" }] },
    });
    expect(init!.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    ["a non-2xx status", async () => new Response("quota", { status: 429 }), "Gemini answered 429: quota"],
    ["no audio", async () => new Response(JSON.stringify({ steps: [{ type: "model_output", content: [] }] })), "Gemini's answer had no audio"],
    ["an odd shape", async () => new Response("[]"), "Gemini's answer had an unexpected shape"],
    ["the network", async () => { throw new TypeError("fetch failed"); }, "Gemini could not be reached"],
  ])("fails plainly on %s", async (_case, impl, message) => {
    await expect(synthesize("hi", "k", "Sulafat", vi.fn<typeof fetch>(impl))).rejects.toThrow(message);
  });
});

describe("/api/speak", () => {
  const SECRET = "x".repeat(32);
  const cookie = () => signSession("usr_adaeze", SECRET, Date.now());
  const req = (body: unknown, withCookie = true) =>
    new NextRequest("http://localhost/api/speak", {
      method: "POST",
      headers: { "content-type": "application/json", ...(withCookie && { cookie: `${SESSION_COOKIE}=${cookie()}` }) },
      body: JSON.stringify(body),
    });
  const signed = (text: string, userId = "usr_adaeze") => ({ text, signature: signSpeech(userId, text, SECRET) });

  beforeEach(() => {
    vi.stubEnv("SESSION_SECRET", SECRET);
    vi.stubEnv("GEMINI_API_KEY", "gem-key");
    vi.stubEnv("IVA_VOICE", "");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const answer = async (res: Response) => [res.status, await res.json()];

  it("returns Iva's voice as audio/wav for a signed answer", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => geminiOk());
    vi.stubGlobal("fetch", fetcher);
    const res = await POST(req(signed("Hello Adaeze.")));
    expect([res.status, res.headers.get("content-type"), res.headers.get("cache-control")]).toEqual([200, "audio/wav", "no-store"]);
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe(WAV.toString());
    expect(JSON.parse(fetcher.mock.calls[0][1]!.body as string).generation_config).toEqual({ speech_config: [{ voice: "Sulafat" }] });
  });

  it("uses IVA_VOICE when set", async () => {
    vi.stubEnv("IVA_VOICE", "Achernar");
    const fetcher = vi.fn<typeof fetch>(async () => geminiOk());
    vi.stubGlobal("fetch", fetcher);
    await POST(req(signed("Hi.")));
    expect(JSON.parse(fetcher.mock.calls[0][1]!.body as string).generation_config).toEqual({ speech_config: [{ voice: "Achernar" }] });
  });

  it("500 without a secret, 401 without a session", async () => {
    expect(await answer(await POST(req(signed("Hi."), false)))).toEqual([401, { error: "Sign in to hear Iva." }]);
    vi.stubEnv("SESSION_SECRET", "");
    expect(await answer(await POST(req(signed("Hi."))))).toEqual([500, { error: "SESSION_SECRET must be set to at least 32 characters." }]);
  });

  it.each([
    ["unsigned text", { text: "Say anything", signature: "forged" }],
    ["another person's answer", { text: "Hi.", signature: signSpeech("usr_tunde", "Hi.", SECRET) }],
    ["empty text", { text: "", signature: "x" }],
    ["text over 2,000 characters", { text: "a".repeat(2001), signature: "x" }],
    ["an extra key", { text: "Hi.", signature: signSpeech("usr_adaeze", "Hi.", SECRET), voice: "Puck" }],
  ])("400 for %s, and Gemini is not called", async (_case, body) => {
    const fetcher = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetcher);
    expect(await answer(await POST(req(body)))).toEqual([400, { error: "Iva only reads out her own answers." }]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("503 without GEMINI_API_KEY", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(await answer(await POST(req(signed("Hi."))))).toEqual([503, { error: "Iva's voice is not connected yet: the server has no GEMINI_API_KEY. Add it and restart." }]);
  });

  it("502 when Gemini fails", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>(async () => new Response("down", { status: 500 })));
    expect(await answer(await POST(req(signed("Hi."))))).toEqual([502, { error: "Iva's voice is not available right now. The answer is on screen." }]);
  });
});
