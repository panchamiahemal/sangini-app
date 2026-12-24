/**
 * Atomic Upstash Redis REST helpers using Lua EVAL scripts.
 * Unlike regular REST pipelines, EVAL executes INCR + conditional EXPIRE + limit check
 * as a single indivisible Redis operation.
 */

export function isRedisConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );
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
const ATOMIC_RESERVE_LUA = `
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

async function evalRedis(
  script: string,
  keys: string[],
  args: (string | number)[]
): Promise<number | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;

  try {
    const res = await fetch(`${url}/eval`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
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
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  try {
    const res = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${token}` },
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
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return;
  await fetch(`${url}/del/${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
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
