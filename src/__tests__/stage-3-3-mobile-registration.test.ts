import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import {
  isValidIndianE164Mobile,
  normalizeIndianMobile,
} from "@/lib/auth/mobile";
import { registerAccountMobile } from "@/lib/auth/accounts";
import type { IdentityDbClient, SqlParam } from "@/lib/auth/db";
import {
  HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH,
  canAccessHouseholdWorkspace,
  evaluateHouseholdApiGate,
  evaluateHouseholdRouteGate,
} from "@/lib/auth/accessGate";
import {
  SESSION_COOKIE_DEV,
  createAuthSession,
} from "@/lib/auth/sessions";

describe("Stage 3.3 — Indian Mobile Normalisation & Validation", () => {
  it("normalises valid Indian formats including spaces, hyphens, and Indic numerals", () => {
    const validInputs = [
      ["9876543210", "+919876543210"],
      ["+919876543210", "+919876543210"],
      ["919876543210", "+919876543210"],
      ["09876543210", "+919876543210"],
      ["+91 98765-43210", "+919876543210"],
      ["  98765 43210  ", "+919876543210"],
      ["(+91) 60000.00000", "+916000000000"],
      ["71234-56789", "+917123456789"],
      ["89898 98989", "+918989898989"],
      ["૯૮૭૬૫૪૩૨૧૦", "+919876543210"], // Gujarati digits
      ["+९१ ९८७६५-४३२१०", "+919876543210"], // Devanagari digits
    ];
    for (const [raw, expected] of validInputs) {
      expect(normalizeIndianMobile(raw), `Input: ${raw}`).toEqual({
        ok: true,
        normalized: expected,
      });
      expect(isValidIndianE164Mobile(expected)).toBe(true);
    }
  });

  it("rejects invalid starting digits, lengths, characters, and malformed country codes", () => {
    const invalidInputs: unknown[] = [
      "",
      "   ",
      null,
      undefined,
      1234567890,
      "5876543210", // starts with 5
      "1234567890", // starts with 1
      "0000000000",
      "987654321", // 9 digits
      "98765432101", // 11 digits
      "9876543210a", // letter
      "abc9876543210",
      "++919876543210", // malformed country code
      "00919876543210",
      "+929876543210", // non-Indian
      "+14155551234", // US
      "+91 5876543210",
      "+919876543210\n",
      "9876543210 ext 1",
    ];
    for (const bad of invalidInputs) {
      expect(normalizeIndianMobile(bad), `Expected invalid: ${String(bad)}`).toEqual({
        ok: false,
        error: "invalid_mobile",
      });
    }
    expect(isValidIndianE164Mobile("+915876543210")).toBe(false);
    expect(isValidIndianE164Mobile("9876543210")).toBe(false);
  });
});

interface MockAccountRow {
  id: string;
  google_sub: string;
  google_email: string;
  mobile_normalized: string | null;
  mobile_verified_at: string | null;
  registration_status: string;
}

function makeInMemoryAccountDb(initial: MockAccountRow[]): {
  db: IdentityDbClient;
  rows: Map<string, MockAccountRow>;
} {
  const rows = new Map(initial.map((r) => [r.id, { ...r }]));
  const db: IdentityDbClient = {
    async queryRows<T>(sql: string, params: readonly SqlParam[] = []) {
      if (sql.includes("FROM accounts") && sql.includes("WHERE id = ?")) {
        const found = rows.get(String(params[0]));
        return (found ? [{ ...found }] : []) as T[];
      }
      return [] as T[];
    },
    async execute(sql: string, params: readonly SqlParam[] = []) {
      if (
        sql.includes("UPDATE accounts") &&
        sql.includes("SET mobile_normalized = ?")
      ) {
        const [mobile, id] = params.map(String);
        const target = rows.get(id);
        if (
          !target ||
          target.registration_status !== "pending_mobile" ||
          target.mobile_normalized !== null
        ) {
          return { affectedRows: 0 };
        }
        // Enforce TiDB UNIQUE KEY uk_accounts_mobile_normalized (error 1062)
        for (const r of rows.values()) {
          if (r.id !== id && r.mobile_normalized === mobile) {
            throw Object.assign(new Error("dup"), {
              errno: 1062,
              code: "ER_DUP_ENTRY",
              sqlMessage:
                "Duplicate entry for key 'accounts.uk_accounts_mobile_normalized'",
            });
          }
        }
        target.mobile_normalized = mobile;
        target.registration_status = "active";
        // mobile_verified_at MUST remain NULL!
        return { affectedRows: 1 };
      }
      return { affectedRows: 0 };
    },
  };
  return { db, rows };
}

describe("Stage 3.3 — Account Mobile Registration & DB Rules", () => {
  it("activates pending_mobile account while leaving mobile_verified_at strictly NULL", async () => {
    const { db, rows } = makeInMemoryAccountDb([
      {
        id: "acc-1",
        google_sub: "sub-1",
        google_email: "user@example.com",
        mobile_normalized: null,
        mobile_verified_at: null,
        registration_status: "pending_mobile",
      },
    ]);

    const res = await registerAccountMobile(db, "acc-1", "+919876543210");
    expect(res).toEqual({
      ok: true,
      registrationStatus: "active",
      alreadyRegistered: false,
      mobileVerified: false,
    });
    expect(rows.get("acc-1")?.registration_status).toBe("active");
    expect(rows.get("acc-1")?.mobile_normalized).toBe("+919876543210");
    expect(rows.get("acc-1")?.mobile_verified_at).toBeNull();
  });

  it("handles duplicate mobile (1062) safely without overwriting either account", async () => {
    const { db, rows } = makeInMemoryAccountDb([
      {
        id: "acc-owner",
        google_sub: "sub-owner",
        google_email: "secret-owner@example.com",
        mobile_normalized: "+919876543210",
        mobile_verified_at: null,
        registration_status: "active",
      },
      {
        id: "acc-new",
        google_sub: "sub-new",
        google_email: "new@example.com",
        mobile_normalized: null,
        mobile_verified_at: null,
        registration_status: "pending_mobile",
      },
    ]);

    const res = await registerAccountMobile(db, "acc-new", "+919876543210");
    expect(res).toEqual({ ok: false, reason: "mobile_unavailable" });
    expect(rows.get("acc-owner")?.mobile_normalized).toBe("+919876543210");
    expect(rows.get("acc-new")?.registration_status).toBe("pending_mobile");
    expect(rows.get("acc-new")?.mobile_normalized).toBeNull();
  });

  it("handles concurrent duplicate attempts cleanly (strictly one succeeds)", async () => {
    const { db, rows } = makeInMemoryAccountDb([
      {
        id: "acc-a",
        google_sub: "sub-a",
        google_email: "a@example.com",
        mobile_normalized: null,
        mobile_verified_at: null,
        registration_status: "pending_mobile",
      },
      {
        id: "acc-b",
        google_sub: "sub-b",
        google_email: "b@example.com",
        mobile_normalized: null,
        mobile_verified_at: null,
        registration_status: "pending_mobile",
      },
    ]);

    const [ra, rb] = await Promise.all([
      registerAccountMobile(db, "acc-a", "+919811122233"),
      registerAccountMobile(db, "acc-b", "+919811122233"),
    ]);
    const successes = [ra, rb].filter((r) => r.ok);
    const conflicts = [ra, rb].filter((r) => !r.ok && r.reason === "mobile_unavailable");
    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(1);
    const activeCount = [...rows.values()].filter(
      (r) => r.registration_status === "active"
    ).length;
    expect(activeCount).toBe(1);
  });

  it("is idempotent for same account + same number, rejects changing an existing number, and blocks disabled/invalid states", async () => {
    const { db, rows } = makeInMemoryAccountDb([
      {
        id: "acc-active",
        google_sub: "sub-act",
        google_email: "act@example.com",
        mobile_normalized: "+919876543210",
        mobile_verified_at: null,
        registration_status: "active",
      },
      {
        id: "acc-dis",
        google_sub: "sub-dis",
        google_email: "dis@example.com",
        mobile_normalized: null,
        mobile_verified_at: null,
        registration_status: "disabled",
      },
      {
        id: "acc-bad",
        google_sub: "sub-bad",
        google_email: "bad@example.com",
        mobile_normalized: null,
        mobile_verified_at: null,
        registration_status: "unknown_status",
      },
    ]);

    // Same account + same mobile -> idempotent success
    expect(await registerAccountMobile(db, "acc-active", "+919876543210")).toEqual({
      ok: true,
      registrationStatus: "active",
      alreadyRegistered: true,
      mobileVerified: false,
    });

    // Existing mobile CANNOT be overwritten
    expect(await registerAccountMobile(db, "acc-active", "+919999988888")).toEqual({
      ok: false,
      reason: "mobile_change_not_allowed",
    });
    expect(rows.get("acc-active")?.mobile_normalized).toBe("+919876543210");

    // Disabled account rejected & NEVER reactivated
    expect(await registerAccountMobile(db, "acc-dis", "+919123456789")).toEqual({
      ok: false,
      reason: "account_disabled",
    });
    expect(rows.get("acc-dis")?.registration_status).toBe("disabled");

    // Invalid registration status fails closed
    await expect(
      registerAccountMobile(db, "acc-bad", "+919123456789")
    ).rejects.toThrow("invalid_registration_status");

    // DB failure fails closed without activation
    const failDb: IdentityDbClient = {
      async queryRows() {
        throw new Error("TIDB_DOWN");
      },
      async execute() {
        throw new Error("TIDB_DOWN");
      },
    };
    await expect(
      registerAccountMobile(failDb, "acc-active", "+919876543210")
    ).rejects.toThrow("TIDB_DOWN");
  });

  it("handles concurrent same-account race when affectedRows === 0 by re-reading cleanly", async () => {
    const row: MockAccountRow = {
      id: "acc-race",
      google_sub: "sub-race",
      google_email: "race@example.com",
      mobile_normalized: null,
      mobile_verified_at: null,
      registration_status: "pending_mobile",
    };
    let reads = 0;
    const raceDb: IdentityDbClient = {
      async queryRows<T>() {
        reads += 1;
        if (reads === 1) return [{ ...row }] as T[];
        // Second read after losing UPDATE race shows same mobile already active
        return [
          {
            ...row,
            mobile_normalized: "+919876543210",
            registration_status: "active",
          },
        ] as T[];
      },
      async execute() {
        return { affectedRows: 0 };
      },
    };

    const res = await registerAccountMobile(raceDb, "acc-race", "+919876543210");
    expect(res).toEqual({
      ok: true,
      registrationStatus: "active",
      alreadyRegistered: true,
      mobileVerified: false,
    });
  });
});

describe("Stage 3.3 — POST /api/auth/mobile API Security & Release Gate", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    process.env.APP_ORIGIN = "http://localhost:3000";
    process.env.DATABASE_URL = "mysql://user:pass@host:4000/sangini_identity";
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...origEnv };
  });

  it("enforces CSRF, auth, ignores client accountId, hides duplicate details, sets no-store, and keeps Stage 3.4 gate CLOSED", async () => {
    const dbMod = await import("@/lib/auth/db");
    const { POST } = await import("@/app/api/auth/mobile/route");

    const accounts = new Map<string, MockAccountRow>([
      [
        "acc-session-owner",
        {
          id: "acc-session-owner",
          google_sub: "sub-me",
          google_email: "me@example.com",
          mobile_normalized: null,
          mobile_verified_at: null,
          registration_status: "pending_mobile",
        },
      ],
      [
        "acc-victim",
        {
          id: "acc-victim",
          google_sub: "sub-vic",
          google_email: "private-victim@example.com",
          mobile_normalized: "+919800011122",
          mobile_verified_at: null,
          registration_status: "active",
        },
      ],
    ]);
    const sessions = new Map<
      string,
      {
        session_id: string;
        token_hash: string;
        account_id: string;
        created_at: string;
        expires_at: string;
        last_seen_at: string;
        revoked_at: string | null;
      }
    >();

    const mockDb: IdentityDbClient = {
      async queryRows<T>(sql: string, params: readonly SqlParam[] = []) {
        if (sql.includes("FROM auth_sessions s")) {
          const s = sessions.get(String(params[0]));
          if (!s) return [] as T[];
          const acc = accounts.get(s.account_id);
          return (acc ? [{ ...s, ...acc }] : []) as T[];
        }
        if (sql.includes("FROM accounts") && sql.includes("WHERE id = ?")) {
          const found = accounts.get(String(params[0]));
          return (found ? [{ ...found }] : []) as T[];
        }
        return [] as T[];
      },
      async execute(sql: string, params: readonly SqlParam[] = []) {
        if (sql.startsWith("INSERT INTO auth_sessions")) {
          const [id, hash, accountId, created, expires, lastSeen] = params.map(String);
          sessions.set(hash, {
            session_id: id,
            token_hash: hash,
            account_id: accountId,
            created_at: created,
            expires_at: expires,
            last_seen_at: lastSeen,
            revoked_at: null,
          });
          return { affectedRows: 1 };
        }
        if (sql.includes("SET mobile_normalized = ?")) {
          const [mobile, id] = params.map(String);
          const target = accounts.get(id);
          if (!target || target.registration_status !== "pending_mobile") {
            return { affectedRows: 0 };
          }
          for (const a of accounts.values()) {
            if (a.id !== id && a.mobile_normalized === mobile) {
              throw Object.assign(new Error("dup"), {
                errno: 1062,
                code: "ER_DUP_ENTRY",
                sqlMessage: "Duplicate entry for key 'accounts.uk_accounts_mobile_normalized'",
              });
            }
          }
          target.mobile_normalized = mobile;
          target.registration_status = "active";
          return { affectedRows: 1 };
        }
        return { affectedRows: 0 };
      },
    };

    const { rawToken } = await createAuthSession(mockDb, "acc-session-owner");
    vi.spyOn(dbMod, "getIdentityDb").mockReturnValue(mockDb);

    // 1. CSRF failure rejected
    const csrfRes = await POST(
      new NextRequest("http://localhost:3000/api/auth/mobile", {
        method: "POST",
        headers: {
          origin: "https://evil.example.com",
          "content-type": "application/json",
          cookie: `${SESSION_COOKIE_DEV}=${rawToken}`,
        },
        body: JSON.stringify({ mobile: "9876543210" }),
      })
    );
    expect(csrfRes.status).toBe(403);
    expect(csrfRes.headers.get("cache-control")).toBe("no-store");

    // 2. Unauthenticated rejected
    const unauthRes = await POST(
      new NextRequest("http://localhost:3000/api/auth/mobile", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
        },
        body: JSON.stringify({ mobile: "9876543210" }),
      })
    );
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.headers.get("cache-control")).toBe("no-store");

    // 3. Invalid session rejected & cookie cleared
    const badSesRes = await POST(
      new NextRequest("http://localhost:3000/api/auth/mobile", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          cookie: `${SESSION_COOKIE_DEV}=${"z".repeat(43)}`,
        },
        body: JSON.stringify({ mobile: "9876543210" }),
      })
    );
    expect(badSesRes.status).toBe(401);
    expect(badSesRes.headers.get("set-cookie")).toContain("Max-Age=0");

    // 4. Duplicate mobile -> generic 409, ZERO victim info leaked, session preserved
    const dupRes = await POST(
      new NextRequest("http://localhost:3000/api/auth/mobile", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          cookie: `${SESSION_COOKIE_DEV}=${rawToken}`,
        },
        body: JSON.stringify({ mobile: "98000 11122" }),
      })
    );
    expect(dupRes.status).toBe(409);
    const dupText = await dupRes.text();
    expect(dupText).not.toContain("private-victim");
    expect(dupText).not.toContain("acc-victim");
    expect(dupRes.headers.get("set-cookie")).toBeNull(); // session preserved!
    expect(dupRes.headers.get("cache-control")).toBe("no-store");
    expect(accounts.get("acc-session-owner")?.registration_status).toBe("pending_mobile");

    // 5. Client-supplied accountId/mobileVerifiedAt ignored; activates ONLY session owner; mobileVerified=false; Stage 3.4 gate CLOSED
    const okRes = await POST(
      new NextRequest("http://localhost:3000/api/auth/mobile", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          cookie: `${SESSION_COOKIE_DEV}=${rawToken}`,
        },
        body: JSON.stringify({
          mobile: "+91 98765-43210",
          accountId: "acc-victim",
          registrationStatus: "active",
          mobileVerifiedAt: "2026-12-25T00:00:00Z",
        }),
      })
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toBe("no-store");
    expect(await okRes.json()).toEqual({
      ok: true,
      registrationStatus: "active",
      alreadyRegistered: false,
      mobileVerified: false,
      workspaceAccessEnabled: true,
      releaseGate: "enabled",
    });
    expect(accounts.get("acc-session-owner")?.mobile_normalized).toBe("+919876543210");
    expect(accounts.get("acc-session-owner")?.mobile_verified_at).toBeNull();
    expect(accounts.get("acc-victim")?.mobile_normalized).toBe("+919800011122"); // untouched!

    // 6. Stage 3.5.3 controlled activation: active allowed, pending_mobile/disabled blocked
    expect(HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH).toBe(true);
    expect(canAccessHouseholdWorkspace("active")).toBe(true);
    expect(canAccessHouseholdWorkspace("pending_mobile")).toBe(false);
    expect(canAccessHouseholdWorkspace("disabled")).toBe(false);
    expect(
      evaluateHouseholdRouteGate({ pathname: "/home", hasAuthSessionCookie: true })
    ).toEqual({ allow: true });
    expect(
      evaluateHouseholdApiGate({ pathname: "/api/organize", hasAuthSessionCookie: true })
    ).toEqual({ allow: true });
  });

  it("rejects oversized request bodies (> 1 KB) and enforces Redis rate limiting (429 / fail-closed 503)", async () => {
    const dbMod = await import("@/lib/auth/db");
    const redisMod = await import("@/lib/redisAtomic");
    const { POST } = await import("@/app/api/auth/mobile/route");

    const accounts = new Map<string, MockAccountRow>([
      [
        "acc-rl",
        {
          id: "acc-rl",
          google_sub: "sub-rl",
          google_email: "rl@example.com",
          mobile_normalized: null,
          mobile_verified_at: null,
          registration_status: "pending_mobile",
        },
      ],
    ]);
    const sessions = new Map<
      string,
      {
        session_id: string;
        token_hash: string;
        account_id: string;
        created_at: string;
        expires_at: string;
        last_seen_at: string;
        revoked_at: string | null;
      }
    >();
    const mockDb: IdentityDbClient = {
      async queryRows<T>(sql: string, params: readonly SqlParam[] = []) {
        if (sql.includes("FROM auth_sessions s")) {
          const s = sessions.get(String(params[0]));
          if (!s) return [] as T[];
          const acc = accounts.get(s.account_id);
          return (acc ? [{ ...s, ...acc }] : []) as T[];
        }
        return [] as T[];
      },
      async execute(sql: string, params: readonly SqlParam[] = []) {
        if (sql.startsWith("INSERT INTO auth_sessions")) {
          const [id, hash, accountId, created, expires, lastSeen] = params.map(String);
          sessions.set(hash, {
            session_id: id,
            token_hash: hash,
            account_id: accountId,
            created_at: created,
            expires_at: expires,
            last_seen_at: lastSeen,
            revoked_at: null,
          });
          return { affectedRows: 1 };
        }
        return { affectedRows: 0 };
      },
    };
    const { rawToken } = await createAuthSession(mockDb, "acc-rl");
    vi.spyOn(dbMod, "getIdentityDb").mockReturnValue(mockDb);

    // 1. Oversized body (> 1 KB) rejected with 413
    const hugeRes = await POST(
      new NextRequest("http://localhost:3000/api/auth/mobile", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          cookie: `${SESSION_COOKIE_DEV}=${rawToken}`,
        },
        body: JSON.stringify({ mobile: "9876543210", pad: "x".repeat(1200) }),
      })
    );
    expect(hugeRes.status).toBe(413);
    expect(hugeRes.headers.get("cache-control")).toBe("no-store");

    // 2. Redis rate-limit exhausted -> 429
    vi.spyOn(redisMod, "isRedisConfigured").mockReturnValue(true);
    const slotSpy = vi.spyOn(redisMod, "atomicReserveSlot").mockResolvedValue(-1);
    const rlRes = await POST(
      new NextRequest("http://localhost:3000/api/auth/mobile", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          cookie: `${SESSION_COOKIE_DEV}=${rawToken}`,
        },
        body: JSON.stringify({ mobile: "9876543210" }),
      })
    );
    expect(rlRes.status).toBe(429);
    expect(rlRes.headers.get("cache-control")).toBe("no-store");

    // 3. Redis unavailable -> fail closed 503
    slotSpy.mockResolvedValue(null);
    const downRes = await POST(
      new NextRequest("http://localhost:3000/api/auth/mobile", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          cookie: `${SESSION_COOKIE_DEV}=${rawToken}`,
        },
        body: JSON.stringify({ mobile: "9876543210" }),
      })
    );
    expect(downRes.status).toBe(503);
    expect(downRes.headers.get("cache-control")).toBe("no-store");

    // 4. Redis throws/rejects -> controlled fail-closed 503
    slotSpy.mockRejectedValue(new Error("REDIS_TIMEOUT"));
    const throwRes = await POST(
      new NextRequest("http://localhost:3000/api/auth/mobile", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          cookie: `${SESSION_COOKIE_DEV}=${rawToken}`,
        },
        body: JSON.stringify({ mobile: "9876543210" }),
      })
    );
    expect(throwRes.status).toBe(503);
    expect(throwRes.headers.get("cache-control")).toBe("no-store");
  });

  it("fails closed with 503 when APP_ORIGIN is missing in production or getIdentityDb() throws", async () => {
    const dbMod = await import("@/lib/auth/db");
    const { POST } = await import("@/app/api/auth/mobile/route");

    // 1. Missing APP_ORIGIN in production -> 503 (never falls back to req.nextUrl.origin)
    delete process.env.APP_ORIGIN;
    vi.stubEnv("NODE_ENV", "production");
    try {
      const noOriginRes = await POST(
        new NextRequest("https://sangini-app.vercel.app/api/auth/mobile", {
          method: "POST",
          headers: {
            origin: "https://sangini-app.vercel.app",
            "content-type": "application/json",
            cookie: `${SESSION_COOKIE_DEV}=${"a".repeat(43)}`,
          },
          body: JSON.stringify({ mobile: "9876543210" }),
        })
      );
      expect(noOriginRes.status).toBe(503);
      expect(noOriginRes.headers.get("cache-control")).toBe("no-store");
      expect(await noOriginRes.json()).toEqual({
        ok: false,
        error: "service_unavailable",
      });
    } finally {
      vi.unstubAllEnvs();
    }

    // 2. getIdentityDb() initialization failure -> controlled 503
    process.env.APP_ORIGIN = "http://localhost:3000";
    vi.spyOn(dbMod, "getIdentityDb").mockImplementation(() => {
      throw new Error("POOL_INIT_FAILED");
    });
    const dbInitRes = await POST(
      new NextRequest("http://localhost:3000/api/auth/mobile", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          cookie: `${SESSION_COOKIE_DEV}=${"a".repeat(43)}`,
        },
        body: JSON.stringify({ mobile: "9876543210" }),
      })
    );
    expect(dbInitRes.status).toBe(503);
    expect(dbInitRes.headers.get("cache-control")).toBe("no-store");
    expect(await dbInitRes.json()).toEqual({
      ok: false,
      error: "service_unavailable",
    });
  });
});
