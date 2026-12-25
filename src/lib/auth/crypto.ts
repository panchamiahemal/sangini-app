import crypto from "crypto";

/**
 * Cryptographically secure helpers for Stage 3.2 identity & OAuth flows.
 * NEVER uses `Math.random()`.
 */

export function generateAccountId(): string {
  return `acc_${crypto.randomBytes(16).toString("base64url")}`;
}

export function generateSessionId(): string {
  return `ses_${crypto.randomBytes(16).toString("base64url")}`;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function generateOAuthState(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function generateOAuthNonce(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function generatePkceVerifier(): string {
  // 32 random bytes -> 43-char base64url (valid RFC 7636 length 43..128)
  return crypto.randomBytes(32).toString("base64url");
}

export function generateBrowserBinding(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/** RFC 7636 S256 challenge = BASE64URL(SHA-256(ASCII(code_verifier))). */
export function derivePkceChallengeS256(codeVerifier: string): string {
  return crypto.createHash("sha256").update(codeVerifier, "ascii").digest("base64url");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Integrity-sign the short-lived opaque browser-binding cookie value.
 * NOTE: This cookie holds ONLY a random binding token — NEVER the PKCE verifier or OIDC nonce.
 */
export function signBrowserBinding(bindingToken: string, secret: string): string {
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`sangini-oauth-bind:${bindingToken}`)
    .digest("base64url");
  return `${bindingToken}.${sig}`;
}

export function verifyBrowserBinding(
  cookieValue: string | undefined,
  secret: string
): string | null {
  if (!cookieValue) return null;
  const parts = cookieValue.split(".");
  if (parts.length !== 2) return null;
  const [bindingToken, sig] = parts;
  if (!bindingToken || bindingToken.length < 32 || !sig) return null;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(`sangini-oauth-bind:${bindingToken}`)
    .digest("base64url");
  return timingSafeEqualStr(sig, expectedSig) ? bindingToken : null;
}
