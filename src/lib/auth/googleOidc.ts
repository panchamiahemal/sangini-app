import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { timingSafeEqualStr } from "@/lib/auth/crypto";
import type { GoogleOAuthConfig } from "@/lib/auth/env";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

const defaultGoogleJwks = createRemoteJWKSet(new URL(GOOGLE_JWKS_URL));

export interface VerifiedGoogleIdentity {
  sub: string;
  email: string;
  emailVerified: true;
}

export function buildGoogleAuthorizationUrl(params: {
  config: GoogleOAuthConfig;
  state: string;
  nonce: string;
  codeChallengeS256: string;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", params.config.clientId);
  url.searchParams.set("redirect_uri", params.config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", params.state);
  url.searchParams.set("nonce", params.nonce);
  url.searchParams.set("code_challenge", params.codeChallengeS256);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

export async function exchangeGoogleAuthCode(params: {
  config: GoogleOAuthConfig;
  code: string;
  codeVerifier: string;
}): Promise<{ idToken: string } | null> {
  const body = new URLSearchParams({
    client_id: params.config.clientId,
    client_secret: params.config.clientSecret,
    redirect_uri: params.config.redirectUri,
    grant_type: "authorization_code",
    code: params.code,
    code_verifier: params.codeVerifier,
  });

  try {
    const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { id_token?: unknown };
    if (typeof json.id_token !== "string" || !json.id_token) return null;
    return { idToken: json.id_token };
  } catch {
    return null;
  }
}

export type VerifyIdTokenResult =
  | { ok: true; identity: VerifiedGoogleIdentity }
  | {
      ok: false;
      reason:
        | "invalid_token"
        | "invalid_nonce"
        | "unverified_email"
        | "missing_sub"
        | "missing_email";
    };

/**
 * Cryptographically verify a Google ID token via official JWKS and validate:
 * signature, issuer, audience, expiry, nonce, email_verified === true, and non-empty sub.
 * Never trusts browser-supplied profile details.
 */
export async function verifyGoogleIdToken(params: {
  idToken: string;
  expectedAudience: string;
  expectedNonce: string;
  jwks?: JWTVerifyGetKey;
}): Promise<VerifyIdTokenResult> {
  let payload: Record<string, unknown>;
  try {
    const verified = await jwtVerify(
      params.idToken,
      params.jwks ?? defaultGoogleJwks,
      {
        issuer: GOOGLE_ISSUERS,
        audience: params.expectedAudience,
        clockTolerance: 30,
      }
    );
    payload = verified.payload as Record<string, unknown>;
  } catch {
    return { ok: false, reason: "invalid_token" };
  }

  const nonce = typeof payload.nonce === "string" ? payload.nonce : "";
  if (!nonce || !timingSafeEqualStr(nonce, params.expectedNonce)) {
    return { ok: false, reason: "invalid_nonce" };
  }

  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
  if (!sub || sub.length > 255) {
    return { ok: false, reason: "missing_sub" };
  }

  if (payload.email_verified !== true) {
    return { ok: false, reason: "unverified_email" };
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!email || email.length > 320 || !email.includes("@")) {
    return { ok: false, reason: "missing_email" };
  }

  return {
    ok: true,
    identity: {
      sub,
      email,
      emailVerified: true,
    },
  };
}
