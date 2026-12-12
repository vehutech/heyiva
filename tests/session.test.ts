import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { DELETE, GET, POST } from "@/app/api/session/route";
import { SESSION_COOKIE, personFor, readSession, signSession } from "@/server/session";

const SECRET = "x".repeat(32);
const NOW = Date.UTC(2026, 11, 12, 9);
const HOUR = 60 * 60 * 1000;

const req = (method: string, init: { cookie?: string; body?: unknown } = {}) =>
  new NextRequest("http://localhost/api/session", {
    method,
    headers: { ...(init.cookie && { cookie: `${SESSION_COOKIE}=${init.cookie}` }), "content-type": "application/json" },
    ...(init.body !== undefined && { body: JSON.stringify(init.body) }),
  });

describe("session cookie", () => {
  it("signs userId.expiry.signature and reads it back", async () => {
    const value = signSession("usr_tunde", SECRET, NOW);
    expect(value.split(".").slice(0, 2)).toEqual(["usr_tunde", String(NOW + 12 * HOUR)]);
    expect(await readSession(value, SECRET, NOW)).toEqual({
      userId: "usr_tunde", name: "Tunde Bakare", role: "manager", businessId: "biz_adaeze", businessName: "Adaeze Stores",
      branches: [{ id: "br_lekki", name: "Lekki" }], businessBranchCount: 2,
    });
  });

  it("refuses a forged, expired, malformed or unknown-user cookie", async () => {
    const good = signSession("usr_chiamaka", SECRET, NOW);
    const [, expiry, sig] = good.split(".");
    expect(await readSession(`usr_adaeze.${expiry}.${sig}`, SECRET, NOW)).toBeNull();
    expect(await readSession(good, "y".repeat(32), NOW)).toBeNull();
    expect(await readSession(good, SECRET, NOW + 12 * HOUR)).toBeNull();
    expect(await readSession(signSession("usr_nobody", SECRET, NOW), SECRET, NOW)).toBeNull();
    expect(await readSession("garbage", SECRET, NOW)).toBeNull();
    expect(await readSession(undefined, SECRET, NOW)).toBeNull();
  });

  it("Bola sees only Bola Stores", async () => {
    expect(await personFor("usr_bola")).toMatchObject({ businessId: "biz_bola", branches: [{ id: "br_yaba", name: "Yaba" }], businessBranchCount: 1 });
  });
});

describe("/api/session", () => {
  beforeEach(() => vi.stubEnv("SESSION_SECRET", SECRET));
  afterEach(() => vi.unstubAllEnvs());

  it("POST signs in and GET returns who I am", async () => {
    const res = await POST(req("POST", { body: { userId: "usr_adaeze" } }));
    expect(res.status).toBe(200);
    const cookie = res.cookies.get(SESSION_COOKIE)!;
    expect([cookie.httpOnly, cookie.sameSite, cookie.secure]).toEqual([true, "lax", false]);
    const me = await GET(req("GET", { cookie: cookie.value }));
    expect(me.status).toBe(200);
    expect(await me.json()).toEqual({
      user: { id: "usr_adaeze", name: "Adaeze Okafor", role: "owner" },
      business: { name: "Adaeze Stores", slug: "adaeze" },
      branches: [{ id: "br_ikeja", name: "Ikeja" }, { id: "br_lekki", name: "Lekki" }],
      workingIn: "all",
    });
  });

  it("defaults Working in to the first branch for one-branch people", async () => {
    const res = await POST(req("POST", { body: { userId: "usr_chiamaka" } }));
    expect((await res.json()).workingIn).toBe("Ikeja");
  });

  it.each([
    [{}, 400, "Choose who you are from the list."],
    ["not json", 400, "Choose who you are from the list."],
    [{ userId: "usr_nobody" }, 404, "That person is not in the demo. Choose someone from the list."],
  ])("POST %j answers %i", async (body, status, text) => {
    const res = await POST(req("POST", { body }));
    expect([res.status, await res.json()]).toEqual([status, { error: text }]);
  });

  it("GET without a valid session is 401", async () => {
    const res = await GET(req("GET", { cookie: "usr_adaeze.9999999999999.forged" }));
    expect([res.status, await res.json()]).toEqual([401, { error: "You are not signed in. Choose who you are on the sign-in page." }]);
  });

  it("DELETE clears the cookie", () => {
    const res = DELETE();
    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")).toContain(`${SESSION_COOKIE}=;`);
  });

  it("every route answers 500 without a 32-character secret", async () => {
    vi.stubEnv("SESSION_SECRET", "short");
    const want = { error: "SESSION_SECRET must be set to at least 32 characters." };
    for (const res of [await GET(req("GET")), await POST(req("POST", { body: { userId: "usr_adaeze" } })), DELETE()]) {
      expect([res.status, await res.json()]).toEqual([500, want]);
    }
  });
});

describe("when the records cannot be read", () => {
  beforeEach(() => vi.stubEnv("SESSION_SECRET", SECRET));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("the session routes answer in plain words", async () => {
    const { useDb } = await import("@/server/data/db");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = { query: async () => Promise.reject(new Error("connection refused")), transaction: async () => undefined };
    const { db } = await import("@/server/data/db");
    const working = await db();
    useDb(broken);
    try {
      const res = await POST(req("POST", { body: { userId: "usr_adaeze" } }));
      expect([res.status, await res.json()]).toEqual([503, { error: "Iva could not open your records just now. Try again in a minute." }]);
    } finally {
      useDb(working);
    }
  });
});
