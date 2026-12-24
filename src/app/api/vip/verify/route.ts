import { NextRequest, NextResponse } from "next/server";
import {
  VIP_COOKIE_NAME,
  createVipSessionToken,
  isVipConfigured,
  isVipRequestAuthorized,
  verifyPasscode,
} from "@/lib/vipAuth";

const MAX_VIP_ATTEMPTS = 5;
const WINDOW_SECONDS = 15 * 60; // 15 minutes
const devAttempts = new Map<string, { count: number; resetAt: number }>();

function getClientKey(req: NextRequest): string {
  // Prefer Vercel's trusted proxy header before generic x-forwarded-for
  const ip =
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  return `vip_fail_${ip}`;
}

async function recordFailedAttempt(key: string): Promise<number> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    try {
      const res = await fetch(`${url}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          ["INCR", key],
          ["EXPIRE", key, WINDOW_SECONDS],
        ]),
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        const count = Number(json?.[0]?.result ?? 1);
        return Number.isFinite(count) ? count : 1;
      }
    } catch {
      // fall through
    }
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

async function getFailedAttempts(key: string): Promise<number> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    try {
      const res = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        return Number(json?.result ?? 0) || 0;
      }
    } catch {
      // fall through
    }
  }
  const existing = devAttempts.get(key);
  if (!existing || existing.resetAt < Date.now()) return 0;
  return existing.count;
}

async function clearFailedAttempts(key: string): Promise<void> {
  devAttempts.delete(key);
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    await fetch(`${url}/del/${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    }).catch(() => undefined);
  }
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
  const currentFails = await getFailedAttempts(key);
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
    const count = await recordFailedAttempt(key);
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

  await clearFailedAttempts(key);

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
