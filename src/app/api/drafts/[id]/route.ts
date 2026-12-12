import type { NextRequest } from "next/server";
import { z } from "zod";
import { demoToday } from "@/lib/dates";
import { recordsError } from "@/server/data/db";
import { decide } from "@/server/drafts";
import { SECRET_MISSING, SESSION_COOKIE, readSession, sessionSecret } from "@/server/session";

const error = (status: number, text: string) => Response.json({ error: text }, { status });
const Body = z.object({ action: z.enum(["confirm", "discard"]) }).strict();

/** Confirm or discard a stock-in draft (feature 04). The person and business come from the session only. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const secret = sessionSecret();
  if (!secret) return error(500, SECRET_MISSING);
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return error(400, 'Send { "action": "confirm" } or { "action": "discard" }.');
  try {
    const person = await readSession(request.cookies.get(SESSION_COOKIE)?.value, secret, Date.now());
    if (!person) return error(401, "You are not signed in. Choose who you are on the sign-in page.");
    const { status, body: result } = await decide(person, (await params).id, body.data.action, demoToday());
    return Response.json(result, { status });
  } catch (cause) {
    return error(503, recordsError(cause));
  }
}
