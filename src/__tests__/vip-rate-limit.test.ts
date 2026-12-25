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

describe("Phase 2.1.3 — VIP route & Lua script contract (unit tests — see redis-integration.test.ts for real Redis)", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("Test A (route dev mode): sequential failures lock on 5th attempt and 6th is rejected", async () => {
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

    process.env.UPSTASH_REDIS_REST_URL = "https://unreachable.invalid";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("ECONNREFUSED"));

    const downRes = await POST(makeVipRequest("REAL_PASS_987654", "10.0.2.2"));
    expect(downRes.status).toBe(503);
  });

  it("Test E: correct passcode creates valid HttpOnly signed session; tampered, expired & legacy cookies rejected", async () => {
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
    expect(verifyVipSessionToken("vip.1.fake")).toBe(false);
    expect(verifyVipSessionToken("1")).toBe(false);
  });

  it("sends exact single atomic Lua script to Upstash REST root endpoint (contract check)", async () => {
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
    expect(spy.mock.calls[0]?.[0]).toBe("https://mock-redis.example");
    const body = JSON.parse(String(spy.mock.calls[0]?.[1]?.body));
    expect(body[0]).toBe("EVAL");
    expect(body[1]).toBe(ATOMIC_VIP_ATTEMPT_LUA);
    expect(body[2]).toBe("1");
    expect(body[3]).toBe("vip_test_key");
    expect(body[4]).toBe(String(VIP_MAX_ATTEMPTS));
    expect(body[5]).toBe(String(VIP_WINDOW_SECONDS));
  });
});
