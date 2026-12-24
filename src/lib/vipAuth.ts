import crypto from "crypto";
import type { NextRequest } from "next/server";

export const VIP_COOKIE_NAME = "sangini_vip_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getVipSecret(): string | null {
  const secret = process.env.FOUNDER_VIP_CODE?.trim();
  return secret && secret.length >= 6 ? secret : null;
}

export function isVipConfigured(): boolean {
  return getVipSecret() !== null;
}

function getSigningKey(): string | null {
  const explicit = process.env.VIP_SESSION_SECRET?.trim();
  if (explicit && explicit.length >= 16) return explicit;
  const code = getVipSecret();
  if (!code) return null;
  return crypto.createHash("sha256").update(`sangini-vip-sign:${code}`).digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyPasscode(submitted: string): boolean {
  const secret = getVipSecret();
  if (!secret || !submitted.trim()) return false;
  return safeEqual(submitted.trim(), secret);
}

export function createVipSessionToken(): string | null {
  const key = getSigningKey();
  if (!key) return null;
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `vip.${expiresAt}`;
  const sig = crypto
    .createHmac("sha256", key)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyVipSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const key = getSigningKey();
  if (!key) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "vip") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const payload = `${parts[0]}.${parts[1]}`;
  const expectedSig = crypto
    .createHmac("sha256", key)
    .update(payload)
    .digest("base64url");
  return safeEqual(parts[2], expectedSig);
}

export function isVipRequestAuthorized(req: NextRequest): boolean {
  const token = req.cookies.get(VIP_COOKIE_NAME)?.value;
  return verifyVipSessionToken(token);
}
