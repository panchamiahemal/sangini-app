import { NextRequest, NextResponse } from "next/server";
import {
  VIP_COOKIE_NAME,
  createVipSessionToken,
  isVipConfigured,
  isVipRequestAuthorized,
  verifyPasscode,
} from "@/lib/vipAuth";

export async function GET(req: NextRequest) {
  return NextResponse.json({
    configured: isVipConfigured(),
    vip: isVipRequestAuthorized(req),
  });
}

export async function POST(req: NextRequest) {
  if (!isVipConfigured()) {
    return NextResponse.json(
      {
        valid: false,
        message: "VIP access is not configured on this server.",
      },
      { status: 503 }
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
    return NextResponse.json(
      { valid: false, message: "Invalid passcode." },
      { status: 401 }
    );
  }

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
