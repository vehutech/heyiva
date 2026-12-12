import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  SECRET_MISSING, SESSION_COOKIE, SESSION_HOURS, defaultWorkingIn, personFor, readSession, sessionSecret, signSession,
} from "@/server/session";
import { recordsError } from "@/server/data/db";
import { directory } from "@/server/data/store";
import type { Person } from "@/server/scope";

const error = (status: number, text: string) => NextResponse.json({ error: text }, { status });
/** A database failure becomes a plain sentence, never a stack trace. */
async function guarded(handler: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await handler();
  } catch (cause) {
    return error(503, recordsError(cause));
  }
}

const Body = z.object({ userId: z.string().min(1) }).strict();

function view(person: Person, slug: string) {
  return {
    user: { id: person.userId, name: person.name, role: person.role },
    business: { name: person.businessName, slug },
    branches: person.branches,
    workingIn: defaultWorkingIn(person),
  };
}

const slugOf = async (person: Person) => (await directory()).businesses.find((b) => b.id === person.businessId)!.slug;

export async function GET(request: NextRequest) {
  return guarded(async () => {
  const secret = sessionSecret();
  if (!secret) return error(500, SECRET_MISSING);
  const person = await readSession(request.cookies.get(SESSION_COOKIE)?.value, secret, Date.now());
  if (!person) return error(401, "You are not signed in. Choose who you are on the sign-in page.");
  return NextResponse.json(view(person, await slugOf(person)));
  });
}

export async function POST(request: NextRequest) {
  return guarded(async () => {
  const secret = sessionSecret();
  if (!secret) return error(500, SECRET_MISSING);
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return error(400, "Choose who you are from the list.");
  const person = await personFor(body.data.userId);
  if (!person) return error(404, "That person is not in the demo. Choose someone from the list.");
  if (person.branches.length === 0) {
    return error(403, "This person has no shop to work in yet. Ask the owner to add them to one.");
  }
  const response = NextResponse.json(view(person, await slugOf(person)));
  response.cookies.set(SESSION_COOKIE, signSession(person.userId, secret, Date.now()), {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: "/",
    maxAge: SESSION_HOURS * 60 * 60,
  });
  return response;
  });
}

export function DELETE() {
  const secret = sessionSecret();
  if (!secret) return error(500, SECRET_MISSING);
  const response = new NextResponse(null, { status: 204 });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
