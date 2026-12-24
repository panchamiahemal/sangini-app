import { describe, it, expect, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/vip/verify/route";
import {
  ATOMIC_VIP_ATTEMPT_LUA,
  atomicReserveVipAttempt,
  VIP_MAX_ATTEMPTS,
  VIP_WINDOW_SECONDS,
} from "@/lib/redisAtomic";
import {
  VIP_COOKIE_NAME,
  verifyVipSessionToken,
} from "@/lib/vipAuth";

const REAL_REDIS_URL = (
  process.env.TEST_UPSTASH_REDIS_REST_URL ||
  process.env.UPSTASH_REDIS_REST_URL ||
  ""
).trim();
const REAL_REDIS_TOKEN = (
  process.env.TEST_UPSTASH_REDIS_REST_TOKEN ||
  process.env.UPSTASH_REDIS_REST_TOKEN ||
  ""
).trim();
const hasRealRedis = Boolean(REAL_REDIS_URL && REAL_REDIS_TOKEN);

function makeVipRequest(passcode: string, ip: string): NextRequest {
  return new NextRequest("http://localhost/api/vip/verify", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-real-ip": ip,
    },
    body: JSON.stringify({ passcode }),
  });
}

describe("Phase 2.1.2 — Atomic VIP rate limiting & signed session security", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("Test A (route + dev atomic state): sequential failures lock on 5th attempt and 6th is rejected", async () => {
    vi.stubEnv("NODE_ENV", "test");
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    process.env.FOUNDER_VIP_CODE = "REAL_PASS_987654";

    const ip = `10.0.1.${Math.floor(Math.random() * 200) + 1}`;
    for (let i = 1; i <= 4; i++) {
      const res = await POST(makeVipRequest("WRONG", ip));
      expect(res.status).toBe(401);
    }
    const fifth = await POST(makeVipRequest("WRONG", ip));
    expect(fifth.status).toBe(429);

    const sixth = await POST(makeVipRequest("WRONG", ip));
    expect(sixth.status).toBe(429);

    // Even a valid passcode is blocked once locked
    const seventhValid = await POST(makeVipRequest("REAL_PASS_987654", ip));
    expect(seventhValid.status).toBe(429);
  });

  it("Test D: production fails closed (503) with NO in-memory fallback when Redis is absent or errors", async () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.FOUNDER_VIP_CODE = "REAL_PASS_987654";
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    const noRedisRes = await POST(makeVipRequest("REAL_PASS_987654", "10.0.2.1"));
    expect(noRedisRes.status).toBe(503);

    // Configure Redis URL/token, then simulate connection failure
    process.env.UPSTASH_REDIS_REST_URL = "https://unreachable.invalid";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("ECONNREFUSED"));

    const downRes = await POST(makeVipRequest("REAL_PASS_987654", "10.0.2.2"));
    expect(downRes.status).toBe(503);
  });

  it("Test E: correct passcode creates valid HttpOnly signed session; tampered & legacy cookies rejected", async () => {
    vi.stubEnv("NODE_ENV", "test");
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    process.env.FOUNDER_VIP_CODE = "REAL_PASS_987654";
    process.env.VIP_SESSION_SECRET = "super_strong_test_signing_secret_123";

    const res = await POST(makeVipRequest("REAL_PASS_987654", "10.0.3.1"));
    expect(res.status).toBe(200);
    const cookie = res.cookies.get(VIP_COOKIE_NAME);
    expect(cookie?.value).toBeTruthy();
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("lax");
    expect(verifyVipSessionToken(cookie!.value)).toBe(true);
    expect(verifyVipSessionToken(`${cookie!.value}x`)).toBe(false);
    expect(verifyVipSessionToken("1")).toBe(false); // legacy sangini_vip=1
  });

  it("sends exact single atomic Lua script to Redis /eval endpoint (contract check)", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.example";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";

    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ result: [1, 1, 0] }), { status: 200 })
    );
    const res = await atomicReserveVipAttempt(
      "vip_test_key",
      VIP_MAX_ATTEMPTS,
      VIP_WINDOW_SECONDS
    );
    expect(res).toEqual({ allowed: true, count: 1, locked: false });
    expect(spy.mock.calls[0]?.[0]).toBe("https://mock-redis.example/eval");
    const body = JSON.parse(String(spy.mock.calls[0]?.[1]?.body));
    expect(body[0]).toBe(ATOMIC_VIP_ATTEMPT_LUA);
    expect(body[1]).toBe("1");
    expect(body[2]).toBe("vip_test_key");
    expect(body[3]).toBe(String(VIP_MAX_ATTEMPTS));
    expect(body[4]).toBe(String(VIP_WINDOW_SECONDS));
  });

  // Real Redis-compatible concurrency + TTL expiry integration tests.
  // Skipped honestly when no real Redis endpoint is configured in this environment.
  it.skipIf(!hasRealRedis)(
    "REAL REDIS Test B: >=20 concurrent invalid attempts never exceed 5 eligible attempts",
    async () => {
      process.env.UPSTASH_REDIS_REST_URL = REAL_REDIS_URL;
      process.env.UPSTASH_REDIS_REST_TOKEN = REAL_REDIS_TOKEN;
      const testKey = `vip_it_conc_${Date.now()}_${Math.random().toString(36).slice(2)}`;

      try {
        const results = await Promise.all(
          Array.from({ length: 20 }, () =>
            atomicReserveVipAttempt(testKey, VIP_MAX_ATTEMPTS, VIP_WINDOW_SECONDS)
          )
        );
        expect(results.every((r) => r !== null)).toBe(true);
        const allowedCount = results.filter((r) => r?.allowed).length;
        const rejectedCount = results.filter((r) => r && !r.allowed).length;
        expect(allowedCount).toBe(VIP_MAX_ATTEMPTS);
        expect(rejectedCount).toBe(15);

        const maxSeen = Math.max(...results.map((r) => r?.count ?? 0));
        expect(maxSeen).toBe(VIP_MAX_ATTEMPTS);
      } finally {
        await fetch(`${REAL_REDIS_URL}/del/${encodeURIComponent(testKey)}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${REAL_REDIS_TOKEN}` },
        }).catch(() => undefined);
      }
    }
  );

  it.skipIf(!hasRealRedis)(
    "REAL REDIS Test C: window expiry resets counter and allows a fresh attempt",
    async () => {
      process.env.UPSTASH_REDIS_REST_URL = REAL_REDIS_URL;
      process.env.UPSTASH_REDIS_REST_TOKEN = REAL_REDIS_TOKEN;
      const testKey = `vip_it_ttl_${Date.now()}_${Math.random().toString(36).slice(2)}`;

      try {
        for (let i = 0; i < VIP_MAX_ATTEMPTS; i++) {
          const r = await atomicReserveVipAttempt(testKey, VIP_MAX_ATTEMPTS, 1);
          expect(r?.allowed).toBe(true);
        }
        const blocked = await atomicReserveVipAttempt(testKey, VIP_MAX_ATTEMPTS, 1);
        expect(blocked?.allowed).toBe(false);
        expect(blocked?.locked).toBe(true);

        await new Promise((resolve) => setTimeout(resolve, 1500));

        const afterExpiry = await atomicReserveVipAttempt(testKey, VIP_MAX_ATTEMPTS, 1);
        expect(afterExpiry?.allowed).toBe(true);
        expect(afterExpiry?.count).toBe(1);
      } finally {
        await fetch(`${REAL_REDIS_URL}/del/${encodeURIComponent(testKey)}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${REAL_REDIS_TOKEN}` },
        }).catch(() => undefined);
      }
    }
  );
});
