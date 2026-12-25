import { NextResponse, type NextRequest } from "next/server";
import {
  derivePkceChallengeS256,
  generateBrowserBinding,
  generateOAuthNonce,
  generateOAuthState,
  generatePkceVerifier,
  sha256Hex,
  signBrowserBinding,
} from "@/lib/auth/crypto";
import { getAuthConfigStatus, getGoogleOAuthConfig } from "@/lib/auth/env";
import { buildGoogleAuthorizationUrl } from "@/lib/auth/googleOidc";
import {
  OAUTH_STATE_TTL_SECONDS,
  storeOAuthHandshake,
} from "@/lib/auth/oauthRedis";
import { setOAuthBindCookie } from "@/lib/auth/sessions";
import { atomicReserveSlot, getTrustedClientIp } from "@/lib/redisAtomic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AUTH_START_MAX_PER_WINDOW = 20;
const AUTH_START_WINDOW_SECONDS = 10 * 60; // 10 minutes

function trustedRedirect(appOrigin: string, pathAndQuery: string): NextResponse {
  const res = NextResponse.redirect(new URL(pathAndQuery, appOrigin));
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function GET(req: NextRequest) {
  const status = getAuthConfigStatus();
  const config = getGoogleOAuthConfig();

  // Fail closed without ever redirecting to a request-derived origin or Host header
  if (!config) {
    return NextResponse.json(
      { ok: false, error: "service_unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!status.databaseConfigured || !status.redisConfigured) {
    return trustedRedirect(config.appOrigin, "/auth?error=not_configured");
  }

  // Mitigate automated probing/flooding via existing Upstash Redis atomic limiter
  const ip = getTrustedClientIp(req.headers);
  const slot = await atomicReserveSlot(
    `sangini:rl:auth_start:${sha256Hex(ip).slice(0, 16)}`,
    AUTH_START_MAX_PER_WINDOW,
    AUTH_START_WINDOW_SECONDS
  );
  if (slot === null) {
    return trustedRedirect(config.appOrigin, "/auth?error=service_unavailable");
  }
  if (slot === -1) {
    return trustedRedirect(config.appOrigin, "/auth?error=rate_limited");
  }

  const state = generateOAuthState();
  const nonce = generateOAuthNonce();
  const codeVerifier = generatePkceVerifier();
  const codeChallengeS256 = derivePkceChallengeS256(codeVerifier);
  const browserBinding = generateBrowserBinding();

  const stored = await storeOAuthHandshake(
    state,
    {
      nonce,
      codeVerifier,
      browserBindingHash: sha256Hex(browserBinding),
      createdAtMs: Date.now(),
    },
    OAUTH_STATE_TTL_SECONDS
  );

  if (!stored) {
    return trustedRedirect(config.appOrigin, "/auth?error=service_unavailable");
  }

  const authUrl = buildGoogleAuthorizationUrl({
    config,
    state,
    nonce,
    codeChallengeS256,
  });

  const res = NextResponse.redirect(authUrl);
  // Cookie contains ONLY an opaque signed browser-binding token (NEVER code_verifier or nonce!)
  setOAuthBindCookie(
    res,
    signBrowserBinding(browserBinding, config.authCookieSecret)
  );
  res.headers.set("Cache-Control", "no-store");
  return res;
}
