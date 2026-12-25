import { NextResponse, type NextRequest } from "next/server";
import { getIdentityDb } from "@/lib/auth/db";
import { getAppOrigin, getDatabaseUrl } from "@/lib/auth/env";
import {
  clearSessionCookie,
  getSessionTokenFromRequest,
  revokeAuthSessionByToken,
  verifySameOriginCsrf,
} from "@/lib/auth/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const expectedOrigin = getAppOrigin() || req.nextUrl.origin;
  if (!verifySameOriginCsrf(req.headers, expectedOrigin)) {
    return NextResponse.json(
      { ok: false, error: "invalid_origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rawToken = getSessionTokenFromRequest(req);
  if (rawToken && getDatabaseUrl()) {
    try {
      const db = getIdentityDb();
      await revokeAuthSessionByToken(db, rawToken);
    } catch {
      // Clear browser cookie even if transient DB error occurs
      const res = NextResponse.json(
        { ok: false, error: "revocation_pending" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
      clearSessionCookie(res);
      return res;
    }
  }

  const res = NextResponse.json(
    { ok: true, authenticated: false },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
  clearSessionCookie(res);
  return res;
}
