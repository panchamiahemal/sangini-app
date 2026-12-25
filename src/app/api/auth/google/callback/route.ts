import { NextResponse, type NextRequest } from "next/server";
import { resolveOrCreateGoogleAccount } from "@/lib/auth/accounts";
import {
  sha256Hex,
  timingSafeEqualStr,
  verifyBrowserBinding,
} from "@/lib/auth/crypto";
import { getIdentityDb } from "@/lib/auth/db";
import { getGoogleOAuthConfig } from "@/lib/auth/env";
import {
  exchangeGoogleAuthCode,
  verifyGoogleIdToken,
} from "@/lib/auth/googleOidc";
import { consumeOAuthHandshake } from "@/lib/auth/oauthRedis";
import {
  clearOAuthBindCookie,
  clearSessionCookie,
  createAuthSession,
  OAUTH_BIND_COOKIE_DEV,
  OAUTH_BIND_COOKIE_PROD,
  setSessionCookie,
} from "@/lib/auth/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failRedirect(appOrigin: string, code: string): NextResponse {
  const res = NextResponse.redirect(`${appOrigin}/auth?error=${code}`);
  clearOAuthBindCookie(res);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function GET(req: NextRequest) {
  const config = getGoogleOAuthConfig();
  if (!config) {
    // Fail closed without ever redirecting to a request-derived origin or Host header
    const res = NextResponse.json(
      { ok: false, error: "service_unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
    clearOAuthBindCookie(res);
    return res;
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  if (oauthError) {
    return failRedirect(config.appOrigin, "oauth_cancelled");
  }

  const rawState = req.nextUrl.searchParams.get("state") || "";
  const code = req.nextUrl.searchParams.get("code") || "";
  if (!rawState || rawState.length < 32 || !code) {
    return failRedirect(config.appOrigin, "invalid_callback");
  }

  const bindCookie =
    req.cookies.get(OAUTH_BIND_COOKIE_PROD)?.value ||
    req.cookies.get(OAUTH_BIND_COOKIE_DEV)?.value;
  const bindingToken = verifyBrowserBinding(bindCookie, config.authCookieSecret);
  if (!bindingToken) {
    return failRedirect(config.appOrigin, "invalid_state");
  }

  // Atomically consume server-side Redis handshake EXACTLY ONCE (prevents replay)
  const handshake = await consumeOAuthHandshake(rawState);
  if (!handshake) {
    return failRedirect(config.appOrigin, "invalid_state");
  }

  const actualBindingHash = sha256Hex(bindingToken);
  if (!timingSafeEqualStr(actualBindingHash, handshake.browserBindingHash)) {
    return failRedirect(config.appOrigin, "invalid_state");
  }

  // Exchange authorization code with server-side PKCE code_verifier
  const tokens = await exchangeGoogleAuthCode({
    config,
    code,
    codeVerifier: handshake.codeVerifier,
  });
  if (!tokens) {
    return failRedirect(config.appOrigin, "token_exchange_failed");
  }

  // Verify Google ID token signature (JWKS), iss, aud, exp, nonce, email_verified, and sub
  const verified = await verifyGoogleIdToken({
    idToken: tokens.idToken,
    expectedAudience: config.clientId,
    expectedNonce: handshake.nonce,
  });
  if (!verified.ok) {
    return failRedirect(config.appOrigin, "invalid_identity");
  }

  try {
    const db = getIdentityDb();
    const { account } = await resolveOrCreateGoogleAccount(db, {
      sub: verified.identity.sub,
      email: verified.identity.email,
    });

    if (account.registrationStatus === "disabled") {
      const disabledRes = failRedirect(config.appOrigin, "account_disabled");
      clearSessionCookie(disabledRes);
      return disabledRes;
    }

    const session = await createAuthSession(db, account.id);

    // ALWAYS redirect to /auth (pending_mobile screen OR Stage 3.4 release gate).
    // NEVER redirect to /home or hydrate household localStorage before Stage 3.4!
    const res = NextResponse.redirect(
      `${config.appOrigin}/auth?status=${account.registrationStatus}`
    );
    clearOAuthBindCookie(res);
    setSessionCookie(res, session.rawToken);
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch {
    return failRedirect(config.appOrigin, "service_unavailable");
  }
}
