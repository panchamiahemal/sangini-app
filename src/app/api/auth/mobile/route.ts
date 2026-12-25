import { NextResponse, type NextRequest } from "next/server";
import { canAccessHouseholdWorkspace } from "@/lib/auth/accessGate";
import { registerAccountMobile } from "@/lib/auth/accounts";
import { sha256Hex } from "@/lib/auth/crypto";
import { getIdentityDb } from "@/lib/auth/db";
import { getAppOrigin, getDatabaseUrl } from "@/lib/auth/env";
import { normalizeIndianMobile } from "@/lib/auth/mobile";
import {
  clearSessionCookie,
  getSessionTokenFromRequest,
  validateAuthSession,
  verifySameOriginCsrf,
} from "@/lib/auth/sessions";
import { readBoundedRequestText } from "@/lib/imageValidation";
import { atomicReserveSlot, isRedisConfigured } from "@/lib/redisAtomic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_MOBILE_REQUEST_BYTES = 1024; // 1 KB strict limit
const MOBILE_RL_MAX_PER_WINDOW = 10;
const MOBILE_RL_WINDOW_SECONDS = 15 * 60; // 15 minutes
const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

/**
 * POST /api/auth/mobile — Stage 3.3 mandatory mobile-number registration.
 * - Requires valid server-managed session (ignores any client-supplied accountId).
 * - Requires same-origin CSRF validation.
 * - Normalises & validates Indian mobile numbers strictly server-side.
 * - Enforces global uniqueness via TiDB `uk_accounts_mobile_normalized` (error 1062).
 * - Leaves `mobile_verified_at` strictly NULL (no OTP verification in Phase 3).
 * - Keeps Stage 3.4 household release gate strictly CLOSED.
 */
export async function POST(req: NextRequest) {
  const configuredOrigin = getAppOrigin();
  if (!configuredOrigin && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { ok: false, error: "service_unavailable" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
  const expectedOrigin = configuredOrigin || req.nextUrl.origin;
  if (!verifySameOriginCsrf(req.headers, expectedOrigin)) {
    return NextResponse.json(
      { ok: false, error: "invalid_origin" },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const rawToken = getSessionTokenFromRequest(req);
  if (!rawToken) {
    return NextResponse.json(
      { ok: false, error: "unauthenticated" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  if (!getDatabaseUrl()) {
    return NextResponse.json(
      { ok: false, error: "service_unavailable" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  let db: ReturnType<typeof getIdentityDb>;
  let sessionAccountId: string;
  try {
    db = getIdentityDb();
    const validation = await validateAuthSession(db, rawToken);
    if (!validation.ok) {
      const status = validation.reason === "account_disabled" ? 403 : 401;
      const error =
        validation.reason === "account_disabled"
          ? "account_disabled"
          : "unauthenticated";
      const res = NextResponse.json(
        { ok: false, error },
        { status, headers: NO_STORE_HEADERS }
      );
      clearSessionCookie(res);
      return res;
    }
    sessionAccountId = validation.session.accountId;
  } catch {
    return NextResponse.json(
      { ok: false, error: "service_unavailable" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  // Mitigate automated probing of mobile registration via existing Upstash Redis limiter
  if (isRedisConfigured()) {
    let slot: number | null;
    try {
      slot = await atomicReserveSlot(
        `sangini:rl:auth_mobile:${sha256Hex(sessionAccountId).slice(0, 16)}`,
        MOBILE_RL_MAX_PER_WINDOW,
        MOBILE_RL_WINDOW_SECONDS
      );
    } catch {
      return NextResponse.json(
        { ok: false, error: "service_unavailable" },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }
    if (slot === null) {
      return NextResponse.json(
        { ok: false, error: "service_unavailable" },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }
    if (slot === -1) {
      return NextResponse.json(
        { ok: false, error: "rate_limited" },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { ok: false, error: "service_unavailable" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  // Bounded streaming body read BEFORE parsing JSON
  const bounded = await readBoundedRequestText(req, MAX_MOBILE_REQUEST_BYTES);
  if (!bounded.ok) {
    return NextResponse.json(
      { ok: false, error: "invalid_request" },
      { status: bounded.status, headers: NO_STORE_HEADERS }
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(bounded.text);
  } catch {
    return NextResponse.json(
      { ok: false, error: "invalid_json" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
    return NextResponse.json(
      { ok: false, error: "invalid_json" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  // Strictly ignore any client-supplied accountId / registrationStatus / mobileVerifiedAt
  const rawMobile = (parsedBody as { mobile?: unknown }).mobile;
  const normalized = normalizeIndianMobile(rawMobile);
  if (!normalized.ok) {
    return NextResponse.json(
      { ok: false, error: "invalid_mobile" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const result = await registerAccountMobile(
      db,
      sessionAccountId,
      normalized.normalized
    );

    if (!result.ok) {
      if (result.reason === "mobile_unavailable") {
        // Preserve existing session; do NOT reveal conflicting account details
        return NextResponse.json(
          { ok: false, error: "mobile_unavailable" },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      if (result.reason === "mobile_change_not_allowed") {
        return NextResponse.json(
          { ok: false, error: "mobile_change_not_allowed" },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }
      if (result.reason === "account_disabled") {
        const res = NextResponse.json(
          { ok: false, error: "account_disabled" },
          { status: 403, headers: NO_STORE_HEADERS }
        );
        clearSessionCookie(res);
        return res;
      }
      if (result.reason === "account_not_found") {
        const res = NextResponse.json(
          { ok: false, error: "unauthenticated" },
          { status: 401, headers: NO_STORE_HEADERS }
        );
        clearSessionCookie(res);
        return res;
      }
      return NextResponse.json(
        { ok: false, error: "service_unavailable" },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const workspaceAccessEnabled = canAccessHouseholdWorkspace(
      result.registrationStatus
    );
    return NextResponse.json(
      {
        ok: true,
        registrationStatus: result.registrationStatus,
        alreadyRegistered: result.alreadyRegistered,
        // OTP verification is deferred — mobile number is NOT verified!
        mobileVerified: false,
        workspaceAccessEnabled,
        releaseGate: workspaceAccessEnabled ? "enabled" : "stage_3_4_required",
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "service_unavailable" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
