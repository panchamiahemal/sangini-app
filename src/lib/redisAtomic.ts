/**
 * Atomic Upstash Redis REST helpers using Lua EVAL scripts.
 * Unlike regular REST pipelines, EVAL executes INCR + conditional EXPIRE + limit check
 * as a single indivisible Redis operation.
 */

export interface RedisRestConfig {
  url: string;
  token: string;
}

/**
 * Single shared validator for Upstash Redis REST configuration.
 * - Requires a syntactically valid HTTPS URL with a valid hostname (no userinfo, query, or hash).
 * - Rejects missing/empty values, HTTP, malformed URLs, and unsupported protocols.
 * - Requires a non-empty REST token.
 * - Strips trailing slashes without modifying the origin or legitimate path prefix.
 * - Never logs or leaks secret values in error messages.
 */
export function getRedisRestConfig(): RedisRestConfig | null {
  const rawUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!rawUrl || !token) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") return null;
  if (!parsed.hostname || parsed.hostname.trim().length === 0) return null;
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    return null;
  }
  if (
    parsed.hostname === "." ||
    parsed.hostname === ".." ||
    /^\.|\.$|\.\./.test(parsed.hostname) ||
    !/^[a-zA-Z0-9.-]+$|^\[[0-9a-fA-F:]+\]$/.test(parsed.hostname)
  ) {
    return null;
  }

  return {
    url: `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`,
    token,
  };
}

export function isRedisConfigured(): boolean {
  return getRedisRestConfig() !== null;
}

/**
 * Atomic Lua script:
 *  - Increments key
 *  - Sets TTL ONLY when the key is newly created (count == 1)
 *  - Never extends TTL on existing keys
 *  - Returns the new count
 */
const ATOMIC_INCR_WITH_EXPIRE_LUA = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
end
return current
`;

/**
 * Atomic Lua script for strict reservation:
 *  - Checks existing count against limit BEFORE incrementing
 *  - If already >= limit, returns -1 (rejected without inflating counter)
 *  - Otherwise increments, assigns TTL if new, and returns the new count
 */
export const ATOMIC_RESERVE_LUA = `
local limit = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])
local current = tonumber(redis.call("GET", KEYS[1]) or "0")
if current >= limit then
  return -1
end
local nextVal = redis.call("INCR", KEYS[1])
if nextVal == 1 then
  redis.call("EXPIRE", KEYS[1], ttl)
end
return nextVal
`;

export const VIP_MAX_ATTEMPTS = 5;
export const VIP_WINDOW_SECONDS = 15 * 60; // 15 minutes

/**
 * Rich atomic Lua script returning { allowed (0|1), nextCount, locked (0|1) }:
 *  - Reads current count
 *  - If already >= limit, returns { 0, current, 1 } WITHOUT incrementing
 *  - Otherwise increments, sets TTL ONLY when nextVal == 1, and returns { 1, nextVal, nextVal >= limit and 1 or 0 }
 */
export const ATOMIC_VIP_ATTEMPT_LUA = `
local limit = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])
local current = tonumber(redis.call("GET", KEYS[1]) or "0")
if current >= limit then
  return { 0, current, 1 }
end
local nextVal = redis.call("INCR", KEYS[1])
if nextVal == 1 then
  redis.call("EXPIRE", KEYS[1], ttl)
end
local locked = 0
if nextVal >= limit then
  locked = 1
end
return { 1, nextVal, locked }
`;

export interface AtomicVipAttemptResult {
  allowed: boolean;
  count: number;
  locked: boolean;
}

/**
 * Atomically checks the failure/attempt limit, rejects if maxed without incrementing,
 * increments eligible attempts, and sets TTL ONLY on the first attempt.
 * Returns null if Redis is unavailable or errors (caller MUST fail closed in production).
 */
export async function atomicReserveVipAttempt(
  key: string,
  maxAttempts: number,
  windowSeconds: number
): Promise<AtomicVipAttemptResult | null> {
  const config = getRedisRestConfig();
  if (!config) return null;

  try {
    const res = await fetch(config.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        "EVAL",
        ATOMIC_VIP_ATTEMPT_LUA,
        "1",
        key,
        String(maxAttempts),
        String(windowSeconds),
      ]),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    const tuple = json?.result;
    if (!Array.isArray(tuple) || tuple.length < 3) return null;
    const allowedFlag = Number(tuple[0]);
    const count = Number(tuple[1]);
    const lockedFlag = Number(tuple[2]);
    if (
      !Number.isFinite(allowedFlag) ||
      !Number.isFinite(count) ||
      !Number.isFinite(lockedFlag)
    ) {
      return null;
    }
    return {
      allowed: allowedFlag === 1,
      count,
      locked: lockedFlag === 1,
    };
  } catch {
    return null;
  }
}

async function evalRedis(
  script: string,
  keys: string[],
  args: (string | number)[]
): Promise<number | null> {
  const config = getRedisRestConfig();
  if (!config) return null;

  try {
    const res = await fetch(config.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        "EVAL",
        script,
        String(keys.length),
        ...keys,
        ...args.map(String),
      ]),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    const num = Number(json?.result);
    return Number.isFinite(num) ? num : null;
  } catch {
    return null;
  }
}

export async function atomicIncrWithTtl(
  key: string,
  ttlSeconds: number
): Promise<number | null> {
  return evalRedis(ATOMIC_INCR_WITH_EXPIRE_LUA, [key], [ttlSeconds]);
}

/**
 * Atomically checks limit and reserves a slot.
 * Returns:
 *  - positive number: new reserved count (1..limit)
 *  - -1: limit already reached (rejected cleanly without incrementing)
 *  - null: Redis unavailable/error (caller MUST fail closed in production)
 */
export async function atomicReserveSlot(
  key: string,
  limit: number,
  ttlSeconds: number
): Promise<number | null> {
  return evalRedis(ATOMIC_RESERVE_LUA, [key], [limit, ttlSeconds]);
}

export async function atomicDecrementFloorZero(key: string): Promise<void> {
  const script = `
local current = tonumber(redis.call("GET", KEYS[1]) or "0")
if current > 0 then
  return redis.call("DECR", KEYS[1])
end
return 0
`;
  await evalRedis(script, [key], []);
}

export async function redisGetInt(key: string): Promise<number | null> {
  const config = getRedisRestConfig();
  if (!config) return null;
  try {
    const res = await fetch(`${config.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${config.token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (json?.result === null || json?.result === undefined) return 0;
    const num = Number(json.result);
    return Number.isFinite(num) ? num : null;
  } catch {
    return null;
  }
}

export async function redisDelete(key: string): Promise<void> {
  const config = getRedisRestConfig();
  if (!config) return;
  await fetch(`${config.url}/del/${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}` },
    cache: "no-store",
  }).catch(() => undefined);
}

/** Prefer Vercel's trusted proxy header over arbitrary client-supplied x-forwarded-for */
export function getTrustedClientIp(headers: Headers): string {
  return (
    headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
