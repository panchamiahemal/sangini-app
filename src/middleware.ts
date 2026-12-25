import { NextResponse, type NextRequest } from "next/server";
import {
  evaluateHouseholdApiGate,
  evaluateHouseholdRouteGate,
  isHouseholdApiRoute,
  SESSION_COOKIE_DEV,
  SESSION_COOKIE_PROD,
} from "@/lib/auth/accessGate";

/**
 * Edge/Next.js Middleware enforcing the household access release gate (`accessGate.ts`).
 * - When `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH` is `false` (rollback kill-switch):
 *   household API requests carrying a session cookie return 403 JSON and household page
 *   requests redirect to `/auth?gate=stage_3_4`.
 * - When `true` (Stage 3.5.3 active): requests pass through to client `SanginiProvider`
 *   auth bootstrap and server-side route session checks (`active` only; `pending_mobile`,
 *   `disabled`, invalid, expired, and revoked sessions remain blocked).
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
