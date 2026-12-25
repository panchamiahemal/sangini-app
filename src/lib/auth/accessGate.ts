/**
 * Stage 3.5.3 Controlled Household Access Release Gate.
 *
 * Set to `true` after Stage 3.4.2–3.4.6 account-scoped local persistence, auth bootstrap,
 * service-worker hardening, Upstash REST alignment, and Stage 3.5 audit completion.
 * - ONLY `active` authenticated accounts may access household workspace & APIs.
 * - `pending_mobile`, `disabled`, invalid, expired, and revoked sessions remain BLOCKED.
 * - Unauthenticated prototype / Demo Mode continues to operate strictly isolated.
 * - Instant rollback kill-switch: set back to `false` to block all auth household access.
 */

export const HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = true;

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

export const HOUSEHOLD_API_PATHS = ["/api/organize"] as const;

export function isHouseholdApiRoute(pathname: string): boolean {
  return HOUSEHOLD_API_PATHS.some(
    (apiPath) => pathname === apiPath || pathname.startsWith(`${apiPath}/`)
  );
}

export function isHouseholdRoute(pathname: string): boolean {
  return HOUSEHOLD_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/**
 * Pure API-boundary gate for household-related endpoints.
 * - Never blindly blocks every `/api/*` route (auth routes & unrelated `/api/vip/verify` stay allowed).
 * - Fails closed with HTTP 403 whenever a household API request carries a Sangini auth session cookie
 *   (valid-looking, invalid, or expired) while Stage 3.4 account isolation is disabled.
 * - Preserves unauthenticated prototype / Demo Mode requests (no auth session cookie).
 */
export function evaluateHouseholdApiGate(params: {
  pathname: string;
  hasAuthSessionCookie: boolean;
}): { allow: true } | { allow: false; status: 403; error: "household_access_disabled" } {
  if (!isHouseholdApiRoute(params.pathname)) {
    return { allow: true };
  }
  if (params.hasAuthSessionCookie && !HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH) {
    return { allow: false, status: 403, error: "household_access_disabled" };
  }
  return { allow: true };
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
 * - Returns `true` ONLY when `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH` is `true` AND
 *   the server-validated account `registrationStatus` is `"active"`.
 * - `pending_mobile`, `disabled`, and `null` ALWAYS return `false`.
 */
export function canAccessHouseholdWorkspace(
  registrationStatus: "pending_mobile" | "active" | "disabled" | null
): boolean {
  if (!HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH) return false;
  return registrationStatus === "active";
}
