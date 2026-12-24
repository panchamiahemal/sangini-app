import { NextRequest, NextResponse } from "next/server";
import {
  VIP_COOKIE_NAME,
  createVipSessionToken,
  isVipConfigured,
  isVipRequestAuthorized,
  verifyPasscode,
} from "@/lib/vipAuth";
import {
  atomicIncrWithTtl,
  getTrustedClientIp,
  isRedisConfigured,
  redisDelete,
  redisGetInt,
} from "@/lib/redisAtomic";

const MAX_VIP_ATTEMPTS = 5;
const WINDOW_SECONDS = 15 * 60; // 15 minutes
// Dev-only fallback (NEVER used in production)
const devAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientKey(req: NextRequest): string {
  return `vip_fail_${getTrustedClientIp(req.headers)}`;
}

async function readAttemptCount(key: string): Promise<number | null> {
  if (isRedisConfigured()) {
    return redisGetInt(key);
  }
  if (process.env.NODE_ENV === "production") {
    // Fail closed in production when shared atomic store is unavailable
    return null;
  }
  const existing = devAttempts.get(key);
  if (!existing || existing.resetAt < Date.now()) return 0;
  return existing.count;
}

async function incrementAttemptCount(key: string): Promise<number | null> {
  if (isRedisConfigured()) {
    return atomicIncrWithTtl(key, WINDOW_SECONDS);
  }
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  const now = Date.now();
  const existing = devAttempts.get(key);
  if (!existing || existing.resetAt < now) {
    devAttempts.set(key, { count: 1, resetAt: now + WINDOW_SECONDS * 1000 });
    return 1;
  }
  const next = existing.count + 1;
  devAttempts.set(key, { count: next, resetAt: existing.resetAt });
  return next;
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

  const key = getClientKey(req);
  const currentFails = await readAttemptCount(key);
  if (currentFails === null) {
    return NextResponse.json(
      {
        valid: false,
        message: "Verification service is temporarily unavailable.",
      },
      { status: 503 }
    );
  }

  if (currentFails >= MAX_VIP_ATTEMPTS) {
    return NextResponse.json(
      {
        valid: false,
        message: "Too many failed attempts. Please wait 15 minutes and try again.",
      },
      { status: 429 }
    );
  }

  let body: { passcode?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ valid: false }, { status: 400 });
  }

  const submitted = typeof body.passcode === "string" ? body.passcode : "";
  if (!verifyPasscode(submitted)) {
    const count = await incrementAttemptCount(key);
    if (count === null) {
      return NextResponse.json(
        {
          valid: false,
          message: "Verification service is temporarily unavailable.",
        },
        { status: 503 }
      );
    }
    const status = count >= MAX_VIP_ATTEMPTS ? 429 : 401;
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
