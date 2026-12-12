import type { NextRequest } from "next/server";
import { z } from "zod";
import { demoToday } from "@/lib/dates";
import type { IvaEvent } from "@/lib/events";
import { ivaClient } from "@/server/iva/model";
import { run } from "@/server/iva/run";
import { branchRefusal, workingInChoices } from "@/server/scope";
import { recordsError } from "@/server/data/db";
import { SECRET_MISSING, SESSION_COOKIE, readSession, sessionSecret } from "@/server/session";

const error = (status: number, text: string) => Response.json({ error: text }, { status });
const QUESTION_ERROR = "Ask a question of 1 to 1,000 characters.";

const Question = z.string().trim().min(1).max(1000);
const Body = z
  .object({
    question: Question,
    history: z.array(z.object({ question: Question, answer: z.string().max(100_000) }).strict()).max(3),
    workingIn: z.string(),
  })
  .strict();

export async function POST(request: NextRequest) {
  const secret = sessionSecret();
  if (!secret) return error(500, SECRET_MISSING);
  let person;
  try {
    person = await readSession(request.cookies.get(SESSION_COOKIE)?.value, secret, Date.now());
  } catch (cause) {
    return error(503, recordsError(cause));
  }
  if (!person) return error(401, "Sign in to ask Iva a question.");
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return error(400, QUESTION_ERROR);
  const { question, history, workingIn } = body.data;
  if (!workingInChoices(person).includes(workingIn)) return error(400, branchRefusal(person, workingIn.trim()));

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: IvaEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try {
        await run({ client: ivaClient(), person, workingIn, question, history, today: demoToday(), send, signal: request.signal, speechSecret: secret });
      } catch (cause) {
        // run() turns every model and tool failure into a notice; reaching here is a bug in the loop itself.
        console.error("Iva's loop failed", cause);
      } finally {
        try {
          controller.close();
        } catch {
          // The browser already left.
        }
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
