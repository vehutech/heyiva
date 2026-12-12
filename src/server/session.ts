import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { directory } from "./data/store";
import type { Person } from "./scope";

export const SESSION_COOKIE = "iva_session";
export const SESSION_HOURS = 12;
export const SECRET_MISSING = "SESSION_SECRET must be set to at least 32 characters.";

/** The signing secret, or null when it is missing or too short (every session route then answers 500). */
// `pnpm dev` with no SESSION_SECRET signs with this, so a fresh clone runs with no setup. Never used in production.
const DEV_SECRET = "hey-iva-local-development-only-secret";

export function sessionSecret(): string | null {
  const s = process.env.SESSION_SECRET || (process.env.NODE_ENV === "development" ? DEV_SECRET : "");
  return s.length >= 32 ? s : null;
}

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

/** Cookie value `userId.expiry.signature`; expiry is epoch milliseconds. */
export function signSession(userId: string, secret: string, now: number): string {
  const payload = `${userId}.${now + SESSION_HOURS * 60 * 60 * 1000}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** The person behind a user id, from the records, or null when the id is unknown. */
export async function personFor(userId: string): Promise<Person | null> {
  const { businesses, branches, users } = await directory();
  const user = users.find((u) => u.id === userId);
  const business = businesses.find((b) => b.id === user?.businessId);
  if (!user || !business) return null;
  const own = branches.filter((b) => b.businessId === business.id);
  return {
    userId: user.id,
    name: user.name,
    role: user.role,
    businessId: business.id,
    businessName: business.name,
    // In the business's own order, so "Ikeja and Lekki" reads the same everywhere.
    branches: own.filter((b) => user.branchIds.includes(b.id)).map((b) => ({ id: b.id, name: b.name })),
    businessBranchCount: own.length,
  };
}

/** A cookie that fails the signature, has expired, or names an unknown user is no session. */
export async function readSession(value: string | undefined, secret: string, now: number): Promise<Person | null> {
  const parts = value?.split(".") ?? [];
  if (parts.length !== 3) return null;
  const [userId, expiry, signature] = parts;
  const want = Buffer.from(sign(`${userId}.${expiry}`, secret));
  const got = Buffer.from(signature);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  if (!/^\d+$/.test(expiry) || Number(expiry) <= now) return null;
  return personFor(userId);
}

/** The default Working in: "all" for an owner with several branches, otherwise their first branch's name. */
export function defaultWorkingIn(person: Person): string {
  return person.role === "owner" && person.branches.length > 1 ? "all" : person.branches[0].name;
}
