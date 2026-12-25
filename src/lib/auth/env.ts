/**
 * Server-only environment configuration helpers for Stage 3.2 authentication.
 * NEVER import this module into client components or log returned secret values.
 */

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  appOrigin: string;
  redirectUri: string;
  authCookieSecret: string;
}

export function getDatabaseUrl(): string | null {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw || !/^mysql:\/\//i.test(raw)) return null;
  return raw;
}

export function getAppOrigin(): string | null {
  const raw = process.env.APP_ORIGIN?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getAuthCookieSecret(): string | null {
  const raw = process.env.AUTH_COOKIE_SECRET?.trim();
  if (!raw || raw.length < 32) return null;
  return raw;
}

export function getGoogleOAuthConfig(): GoogleOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const appOrigin = getAppOrigin();
  const authCookieSecret = getAuthCookieSecret();

  if (!clientId || !clientSecret || !appOrigin || !authCookieSecret) {
    return null;
  }

  return {
    clientId,
    clientSecret,
    appOrigin,
    redirectUri: `${appOrigin}/api/auth/google/callback`,
    authCookieSecret,
  };
}

export function getAuthConfigStatus(): {
  databaseConfigured: boolean;
  oauthConfigured: boolean;
  redisConfigured: boolean;
} {
  return {
    databaseConfigured: getDatabaseUrl() !== null,
    oauthConfigured: getGoogleOAuthConfig() !== null,
    redisConfigured: Boolean(
      process.env.UPSTASH_REDIS_REST_URL?.trim() &&
        process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
    ),
  };
}
