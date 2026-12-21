import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  let body: { passcode?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ valid: false }, { status: 400 });
  }

  const submitted = typeof body.passcode === "string" ? body.passcode.trim() : "";
  const expected = (process.env.FOUNDER_VIP_CODE || "SANGINI2026").trim();

  if (!submitted || submitted !== expected) {
    return NextResponse.json({ valid: false, message: "Invalid passcode." }, { status: 401 });
  }

  const res = NextResponse.json({ valid: true });
  // 1-year cookie for automatic VIP recognition on family devices
  res.cookies.set("sangini_vip", "1", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: false,
  });
  return res;
}
