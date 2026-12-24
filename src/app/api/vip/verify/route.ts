import { NextRequest, NextResponse } from "next/server";
import {
  VIP_COOKIE_NAME,
  createVipSessionToken,
  isVipConfigured,
  isVipRequestAuthorized,
  verifyPasscode,
} from "@/lib/vipAuth";
import {
  VIP_MAX_ATTEMPTS,
  VIP_WINDOW_SECONDS,
  atomicReserveVipAttempt,
  getTrustedClientIp,
  isRedisConfigured,
  redisDelete,
  type AtomicVipAttemptResult,
} from "@/lib/redisAtomic";

// Dev-only non-production fallback (NEVER executed when NODE_ENV === "production")
const devAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientKey(req: NextRequest): string {
  return `vip_fail_${getTrustedClientIp(req.headers)}`;
}

async function reserveAttempt(key: string): Promise<AtomicVipAttemptResult | null> {
  if (isRedisConfigured()) {
    return atomicReserveVipAttempt(key, VIP_MAX_ATTEMPTS, VIP_WINDOW_SECONDS);
  }
  if (process.env.NODE_ENV === "production") {
    // Fail closed in production when shared atomic Redis store is unavailable
    return null;
  }
  const now = Date.now();
  const existing = devAttempts.get(key);
  const active = existing && existing.resetAt > now ? existing : null;
  if (active && active.count >= VIP_MAX_ATTEMPTS) {
    return { allowed: false, count: active.count, locked: true };
  }
  const nextCount = active ? active.count + 1 : 1;
  const resetAt = active ? active.resetAt : now + VIP_WINDOW_SECONDS * 1000;
  devAttempts.set(key, { count: nextCount, resetAt });
  return {
    allowed: true,
    count: nextCount,
    locked: nextCount >= VIP_MAX_ATTEMPTS,
  };
}

async function clearAttemptCount(key: string): Promise<void> {
  if (isRedisConfigured()) {
    await redisDelete(key);
    return;
  }
  devAttempts.delete(key);
}

export async function GET(req: NextRequest) {
  return NextResponse.json({
    configured: isVipConfigured(),
    vip: isVipRequestAuthorized(req),
  });
}

export async function POST(req: NextRequest) {
  if (!isVipConfigured()) {
    return NextResponse.json(
      { valid: false, message: "VIP access is not configured on this server." },
      { status: 503 }
    );
  }

  let body: { passcode?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ valid: false }, { status: 400 });
  }

  if (typeof body?.passcode !== "string") {
    return NextResponse.json({ valid: false }, { status: 400 });
  }

  // Single atomic check + reject-if-maxed + increment + first-failure TTL reservation
  const key = getClientKey(req);
  const reservation = await reserveAttempt(key);
  if (reservation === null) {
    return NextResponse.json(
      {
        valid: false,
        message: "Verification service is temporarily unavailable.",
      },
      { status: 503 }
    );
  }

  // Already locked BEFORE this request? Reject immediately without verifying passcode or incrementing.
  if (!reservation.allowed) {
    return NextResponse.json(
      {
        valid: false,
        message: "Too many failed attempts. Please wait 15 minutes and try again.",
      },
      { status: 429 }
    );
  }

  const submitted = body.passcode;
  if (!verifyPasscode(submitted)) {
    const status = reservation.locked ? 429 : 401;
    return NextResponse.json(
      {
        valid: false,
        message:
          status === 429
            ? "Too many failed attempts. Please wait 15 minutes and try again."
            : "Invalid passcode.",
      },
      { status }
    );
  }

  // Successful authentication: clear reservation counter so no failure window persists
  await clearAttemptCount(key);

  const token = createVipSessionToken();
  if (!token) {
    return NextResponse.json(
      { valid: false, message: "Could not issue session." },
      { status: 500 }
    );
  }

  const res = NextResponse.json({ valid: true, vip: true });
  res.cookies.set(VIP_COOKIE_NAME, token, {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ valid: false, vip: false });
  res.cookies.set(VIP_COOKIE_NAME, "", {
    path: "/",
    maxAge: 0,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return res;
}
