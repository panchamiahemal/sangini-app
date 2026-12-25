import { sha256Hex } from "@/lib/auth/crypto";

/**
 * Ephemeral Upstash Redis storage for OAuth 2.0 handshake data.
 * - Stores `nonce`, PKCE `codeVerifier`, and `browserBindingHash` strictly server-side.
 * - Lookup key is SHA-256 hash of random OAuth `state`.
 * - Maximum TTL: 600 seconds (10 minutes).
 * - Atomic single-use consumption via Lua GET + DEL prevents replay races.
 * - Redis is NEVER used as the identity database.
 */

export const OAUTH_STATE_TTL_SECONDS = 600; // 10 minutes max

export interface OAuthHandshakeRecord {
  nonce: string;
  codeVerifier: string;
  browserBindingHash: string;
  createdAtMs: number;
}

/** Atomic Lua script: read value and delete key in one indivisible Redis operation. */
export const ATOMIC_CONSUME_STATE_LUA = `
local val = redis.call("GET", KEYS[1])
if val then
  redis.call("DEL", KEYS[1])
end
return val
`;

export function buildOAuthStateRedisKey(rawState: string): string {
  return `sangini:oauth:state:${sha256Hex(rawState)}`;
}

function getRedisCreds(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

export async function storeOAuthHandshake(
  rawState: string,
  record: OAuthHandshakeRecord,
  ttlSeconds: number = OAUTH_STATE_TTL_SECONDS
): Promise<boolean> {
  const creds = getRedisCreds();
  if (!creds) return false;
  const boundedTtl = Math.min(Math.max(1, Math.floor(ttlSeconds)), OAUTH_STATE_TTL_SECONDS);
  const key = buildOAuthStateRedisKey(rawState);
  const payload = JSON.stringify(record);

  try {
    const res = await fetch(`${creds.url}/set/${encodeURIComponent(key)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ex: boundedTtl, value: payload }),
      cache: "no-store",
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      if (json?.result === "OK") return true;
    }
    // Fallback for Upstash REST command array syntax (works with both real Upstash & redis-rest-proxy)
    const cmdRes = await fetch(`${creds.url}/eval`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        `redis.call("SET", KEYS[1], ARGV[1], "EX", tonumber(ARGV[2])); return 1`,
        "1",
        key,
        payload,
        String(boundedTtl),
      ]),
      cache: "no-store",
    });
    if (!cmdRes.ok) return false;
    const cmdJson = await cmdRes.json().catch(() => null);
    return Number(cmdJson?.result) === 1;
  } catch {
    return false;
  }
}

export async function consumeOAuthHandshake(
  rawState: string
): Promise<OAuthHandshakeRecord | null> {
  if (!rawState || rawState.length < 32) return null;
  const creds = getRedisCreds();
  if (!creds) return null;
  const key = buildOAuthStateRedisKey(rawState);

  try {
    const res = await fetch(`${creds.url}/eval`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([ATOMIC_CONSUME_STATE_LUA, "1", key]),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (typeof json?.result !== "string" || !json.result) return null;

    const parsed = JSON.parse(json.result) as Partial<OAuthHandshakeRecord>;
    if (
      typeof parsed.nonce !== "string" ||
      typeof parsed.codeVerifier !== "string" ||
      typeof parsed.browserBindingHash !== "string" ||
      typeof parsed.createdAtMs !== "number"
    ) {
      return null;
    }
    if (Date.now() - parsed.createdAtMs > OAUTH_STATE_TTL_SECONDS * 1000) {
      return null;
    }
    return parsed as OAuthHandshakeRecord;
  } catch {
    return null;
  }
}
