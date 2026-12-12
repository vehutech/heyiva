import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { demoUsers, factsFor } from "./data/store";
import type { Person } from "./scope";

export const SESSION_COOKIE = "iva_session";
export const SESSION_HOURS = 12;
export const SECRET_MISSING = "SESSION_SECRET must be set to at least 32 characters.";

/** The signing secret, or null when it is missing or too short (every session route then answers 500). */
export function sessionSecret(): string | null {
  const s = process.env.SESSION_SECRET ?? "";
  return s.length >= 32 ? s : null;
}

const sign = (payload: string, secret: string) => createHmac("sha256", secret).update(payload).digest("base64url");

/** Cookie value `userId.expiry.signature`; expiry is epoch milliseconds. */
export function signSession(userId: string, secret: string, now: number): string {
  const payload = `${userId}.${now + SESSION_HOURS * 60 * 60 * 1000}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** The person behind a seed user id, or null when the id is unknown. */
export function personFor(userId: string): Person | null {
  const user = demoUsers().find((u) => u.id === userId);
  if (!user) return null;
  const facts = factsFor(user.businessId);
  return {
    userId: user.id,
    name: user.name,
    role: user.role,
    businessId: facts.business.id,
    businessName: facts.business.name,
    // In the business's own order, so "Ikeja and Lekki" reads the same everywhere.
    branches: facts.branches.filter((b) => user.branchIds.includes(b.id)).map((b) => ({ id: b.id, name: b.name })),
    businessBranchCount: facts.branches.length,
  };
}

/** A cookie that fails the signature, has expired, or names an unknown user is no session. */
export function readSession(value: string | undefined, secret: string, now: number): Person | null {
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
