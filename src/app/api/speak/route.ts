import type { NextRequest } from "next/server";
import { z } from "zod";
import { DEFAULT_VOICE, SPEECH_CHARS, VoiceUnavailable, synthesize, verifySpeech } from "@/server/iva/speech";
import { recordsError } from "@/server/data/db";
import { SECRET_MISSING, SESSION_COOKIE, readSession, sessionSecret } from "@/server/session";

const error = (status: number, text: string) => Response.json({ error: text }, { status });
const Body = z.object({ text: z.string().min(1).max(SPEECH_CHARS), signature: z.string().min(1) }).strict();

export async function POST(request: NextRequest) {
  const secret = sessionSecret();
  if (!secret) return error(500, SECRET_MISSING);
  let person;
  try {
    person = await readSession(request.cookies.get(SESSION_COOKIE)?.value, secret, Date.now());
  } catch (cause) {
    return error(503, recordsError(cause));
  }
  if (!person) return error(401, "Sign in to hear Iva.");
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success || !verifySpeech(person.userId, body.data.text, body.data.signature, secret)) {
    return error(400, "Iva only reads out her own answers.");
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) return error(503, "Iva's voice is not connected yet: the server has no GEMINI_API_KEY. Add it and restart.");
  try {
    const audio = await synthesize(body.data.text, key, process.env.IVA_VOICE || DEFAULT_VOICE);
    return new Response(audio, { headers: { "content-type": "audio/wav", "cache-control": "no-store" } });
  } catch (cause) {
    if (!(cause instanceof VoiceUnavailable)) throw cause;
    console.error("Iva's voice failed", cause);
    return error(502, "Iva's voice is not available right now. The answer is on screen.");
  }
}
