import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

// Iva's voice (feature 05, decision 0008).

export const SPEECH_CHARS = 2000;
export const TTS_MODEL = "gemini-3.8-flash-tts";
export const DEFAULT_VOICE = "Sulafat";
export const VOICE_STYLE = "warm, gentle and caring, like a trusted friend";
const TTS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

/** "₦1,248,500" → "1,248,500 naira"; "₦12.50" → "12 naira 50 kobo"; "₦0.05" → "5 kobo"; "-₦716,000" → "minus 716,000 naira". */
function sayAmount(_match: string, minus: string, whole: string, kobo: string | undefined): string {
  const parts = [whole !== "0" ? `${whole} naira` : "", kobo && Number(kobo) > 0 ? `${Number(kobo)} kobo` : ""].filter(Boolean);
  return `${minus ? "minus " : ""}${parts.length ? parts.join(" ") : "0 naira"}`;
}

/** The written answer as Iva says it: made by code from the same text, so a spoken figure is the written figure. */
export function spokenText(answer: string): string {
  const said = answer
    .split("\n")
    .filter((line) => !line.trim().startsWith("From:"))
    .map((line) => line.replace(/(-?)₦(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?/g, sayAmount).replace(/[*_#`]/g, "").trim())
    .filter(Boolean)
    .join(" ")
    .trim();
  if (said.length <= SPEECH_CHARS) return said;
  const head = said.slice(0, SPEECH_CHARS);
  const end = Math.max(head.lastIndexOf("."), head.lastIndexOf("?"), head.lastIndexOf("!"));
  return end > 0 ? head.slice(0, end + 1) : head;
}

const signature = (userId: string, text: string, secret: string) =>
  createHmac("sha256", secret).update(`speech.${userId}.${text}`).digest("base64url");

export const signSpeech = signature;

/** Only words the server signed for this person may be spoken. */
export function verifySpeech(userId: string, text: string, sig: string, secret: string): boolean {
  const want = Buffer.from(signature(userId, text, secret));
  const got = Buffer.from(sig);
  return got.length === want.length && timingSafeEqual(got, want);
}

const GeminiAudio = z.object({
  steps: z.array(
    z.object({ type: z.string(), content: z.array(z.object({ type: z.string(), data: z.string().optional() })).optional() }),
  ),
});

export class VoiceUnavailable extends Error {}

/** Ask Gemini to say `text` in Iva's voice; resolves to WAV bytes (24 kHz, mono, 16-bit). */
export async function synthesize(text: string, apiKey: string, voice: string, fetcher: typeof fetch = fetch): Promise<Uint8Array<ArrayBuffer>> {
  let response: Response;
  try {
    response = await fetcher(TTS_URL, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify({
        model: TTS_MODEL,
        input: [{ type: "user_input", content: [{ type: "text", text, annotations: [{ type: "speech_metadata", style: VOICE_STYLE }] }] }],
        response_format: { type: "audio", mime_type: "audio/wav" },
        generation_config: { speech_config: [{ voice }] },
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (cause) {
    throw new VoiceUnavailable("Gemini could not be reached", { cause });
  }
  if (!response.ok) throw new VoiceUnavailable(`Gemini answered ${response.status}: ${(await response.text().catch(() => "")).slice(0, 500)}`);
  const parsed = GeminiAudio.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new VoiceUnavailable("Gemini's answer had an unexpected shape");
  const audio = parsed.data.steps
    .filter((s) => s.type === "model_output")
    .flatMap((s) => s.content ?? [])
    .filter((c) => c.type === "audio" && c.data)
    .at(-1);
  if (!audio?.data) throw new VoiceUnavailable("Gemini's answer had no audio");
  return new Uint8Array(Buffer.from(audio.data, "base64"));
}
