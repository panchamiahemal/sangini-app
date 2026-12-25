/**
 * Hard Stage 3.2 -> Stage 3.4 Release Gate.
 *
 * CRITICAL: Local `accountId` isolation in `src/lib/persistence.ts` is NOT wired into
 * runtime callers yet. Until Stage 3.4 is implemented, tested, and approved:
 *  - NO authenticated normal user (`pending_mobile` OR `active`) may access household routes.
 *  - Unauthenticated prototype/Demo Mode continues to operate strictly isolated as before.
 */

export const HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = false;

export const SESSION_COOKIE_PROD = "__Host-sangini_session";
export const SESSION_COOKIE_DEV = "sangini_session";

export const HOUSEHOLD_ROUTE_PREFIXES = [
  "/home",
  "/hisab",
  "/rasoi",
  "/staff",
  "/earning",
  "/chat",
  "/chats",
  "/organizer",
  "/hunar",
  "/updates",
  "/communities",
  "/rewards",
  "/profile",
  "/guide",
  "/story",
] as const;

export function isHouseholdRoute(pathname: string): boolean {
  return HOUSEHOLD_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Pure route-gate evaluation used by `src/middleware.ts` and unit tests.
 * - Any request to a household route carrying an auth session cookie is redirected
 *   to `/auth?gate=stage_3_4` (fail-closed — never renders shared unscoped localStorage!).
 */
export function evaluateHouseholdRouteGate(params: {
  pathname: string;
  hasAuthSessionCookie: boolean;
}): { allow: true } | { allow: false; redirectTo: string } {
  if (!isHouseholdRoute(params.pathname)) {
    return { allow: true };
  }
  if (params.hasAuthSessionCookie && !HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH) {
    return { allow: false, redirectTo: "/auth?gate=stage_3_4" };
  }
  return { allow: true };
}

/**
 * Server-side permission check for household access.
 * Always returns `false` in Stage 3.2 — both `pending_mobile` AND `active` accounts
 * stay blocked until Stage 3.4 account isolation is complete and approved.
 */
export function canAccessHouseholdWorkspace(
  registrationStatus: "pending_mobile" | "active" | "disabled" | null
): boolean {
  if (!HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH) return false;
  return registrationStatus === "active";
}
