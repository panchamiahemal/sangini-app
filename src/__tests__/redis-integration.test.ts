import { describe, it, expect, beforeAll, afterEach } from "vitest";
import {
  atomicDecrementFloorZero,
  atomicReserveSlot,
  atomicReserveVipAttempt,
  redisDelete,
  redisGetInt,
  VIP_MAX_ATTEMPTS,
  VIP_WINDOW_SECONDS,
} from "@/lib/redisAtomic";

/**
 * Mandatory Real-Redis Integration Tests.
 *
 * Isolation rules:
 *  - STRICTLY requires TEST_UPSTASH_REDIS_REST_URL and TEST_UPSTASH_REDIS_REST_TOKEN.
 *  - NEVER falls back to production UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN.
 *  - Refuses to run (fails loudly) when test Redis credentials are absent.
 *  - Uses dedicated `sangini_it_test_` prefix and deletes ONLY keys created by this test run.
 */
const TEST_REDIS_URL = (process.env.TEST_UPSTASH_REDIS_REST_URL || "").trim();
const TEST_REDIS_TOKEN = (process.env.TEST_UPSTASH_REDIS_REST_TOKEN || "").trim();
const KEY_PREFIX = `sangini_it_test_${Date.now()}_`;
const createdKeys: string[] = [];

function trackKey(name: string): string {
  const key = `${KEY_PREFIX}${name}`;
  createdKeys.push(key);
  return key;
}

async function getRedisTtl(key: string): Promise<number | null> {
  const res = await fetch(`${TEST_REDIS_URL}/ttl/${encodeURIComponent(key)}`, {
    headers: { Authorization: `Bearer ${TEST_REDIS_TOKEN}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const json = await res.json();
  const ttl = Number(json?.result);
  return Number.isFinite(ttl) ? ttl : null;
}

describe("Phase 2.1.3 — Real Redis Atomic Lua Integration (VIP & Organizer)", () => {
  beforeAll(() => {
    if (!TEST_REDIS_URL || !TEST_REDIS_TOKEN) {
      throw new Error(
        "BLOCKED: TEST_UPSTASH_REDIS_REST_URL and TEST_UPSTASH_REDIS_REST_TOKEN must be set to run real Redis integration tests. Refusing to fall back to production Redis or skip silently."
      );
    }
    if (
      process.env.UPSTASH_REDIS_REST_URL &&
      TEST_REDIS_URL === process.env.UPSTASH_REDIS_REST_URL.trim()
    ) {
      throw new Error(
        "BLOCKED: TEST_UPSTASH_REDIS_REST_URL must NOT match production UPSTASH_REDIS_REST_URL."
      );
    }
    // Bind ONLY the isolated test Redis credentials for production helper execution
    process.env.UPSTASH_REDIS_REST_URL = TEST_REDIS_URL;
    process.env.UPSTASH_REDIS_REST_TOKEN = TEST_REDIS_TOKEN;
  });

  afterEach(async () => {
    while (createdKeys.length > 0) {
      const k = createdKeys.pop()!;
      await redisDelete(k);
    }
  });

  it("VIP 1-2: five sequential invalid attempts admitted, sixth rejected without inflating counter", async () => {
    const key = trackKey("vip_seq");
    for (let i = 1; i <= VIP_MAX_ATTEMPTS; i++) {
      const res = await atomicReserveVipAttempt(
        key,
        VIP_MAX_ATTEMPTS,
        VIP_WINDOW_SECONDS
      );
      expect(res).not.toBeNull();
      expect(res!.allowed).toBe(true);
      expect(res!.count).toBe(i);
      expect(res!.locked).toBe(i === VIP_MAX_ATTEMPTS);
    }

    const sixth = await atomicReserveVipAttempt(
      key,
      VIP_MAX_ATTEMPTS,
      VIP_WINDOW_SECONDS
    );
    expect(sixth).toEqual({
      allowed: false,
      count: VIP_MAX_ATTEMPTS,
      locked: true,
    });
    expect(await redisGetInt(key)).toBe(VIP_MAX_ATTEMPTS);
  });

  it("VIP 3-4: 20 simultaneous invalid attempts allow exactly 5 and counter never exceeds 5", async () => {
    const key = trackKey("vip_conc");
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        atomicReserveVipAttempt(key, VIP_MAX_ATTEMPTS, VIP_WINDOW_SECONDS)
      )
    );
    expect(results.every((r) => r !== null)).toBe(true);
    expect(results.filter((r) => r?.allowed).length).toBe(VIP_MAX_ATTEMPTS);
    expect(results.filter((r) => r && !r.allowed).length).toBe(15);
    expect(await redisGetInt(key)).toBe(VIP_MAX_ATTEMPTS);
  });

  it("VIP 5-6: TTL set on first attempt and NOT extended on subsequent attempts", async () => {
    const key = trackKey("vip_ttl_fixed");
    await atomicReserveVipAttempt(key, VIP_MAX_ATTEMPTS, 120);
    const ttl1 = await getRedisTtl(key);
    expect(ttl1).not.toBeNull();
    expect(ttl1!).toBeGreaterThan(100);
    expect(ttl1!).toBeLessThanOrEqual(120);

    await new Promise((r) => setTimeout(r, 1500));
    await atomicReserveVipAttempt(key, VIP_MAX_ATTEMPTS, 120);
    const ttl2 = await getRedisTtl(key);
    expect(ttl2).not.toBeNull();
    expect(ttl2!).toBeLessThanOrEqual(ttl1!);
  });

  it("VIP 7: TTL expiry resets the fixed window and admits a fresh attempt", async () => {
    const key = trackKey("vip_ttl_expire");
    for (let i = 0; i < VIP_MAX_ATTEMPTS; i++) {
      const r = await atomicReserveVipAttempt(key, VIP_MAX_ATTEMPTS, 2);
      expect(r?.allowed).toBe(true);
    }
    const blocked = await atomicReserveVipAttempt(key, VIP_MAX_ATTEMPTS, 2);
    expect(blocked?.allowed).toBe(false);

    await new Promise((r) => setTimeout(r, 2500));
    const fresh = await atomicReserveVipAttempt(key, VIP_MAX_ATTEMPTS, 2);
    expect(fresh).toEqual({ allowed: true, count: 1, locked: false });
  });

  it("VIP 8: clearing counter after success resets failure window cleanly", async () => {
    const key = trackKey("vip_clear");
    await atomicReserveVipAttempt(key, VIP_MAX_ATTEMPTS, VIP_WINDOW_SECONDS);
    await atomicReserveVipAttempt(key, VIP_MAX_ATTEMPTS, VIP_WINDOW_SECONDS);
    expect(await redisGetInt(key)).toBe(2);

    await redisDelete(key);
    expect(await redisGetInt(key)).toBe(0);
  });

  it("Organizer 1-3: device limit (2) and global cap enforce atomically under 15 concurrent requests", async () => {
    const deviceKey = trackKey("org_dev");
    const devResults = await Promise.all(
      Array.from({ length: 15 }, () => atomicReserveSlot(deviceKey, 2, 120))
    );
    expect(devResults.filter((r) => r !== null && r > 0).length).toBe(2);
    expect(devResults.filter((r) => r === -1).length).toBe(13);
    expect(await redisGetInt(deviceKey)).toBe(2);

    const globalKey = trackKey("org_global");
    const globLimit = 5;
    const globResults = await Promise.all(
      Array.from({ length: 15 }, () =>
        atomicReserveSlot(globalKey, globLimit, 120)
      )
    );
    expect(globResults.filter((r) => r !== null && r > 0).length).toBe(globLimit);
    expect(globResults.filter((r) => r === -1).length).toBe(10);
    expect(await redisGetInt(globalKey)).toBe(globLimit);
  });

  it("Organizer 4: reservation rollback floors at zero without negative counters", async () => {
    const key = trackKey("org_rollback");
    expect(await atomicReserveSlot(key, 2, 120)).toBe(1);
    await atomicDecrementFloorZero(key);
    expect(await redisGetInt(key)).toBe(0);
    await atomicDecrementFloorZero(key);
    expect(await redisGetInt(key)).toBe(0);
  });
});
