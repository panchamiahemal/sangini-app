import { NextResponse, type NextRequest } from "next/server";
import {
  evaluateHouseholdApiGate,
  evaluateHouseholdRouteGate,
  isHouseholdApiRoute,
  SESSION_COOKIE_DEV,
  SESSION_COOKIE_PROD,
} from "@/lib/auth/accessGate";

/**
 * Edge/Next.js Middleware enforcing the Stage 3.2 -> Stage 3.4 hard release gate.
 * - Any household API request carrying a Sangini auth session cookie returns 403 JSON.
 * - Any household page request carrying a Sangini auth session cookie redirects to `/auth?gate=stage_3_4`.
 * - Auth endpoints (`/api/auth/*`, `/auth`) and unrelated `/api/vip/verify` remain allowed.
 * - Unauthenticated prototype / Demo Mode requests (no auth session cookie) remain intact.
 */
export function middleware(req: NextRequest) {
  const hasAuthSessionCookie = Boolean(
    req.cookies.get(SESSION_COOKIE_PROD)?.value ||
      req.cookies.get(SESSION_COOKIE_DEV)?.value
  );

  if (isHouseholdApiRoute(req.nextUrl.pathname)) {
    const apiDecision = evaluateHouseholdApiGate({
      pathname: req.nextUrl.pathname,
      hasAuthSessionCookie,
    });
    if (!apiDecision.allow) {
      return NextResponse.json(
        {
          ok: false,
          error: apiDecision.error,
          releaseGate: "stage_3_4_required",
        },
        { status: apiDecision.status, headers: { "Cache-Control": "no-store" } }
      );
    }
    return NextResponse.next();
  }

  const decision = evaluateHouseholdRouteGate({
    pathname: req.nextUrl.pathname,
    hasAuthSessionCookie,
  });

  if (!decision.allow) {
    const url = req.nextUrl.clone();
    const [targetPath, query] = decision.redirectTo.split("?");
    url.pathname = targetPath;
    url.search = query ? `?${query}` : "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/organize/:path*",
    "/home/:path*",
    "/hisab/:path*",
    "/rasoi/:path*",
    "/staff/:path*",
    "/earning/:path*",
    "/chat/:path*",
    "/chats/:path*",
    "/organizer/:path*",
    "/hunar/:path*",
    "/updates/:path*",
    "/communities/:path*",
    "/rewards/:path*",
    "/profile/:path*",
    "/guide/:path*",
    "/story/:path*",
  ],
};
