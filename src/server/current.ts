import "server-only";
import { cookies } from "next/headers";
import type { Person } from "./scope";
import { SESSION_COOKIE, readSession, sessionSecret } from "./session";

/** The signed-in person for a server page, or null (no secret, no cookie, or an invalid one). */
export async function currentPerson(): Promise<Person | null> {
  const secret = sessionSecret();
  if (!secret) return null;
  return readSession((await cookies()).get(SESSION_COOKIE)?.value, secret, Date.now());
}
