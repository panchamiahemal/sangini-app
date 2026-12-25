import { NextResponse, type NextRequest } from "next/server";
import {
  evaluateHouseholdRouteGate,
  SESSION_COOKIE_DEV,
  SESSION_COOKIE_PROD,
} from "@/lib/auth/accessGate";

/**
 * Edge/Next.js Middleware enforcing the Stage 3.2 -> Stage 3.4 hard release gate.
 * Any request carrying a Sangini auth session cookie targeting a household route
 * is redirected immediately to `/auth?gate=stage_3_4` before page HTML is served.
 */
export function middleware(req: NextRequest) {
  const hasAuthSessionCookie = Boolean(
    req.cookies.get(SESSION_COOKIE_PROD)?.value ||
      req.cookies.get(SESSION_COOKIE_DEV)?.value
  );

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
