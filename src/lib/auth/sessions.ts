import type { NextRequest } from "next/server";
import type { NextResponse } from "next/server";
import {
  generateSessionId,
  generateSessionToken,
  sha256Hex,
} from "@/lib/auth/crypto";
import type { IdentityDbClient } from "@/lib/auth/db";
import type { RegistrationStatus } from "@/lib/auth/accounts";

/**
 * Server-managed opaque session infrastructure for Stage 3.2.
 * - Stores ONLY SHA-256 hex hashes in TiDB `auth_sessions` (raw tokens NEVER stored or logged).
 * - 30-day sliding TTL, 90-day absolute max lifetime from `created_at`.
 * - Throttled `last_seen_at` updates (15-minute minimum interval).
 * - Rejects invalid, expired, absolute-expired, revoked sessions, and `disabled` accounts.
 */

import {
  SESSION_COOKIE_DEV,
  SESSION_COOKIE_PROD,
} from "@/lib/auth/accessGate";

export { SESSION_COOKIE_DEV, SESSION_COOKIE_PROD };
export const OAUTH_BIND_COOKIE_PROD = "__Host-sangini_oauth_bind";
export const OAUTH_BIND_COOKIE_DEV = "sangini_oauth_bind";

export const SLIDING_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const SLIDING_RENEW_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 15; // renew when < 15 days left
export const MAX_SESSION_LIFETIME_MS = 1000 * 60 * 60 * 24 * 90; // 90 days absolute cap
export const LAST_SEEN_THROTTLE_MS = 1000 * 60 * 15; // 15 minutes

export function getSessionCookieName(): string {
  return process.env.NODE_ENV === "production"
    ? SESSION_COOKIE_PROD
    : SESSION_COOKIE_DEV;
}

export function getOAuthBindCookieName(): string {
  return process.env.NODE_ENV === "production"
    ? OAUTH_BIND_COOKIE_PROD
    : OAUTH_BIND_COOKIE_DEV;
}

export function getSessionTokenFromRequest(req: NextRequest): string | null {
  const token =
    req.cookies.get(SESSION_COOKIE_PROD)?.value ||
    req.cookies.get(SESSION_COOKIE_DEV)?.value ||
    null;
  if (!token || token.length < 32) return null;
  return token;
}

export function setSessionCookie(res: NextResponse, rawToken: string): void {
  res.cookies.set(getSessionCookieName(), rawToken, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SLIDING_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  const opts = {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  };
  res.cookies.set(SESSION_COOKIE_PROD, "", opts);
  res.cookies.set(SESSION_COOKIE_DEV, "", opts);
}

export function setOAuthBindCookie(res: NextResponse, signedValue: string): void {
  res.cookies.set(getOAuthBindCookieName(), signedValue, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600, // 10 minutes max
  });
}

export function clearOAuthBindCookie(res: NextResponse): void {
  const opts = {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  };
  res.cookies.set(OAUTH_BIND_COOKIE_PROD, "", opts);
  res.cookies.set(OAUTH_BIND_COOKIE_DEV, "", opts);
}

/** Verify same-origin CSRF protection on state-changing auth routes. */
export function verifySameOriginCsrf(
  headers: Headers,
  expectedOrigin: string
): boolean {
  const originHeader = headers.get("origin")?.trim();
  if (originHeader) {
    try {
      return new URL(originHeader).origin === expectedOrigin;
    } catch {
      return false;
    }
  }
  const refererHeader = headers.get("referer")?.trim();
  if (refererHeader) {
    try {
      return new URL(refererHeader).origin === expectedOrigin;
    } catch {
      return false;
    }
  }
  return false;
}

function toUtcMs(value: string | Date): number {
  if (value instanceof Date) return value.getTime();
  // TiDB DATETIME(3) strings come back as "YYYY-MM-DD HH:mm:ss.SSS" (UTC)
  const iso = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  return Date.parse(iso);
}

function toMysqlUtcDatetime(ms: number): string {
  return new Date(ms).toISOString().replace("T", " ").replace("Z", "");
}

export interface ValidatedSession {
  sessionId: string;
  accountId: string;
  googleEmail: string;
  registrationStatus: "pending_mobile" | "active";
  createdAtMs: number;
  expiresAtMs: number;
  lastSeenAtMs: number;
}

export type SessionValidationResult =
  | { ok: true; session: ValidatedSession; touchedDb: boolean }
  | {
      ok: false;
      reason:
        | "missing_token"
        | "not_found"
        | "revoked"
        | "expired"
        | "max_lifetime_exceeded"
        | "account_disabled";
    };

interface RawSessionJoinRow {
  session_id: string;
  account_id: string;
  created_at: string | Date;
  expires_at: string | Date;
  last_seen_at: string | Date;
  revoked_at: string | Date | null;
  google_email: string;
  registration_status: string;
}

export async function createAuthSession(
  db: IdentityDbClient,
  accountId: string,
  nowMs: number = Date.now()
): Promise<{ rawToken: string; sessionId: string; expiresAtMs: number }> {
  const sessionId = generateSessionId();
  const rawToken = generateSessionToken();
  const tokenHash = sha256Hex(rawToken);
  const expiresAtMs = nowMs + SLIDING_TTL_SECONDS * 1000;

  await db.execute(
    `INSERT INTO auth_sessions (
       id, token_hash, account_id, created_at, expires_at, last_seen_at, revoked_at
     ) VALUES (?, ?, ?, ?, ?, ?, NULL)`,
    [
      sessionId,
      tokenHash,
      accountId,
      toMysqlUtcDatetime(nowMs),
      toMysqlUtcDatetime(expiresAtMs),
      toMysqlUtcDatetime(nowMs),
    ]
  );

  return { rawToken, sessionId, expiresAtMs };
}

export async function validateAuthSession(
  db: IdentityDbClient,
  rawToken: string | null | undefined,
  nowMs: number = Date.now()
): Promise<SessionValidationResult> {
  if (!rawToken || rawToken.length < 32) {
    return { ok: false, reason: "missing_token" };
  }
  const tokenHash = sha256Hex(rawToken);

  const rows = await db.queryRows<RawSessionJoinRow>(
    `SELECT s.id AS session_id,
            s.account_id,
            s.created_at,
            s.expires_at,
            s.last_seen_at,
            s.revoked_at,
            a.google_email,
            a.registration_status
       FROM auth_sessions s
       JOIN accounts a ON a.id = s.account_id
      WHERE s.token_hash = ?
      LIMIT 1`,
    [tokenHash]
  );

  if (rows.length === 0) {
    return { ok: false, reason: "not_found" };
  }
  const row = rows[0];
  if (row.revoked_at !== null) {
    return { ok: false, reason: "revoked" };
  }
  if (row.registration_status === "disabled") {
    return { ok: false, reason: "account_disabled" };
  }
  if (
    row.registration_status !== "pending_mobile" &&
    row.registration_status !== "active"
  ) {
    return { ok: false, reason: "account_disabled" };
  }

  const createdAtMs = toUtcMs(row.created_at);
  const expiresAtMs = toUtcMs(row.expires_at);
  const lastSeenAtMs = toUtcMs(row.last_seen_at);

  if (!Number.isFinite(expiresAtMs) || nowMs >= expiresAtMs) {
    return { ok: false, reason: "expired" };
  }
  const absoluteMaxMs = createdAtMs + MAX_SESSION_LIFETIME_MS;
  if (!Number.isFinite(createdAtMs) || nowMs >= absoluteMaxMs) {
    return { ok: false, reason: "max_lifetime_exceeded" };
  }

  // Throttle `last_seen_at` writes and perform 30-day sliding renewal (capped at 90-day max)
  const shouldTouchLastSeen = nowMs - lastSeenAtMs >= LAST_SEEN_THROTTLE_MS;
  const remainingMs = expiresAtMs - nowMs;
  const candidateExpiresMs = Math.min(
    nowMs + SLIDING_TTL_SECONDS * 1000,
    absoluteMaxMs
  );
  const shouldRenew =
    remainingMs < SLIDING_RENEW_THRESHOLD_MS && candidateExpiresMs > expiresAtMs;

  let nextExpiresAtMs = expiresAtMs;
  let nextLastSeenAtMs = lastSeenAtMs;
  let touchedDb = false;

  if (shouldTouchLastSeen || shouldRenew) {
    nextLastSeenAtMs = shouldTouchLastSeen ? nowMs : lastSeenAtMs;
    nextExpiresAtMs = shouldRenew ? candidateExpiresMs : expiresAtMs;
    await db.execute(
      `UPDATE auth_sessions
          SET last_seen_at = ?,
              expires_at = ?
        WHERE id = ? AND revoked_at IS NULL`,
      [
        toMysqlUtcDatetime(nextLastSeenAtMs),
        toMysqlUtcDatetime(nextExpiresAtMs),
        row.session_id,
      ]
    );
    touchedDb = true;
  }

  return {
    ok: true,
    touchedDb,
    session: {
      sessionId: row.session_id,
      accountId: row.account_id,
      googleEmail: row.google_email,
      registrationStatus: row.registration_status as Exclude<
        RegistrationStatus,
        "disabled"
      >,
      createdAtMs,
      expiresAtMs: nextExpiresAtMs,
      lastSeenAtMs: nextLastSeenAtMs,
    },
  };
}

export async function revokeAuthSessionByToken(
  db: IdentityDbClient,
  rawToken: string | null | undefined
): Promise<boolean> {
  if (!rawToken || rawToken.length < 32) return false;
  const tokenHash = sha256Hex(rawToken);
  const res = await db.execute(
    `UPDATE auth_sessions
        SET revoked_at = UTC_TIMESTAMP(3)
      WHERE token_hash = ? AND revoked_at IS NULL`,
    [tokenHash]
  );
  return res.affectedRows > 0;
}

export async function revokeAllAccountSessions(
  db: IdentityDbClient,
  accountId: string
): Promise<void> {
  await db.execute(
    `UPDATE auth_sessions
        SET revoked_at = UTC_TIMESTAMP(3)
      WHERE account_id = ? AND revoked_at IS NULL`,
    [accountId]
  );
}
