import { NextRequest } from "next/server";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { getAuthConfigStatus } from "@/lib/auth/env";
import {
  atomicReserveSlot,
  atomicReserveVipAttempt,
  getRedisRestConfig,
  isRedisConfigured,
} from "@/lib/redisAtomic";
import {
  ATOMIC_CONSUME_STATE_LUA,
  OAUTH_STATE_TTL_SECONDS,
  consumeOAuthHandshake,
  storeOAuthHandshake,
} from "@/lib/auth/oauthRedis";
import {
  generateBrowserBinding,
  generateOAuthNonce,
  generateOAuthState,
  generatePkceVerifier,
  sha256Hex,
  signBrowserBinding,
} from "@/lib/auth/crypto";
import {
  OAUTH_BIND_COOKIE_DEV,
  OAUTH_BIND_COOKIE_PROD,
  SESSION_COOKIE_DEV,
  SESSION_COOKIE_PROD,
} from "@/lib/auth/sessions";
import { HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH } from "@/lib/auth/accessGate";

// Mock ONLY Google token exchange, ID token verification, and DB writes for full route flow test.
// All OAuth state, PKCE, nonce, browser-binding cookie, CSRF/origin, and Redis config checks run REAL code.
const mockDbCalls = { createdAccounts: 0, createdSessions: 0 };

vi.mock("@/lib/auth/googleOidc", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/googleOidc")>(
    "@/lib/auth/googleOidc"
  );
  return {
    ...actual,
    exchangeGoogleAuthCode: vi.fn(async () => ({
      idToken: "mock.id.token",
    })),
    verifyGoogleIdToken: vi.fn(async ({ expectedNonce }: { expectedNonce: string }) => {
      if (!expectedNonce || expectedNonce.length < 16) {
        return { ok: false as const, error: "bad_nonce" };
      }
      return {
        ok: true as const,
        identity: { sub: "google-sub-stage-346", email: "test@example.com" },
      };
    }),
  };
});

vi.mock("@/lib/auth/db", () => ({
  getIdentityDb: () => ({ mockDb: true }),
}));

vi.mock("@/lib/auth/accounts", () => ({
  resolveOrCreateGoogleAccount: vi.fn(async () => {
    mockDbCalls.createdAccounts += 1;
    return {
      created: true,
      account: {
        id: "acc_stage346_test",
        googleSub: "google-sub-stage-346",
        googleEmail: "test@example.com",
        mobileNormalized: null,
        mobileVerifiedAt: null,
        registrationStatus: "pending_mobile" as const,
      },
    };
  }),
}));

vi.mock("@/lib/auth/sessions", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/sessions")>(
    "@/lib/auth/sessions"
  );
  return {
    ...actual,
    createAuthSession: vi.fn(async () => {
      mockDbCalls.createdSessions += 1;
      return {
        rawToken: "s".repeat(48),
        sessionId: "ses_stage346_test",
        expiresAtMs: Date.now() + 30 * 24 * 60 * 60 * 1000,
      };
    }),
  };
});

import { GET as oauthStartGET } from "@/app/api/auth/google/start/route";
import { GET as oauthCallbackGET } from "@/app/api/auth/google/callback/route";
import { exchangeGoogleAuthCode } from "@/lib/auth/googleOidc";

const TRUSTED_ORIGIN = "https://sangini-app.vercel.app";
const COOKIE_SECRET = "c".repeat(40);
const VALID_REDIS_URL = "https://test-db.upstash.io";
const VALID_REDIS_TOKEN = "valid-test-redis-token-value";

function setBaselineEnv() {
  process.env.DATABASE_URL = "mysql://user:pass@tidb.example:4000/sangini_identity";
  process.env.UPSTASH_REDIS_REST_URL = VALID_REDIS_URL;
  process.env.UPSTASH_REDIS_REST_TOKEN = VALID_REDIS_TOKEN;
  process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
  process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
  process.env.APP_ORIGIN = TRUSTED_ORIGIN;
  process.env.AUTH_COOKIE_SECRET = COOKIE_SECRET;
}

function makeInMemoryRedisFetch() {
  const store = new Map<string, string>();
  const spy = vi.fn(async (input: string | URL, init?: RequestInit) => {
    const urlStr = String(input);
    expect(urlStr).toBe(VALID_REDIS_URL);
    const args = JSON.parse(String(init?.body || "[]")) as string[];
    const cmd = args[0];
    if (cmd === "SET") {
      const [, key, val, exFlag, ttl] = args;
      expect(exFlag).toBe("EX");
      expect(Number(ttl)).toBeLessThanOrEqual(OAUTH_STATE_TTL_SECONDS);
      store.set(key, val);
      return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
    }
    if (cmd === "EVAL" && args[1] === ATOMIC_CONSUME_STATE_LUA) {
      const key = args[3];
      const val = store.get(key) ?? null;
      if (val !== null) store.delete(key);
      return new Response(JSON.stringify({ result: val }), { status: 200 });
    }
    if (cmd === "EVAL") {
      return new Response(JSON.stringify({ result: 1 }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: "unexpected" }), { status: 400 });
  });
  return { store, spy };
}

describe("Stage 3.4.6 — Fix A: Strict Shared Redis Configuration Validation", () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...savedEnv };
    setBaselineEnv();
  });

  afterEach(() => {
    process.env = savedEnv;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("accepts valid HTTPS Upstash REST URL and token (stripping trailing slashes)", () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://my-db-123.upstash.io///";
    process.env.UPSTASH_REDIS_REST_TOKEN = "abc123token";

    expect(getRedisRestConfig()).toEqual({
      url: "https://my-db-123.upstash.io",
      token: "abc123token",
    });
    expect(isRedisConfigured()).toBe(true);
    expect(getAuthConfigStatus().redisConfigured).toBe(true);
  });

  it("rejects missing, empty, HTTP, malformed, unsupported-protocol, and invalid-host Redis configs consistently", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const invalidCases: Array<[string, string | undefined, string | undefined]> = [
      ["missing URL", undefined, VALID_REDIS_TOKEN],
      ["empty URL", "   ", VALID_REDIS_TOKEN],
      ["missing token", VALID_REDIS_URL, undefined],
      ["empty token", VALID_REDIS_URL, ""],
      ["whitespace token", VALID_REDIS_URL, "   "],
      ["malformed URL", "not-a-valid-url", VALID_REDIS_TOKEN],
      ["pasted redis-cli command", "redis-cli --tls -u redis://default:pw@host.upstash.io:6379", VALID_REDIS_TOKEN],
      ["HTTP URL", "http://test-db.upstash.io", VALID_REDIS_TOKEN],
      ["HTTP localhost URL", "http://127.0.0.1:8079", VALID_REDIS_TOKEN],
      ["redis:// protocol", "redis://test-db.upstash.io:6379", VALID_REDIS_TOKEN],
      ["rediss:// protocol", "rediss://test-db.upstash.io:6379", VALID_REDIS_TOKEN],
      ["ftp:// protocol", "ftp://test-db.upstash.io", VALID_REDIS_TOKEN],
      ["https:// with no hostname", "https://", VALID_REDIS_TOKEN],
      ["https:// dot hostname", "https://.", VALID_REDIS_TOKEN],
      ["https:// leading dot hostname", "https://.upstash.io", VALID_REDIS_TOKEN],
      ["https:// double dot hostname", "https://bad..upstash.io", VALID_REDIS_TOKEN],
      ["https:// embedded userinfo", "https://user:secret@test-db.upstash.io", VALID_REDIS_TOKEN],
      ["https:// query string", "https://test-db.upstash.io?token=secret", VALID_REDIS_TOKEN],
      ["https:// hash fragment", "https://test-db.upstash.io#frag", VALID_REDIS_TOKEN],
    ];

    for (const [label, url, token] of invalidCases) {
      if (url === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = url;

      if (token === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = token;

      expect(getRedisRestConfig(), label).toBeNull();
      expect(isRedisConfigured(), label).toBe(false);
      expect(getAuthConfigStatus().redisConfigured, label).toBe(false);

      expect(await atomicReserveSlot("k", 2, 60), label).toBeNull();
      expect(await atomicReserveVipAttempt("k", 5, 60), label).toBeNull();
      expect(
        await storeOAuthHandshake("s".repeat(32), {
          nonce: "n",
          codeVerifier: "v",
          browserBindingHash: "h",
          createdAtMs: Date.now(),
        }),
        label
      ).toBe(false);
      expect(await consumeOAuthHandshake("s".repeat(32)), label).toBeNull();
    }

    // Invalid configuration MUST NEVER even invoke fetch()
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("handles Redis network errors safely without exposing token or URL", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error(`boom ${VALID_REDIS_TOKEN} ${VALID_REDIS_URL}`));

    expect(await atomicReserveSlot("k", 2, 60)).toBeNull();
    expect(
      await storeOAuthHandshake("s".repeat(32), {
        nonce: "n",
        codeVerifier: "v",
        browserBindingHash: "h",
        createdAtMs: Date.now(),
      })
    ).toBe(false);
    expect(await consumeOAuthHandshake("s".repeat(32))).toBeNull();
    expect(spy).toHaveBeenCalled();
  });
});

describe("Stage 3.4.6 — Fix B: Trusted OAuth Redirect Origin & Security Regressions", () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...savedEnv };
    setBaselineEnv();
    mockDbCalls.createdAccounts = 0;
    mockDbCalls.createdSessions = 0;
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = savedEnv;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("fails closed with 503 JSON (no redirect) when APP_ORIGIN is missing or invalid in production, ignoring Host/X-Forwarded-Host", async () => {
    vi.stubEnv("NODE_ENV", "production");

    for (const badOrigin of [undefined, "", "not-a-url", "http://sangini-app.vercel.app"]) {
      if (badOrigin === undefined) delete process.env.APP_ORIGIN;
      else process.env.APP_ORIGIN = badOrigin;

      const startReq = new NextRequest("https://attacker.example/api/auth/google/start", {
        headers: {
          host: "evil-host.example",
          "x-forwarded-host": "evil-fwd.example",
        },
      });
      const startRes = await oauthStartGET(startReq);
      expect(startRes.status).toBe(503);
      expect(startRes.headers.get("location")).toBeNull();
      expect(startRes.headers.get("cache-control")).toBe("no-store");
      const startBody = await startRes.json();
      expect(startBody).toEqual({ ok: false, error: "service_unavailable" });
      expect(JSON.stringify(startBody)).not.toContain(COOKIE_SECRET);
      expect(JSON.stringify(startBody)).not.toContain(VALID_REDIS_TOKEN);

      const cbReq = new NextRequest(
        "https://attacker.example/api/auth/google/callback?code=abc&state=" + "x".repeat(36),
        {
          headers: {
            host: "evil-host.example",
            "x-forwarded-host": "evil-fwd.example",
          },
        }
      );
      const cbRes = await oauthCallbackGET(cbReq);
      expect(cbRes.status).toBe(503);
      expect(cbRes.headers.get("location")).toBeNull();
      expect(cbRes.headers.get("cache-control")).toBe("no-store");
      expect(cbRes.cookies.get(OAUTH_BIND_COOKIE_PROD)?.maxAge).toBe(0);
      expect(cbRes.cookies.get(OAUTH_BIND_COOKIE_DEV)?.maxAge).toBe(0);
      expect(await cbRes.json()).toEqual({ ok: false, error: "service_unavailable" });
    }
  });

  it("ignores spoofed Host / X-Forwarded-Host / request URL origin on start (success & Redis-invalid error)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const redis = makeInMemoryRedisFetch();
    vi.stubGlobal("fetch", redis.spy);

    // 1. Valid config -> redirects strictly to Google using configured APP_ORIGIN callback URI
    const startReq = new NextRequest("https://attacker.example/api/auth/google/start", {
      headers: {
        host: "evil-host.example",
        "x-forwarded-host": "evil-fwd.example",
      },
    });
    const startRes = await oauthStartGET(startReq);
    expect(startRes.status).toBe(307);
    expect(startRes.headers.get("cache-control")).toBe("no-store");
    const loc = new URL(startRes.headers.get("location") || "");
    expect(loc.origin).toBe("https://accounts.google.com");
    expect(loc.searchParams.get("redirect_uri")).toBe(
      `${TRUSTED_ORIGIN}/api/auth/google/callback`
    );
    expect(loc.searchParams.get("code_challenge_method")).toBe("S256");
    expect(startRes.cookies.get(OAUTH_BIND_COOKIE_PROD)?.httpOnly).toBe(true);
    expect(startRes.cookies.get(OAUTH_BIND_COOKIE_PROD)?.secure).toBe(true);
    expect(startRes.cookies.get(OAUTH_BIND_COOKIE_PROD)?.sameSite).toBe("lax");

    // 2. Invalid Redis URL -> redirects strictly to trusted APP_ORIGIN (NOT attacker.example / evil-host.example!)
    process.env.UPSTASH_REDIS_REST_URL = "http://invalid-http.upstash.io";
    const errRes = await oauthStartGET(startReq);
    expect(errRes.status).toBe(307);
    expect(errRes.headers.get("cache-control")).toBe("no-store");
    expect(errRes.headers.get("location")).toBe(
      `${TRUSTED_ORIGIN}/auth?error=not_configured`
    );
  });

  it("preserves full OAuth callback security: trusted origin, PKCE verifier, nonce, binding cookie, single-use replay rejection, and cookie clearing", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const redis = makeInMemoryRedisFetch();
    vi.stubGlobal("fetch", redis.spy);

    const state = generateOAuthState();
    const nonce = generateOAuthNonce();
    const verifier = generatePkceVerifier();
    const binding = generateBrowserBinding();
    const signedBind = signBrowserBinding(binding, COOKIE_SECRET);

    expect(
      await storeOAuthHandshake(state, {
        nonce,
        codeVerifier: verifier,
        browserBindingHash: sha256Hex(binding),
        createdAtMs: Date.now(),
      })
    ).toBe(true);

    // Manipulated Host / X-Forwarded-Host / request URL origin on valid callback
    const cbReq = new NextRequest(
      `https://attacker.example/api/auth/google/callback?code=auth-code-123&state=${encodeURIComponent(
        state
      )}`,
      {
        headers: {
          host: "evil-host.example",
          "x-forwarded-host": "evil-fwd.example",
          cookie: `${OAUTH_BIND_COOKIE_PROD}=${signedBind}`,
        },
      }
    );

    const okRes = await oauthCallbackGET(cbReq);
    expect(okRes.status).toBe(307);
    expect(okRes.headers.get("cache-control")).toBe("no-store");
    expect(okRes.headers.get("location")).toBe(
      `${TRUSTED_ORIGIN}/auth?status=pending_mobile`
    );
    expect(okRes.cookies.get(OAUTH_BIND_COOKIE_PROD)?.maxAge).toBe(0);
    expect(okRes.cookies.get(OAUTH_BIND_COOKIE_DEV)?.maxAge).toBe(0);
    expect(okRes.cookies.get(SESSION_COOKIE_PROD)?.httpOnly).toBe(true);
    expect(okRes.cookies.get(SESSION_COOKIE_PROD)?.secure).toBe(true);
    expect(okRes.cookies.get(SESSION_COOKIE_PROD)?.sameSite).toBe("lax");
    expect(exchangeGoogleAuthCode).toHaveBeenCalledWith(
      expect.objectContaining({ codeVerifier: verifier })
    );
    expect(mockDbCalls.createdAccounts).toBe(1);
    expect(mockDbCalls.createdSessions).toBe(1);

    // Replay of the exact same state MUST fail closed to trusted APP_ORIGIN & clear binding cookie
    const replayRes = await oauthCallbackGET(cbReq);
    expect(replayRes.status).toBe(307);
    expect(replayRes.headers.get("cache-control")).toBe("no-store");
    expect(replayRes.headers.get("location")).toBe(
      `${TRUSTED_ORIGIN}/auth?error=invalid_state`
    );
    expect(replayRes.cookies.get(OAUTH_BIND_COOKIE_PROD)?.maxAge).toBe(0);
    expect(replayRes.cookies.get(SESSION_COOKIE_PROD)).toBeUndefined();
    expect(mockDbCalls.createdAccounts).toBe(1);
    expect(mockDbCalls.createdSessions).toBe(1);

    // Stage 3.5.3 controlled activation is active (rollback via flipping back to false)
    expect(HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH).toBe(true);
    expect(SESSION_COOKIE_DEV).toBe("sangini_session");
  });

  it("rejects callback with mismatched browser-binding cookie and redirects to trusted origin without exposing details", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const redis = makeInMemoryRedisFetch();
    vi.stubGlobal("fetch", redis.spy);

    const state = generateOAuthState();
    const bindingA = generateBrowserBinding();
    const bindingB = generateBrowserBinding();
    const signedBindB = signBrowserBinding(bindingB, COOKIE_SECRET);

    await storeOAuthHandshake(state, {
      nonce: generateOAuthNonce(),
      codeVerifier: generatePkceVerifier(),
      browserBindingHash: sha256Hex(bindingA),
      createdAtMs: Date.now(),
    });

    const badBindReq = new NextRequest(
      `https://attacker.example/api/auth/google/callback?code=auth-code-456&state=${encodeURIComponent(
        state
      )}`,
      {
        headers: {
          host: "evil-host.example",
          cookie: `${OAUTH_BIND_COOKIE_PROD}=${signedBindB}`,
        },
      }
    );
    const badRes = await oauthCallbackGET(badBindReq);
    expect(badRes.status).toBe(307);
    expect(badRes.headers.get("location")).toBe(
      `${TRUSTED_ORIGIN}/auth?error=invalid_state`
    );
    expect(badRes.cookies.get(OAUTH_BIND_COOKIE_PROD)?.maxAge).toBe(0);
    expect(mockDbCalls.createdAccounts).toBe(0);
    expect(mockDbCalls.createdSessions).toBe(0);
  });
});
