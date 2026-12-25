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
  const configuredOrigin = getAppOrigin();
  if (!configuredOrigin && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { ok: false, revoked: false, error: "service_unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  const expectedOrigin = configuredOrigin || req.nextUrl.origin;
  if (!verifySameOriginCsrf(req.headers, expectedOrigin)) {
    return NextResponse.json(
      { ok: false, error: "invalid_origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rawToken = getSessionTokenFromRequest(req);
  if (rawToken) {
    if (!getDatabaseUrl()) {
      // Do NOT clear cookies or claim revocation succeeded when DB is unconfigured
      return NextResponse.json(
        { ok: false, revoked: false, error: "database_unconfigured" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    try {
      const db = getIdentityDb();
      await revokeAuthSessionByToken(db, rawToken);
    } catch {
      // Do NOT clear browser cookie or claim logout succeeded when server revocation fails —
      // keeping the cookie allows the user to retry server-side revocation cleanly.
      return NextResponse.json(
        { ok: false, revoked: false, error: "revocation_failed" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  const res = NextResponse.json(
    { ok: true, revoked: true, authenticated: false },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
  clearSessionCookie(res);
  return res;
}
