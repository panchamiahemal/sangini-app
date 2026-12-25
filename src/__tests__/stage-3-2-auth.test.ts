import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { NextRequest } from "next/server";
import {
  classifyMigrationState,
  verifyIdentitySchemaSnapshot,
  type SchemaColumnRow,
  type SchemaForeignKeyRow,
  type SchemaIndexRow,
} from "@/lib/auth/schema";
import {
  derivePkceChallengeS256,
  generateAccountId,
  generateBrowserBinding,
  generateOAuthNonce,
  generateOAuthState,
  generatePkceVerifier,
  sha256Hex,
  signBrowserBinding,
  verifyBrowserBinding,
} from "@/lib/auth/crypto";
import { parseDuplicateKeyError, type IdentityDbClient, type SqlParam } from "@/lib/auth/db";
import { getDatabaseUrl, getGoogleOAuthConfig } from "@/lib/auth/env";
import {
  ATOMIC_CONSUME_STATE_LUA,
  buildOAuthStateRedisKey,
  consumeOAuthHandshake,
  OAUTH_STATE_TTL_SECONDS,
  storeOAuthHandshake,
} from "@/lib/auth/oauthRedis";
import {
  buildGoogleAuthorizationUrl,
  verifyGoogleIdToken,
} from "@/lib/auth/googleOidc";
import { resolveOrCreateGoogleAccount } from "@/lib/auth/accounts";
import {
  clearSessionCookie,
  createAuthSession,
  LAST_SEEN_THROTTLE_MS,
  MAX_SESSION_LIFETIME_MS,
  revokeAuthSessionByToken,
  SESSION_COOKIE_DEV,
  SESSION_COOKIE_PROD,
  setSessionCookie,
  SLIDING_TTL_SECONDS,
  validateAuthSession,
  verifySameOriginCsrf,
} from "@/lib/auth/sessions";
import {
  canAccessHouseholdWorkspace,
  evaluateHouseholdApiGate,
  evaluateHouseholdRouteGate,
  HOUSEHOLD_API_PATHS,
  HOUSEHOLD_ROUTE_PREFIXES,
} from "@/lib/auth/accessGate";
import { middleware } from "@/middleware";
import { NextResponse } from "next/server";

function buildValidSchemaSnapshot() {
  const columns: SchemaColumnRow[] = [
    { TABLE_NAME: "accounts", COLUMN_NAME: "id", COLUMN_TYPE: "varchar(64)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "accounts", COLUMN_NAME: "google_sub", COLUMN_TYPE: "varchar(255)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "accounts", COLUMN_NAME: "google_email", COLUMN_TYPE: "varchar(320)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "accounts", COLUMN_NAME: "mobile_normalized", COLUMN_TYPE: "varchar(16)", IS_NULLABLE: "YES" },
    { TABLE_NAME: "accounts", COLUMN_NAME: "mobile_verified_at", COLUMN_TYPE: "datetime(3)", IS_NULLABLE: "YES" },
    { TABLE_NAME: "accounts", COLUMN_NAME: "registration_status", COLUMN_TYPE: "varchar(20)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "accounts", COLUMN_NAME: "created_at", COLUMN_TYPE: "datetime(3)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "accounts", COLUMN_NAME: "updated_at", COLUMN_TYPE: "datetime(3)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "accounts", COLUMN_NAME: "last_login_at", COLUMN_TYPE: "datetime(3)", IS_NULLABLE: "YES" },
    { TABLE_NAME: "auth_sessions", COLUMN_NAME: "id", COLUMN_TYPE: "varchar(64)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "auth_sessions", COLUMN_NAME: "token_hash", COLUMN_TYPE: "char(64)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "auth_sessions", COLUMN_NAME: "account_id", COLUMN_TYPE: "varchar(64)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "auth_sessions", COLUMN_NAME: "created_at", COLUMN_TYPE: "datetime(3)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "auth_sessions", COLUMN_NAME: "expires_at", COLUMN_TYPE: "datetime(3)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "auth_sessions", COLUMN_NAME: "last_seen_at", COLUMN_TYPE: "datetime(3)", IS_NULLABLE: "NO" },
    { TABLE_NAME: "auth_sessions", COLUMN_NAME: "revoked_at", COLUMN_TYPE: "datetime(3)", IS_NULLABLE: "YES" },
  ];
  const indexes: SchemaIndexRow[] = [
    { TABLE_NAME: "accounts", INDEX_NAME: "PRIMARY", NON_UNIQUE: 0, SEQ_IN_INDEX: 1, COLUMN_NAME: "id" },
    { TABLE_NAME: "accounts", INDEX_NAME: "uk_accounts_google_sub", NON_UNIQUE: 0, SEQ_IN_INDEX: 1, COLUMN_NAME: "google_sub" },
    { TABLE_NAME: "accounts", INDEX_NAME: "uk_accounts_mobile_normalized", NON_UNIQUE: 0, SEQ_IN_INDEX: 1, COLUMN_NAME: "mobile_normalized" },
    { TABLE_NAME: "auth_sessions", INDEX_NAME: "PRIMARY", NON_UNIQUE: 0, SEQ_IN_INDEX: 1, COLUMN_NAME: "id" },
    { TABLE_NAME: "auth_sessions", INDEX_NAME: "uk_auth_sessions_token_hash", NON_UNIQUE: 0, SEQ_IN_INDEX: 1, COLUMN_NAME: "token_hash" },
    { TABLE_NAME: "auth_sessions", INDEX_NAME: "idx_auth_sessions_account_active", NON_UNIQUE: 1, SEQ_IN_INDEX: 1, COLUMN_NAME: "account_id" },
    { TABLE_NAME: "auth_sessions", INDEX_NAME: "idx_auth_sessions_account_active", NON_UNIQUE: 1, SEQ_IN_INDEX: 2, COLUMN_NAME: "revoked_at" },
    { TABLE_NAME: "auth_sessions", INDEX_NAME: "idx_auth_sessions_account_active", NON_UNIQUE: 1, SEQ_IN_INDEX: 3, COLUMN_NAME: "expires_at" },
    { TABLE_NAME: "auth_sessions", INDEX_NAME: "idx_auth_sessions_expires_at", NON_UNIQUE: 1, SEQ_IN_INDEX: 1, COLUMN_NAME: "expires_at" },
  ];
  const foreignKeys: SchemaForeignKeyRow[] = [
    {
      TABLE_NAME: "auth_sessions",
      CONSTRAINT_NAME: "fk_auth_sessions_account",
      COLUMN_NAME: "account_id",
      REFERENCED_TABLE_NAME: "accounts",
      REFERENCED_COLUMN_NAME: "id",
      DELETE_RULE: "CASCADE",
    },
  ];
  return {
    existingTables: ["accounts", "auth_sessions"],
    columns,
    indexes,
    foreignKeys,
  };
}

describe("Stage 3.2 — Database Schema, Migration & Config", () => {
  const origEnv = { ...process.env };
  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("validates DATABASE_URL and Google OAuth env safely", () => {
    delete process.env.DATABASE_URL;
    expect(getDatabaseUrl()).toBeNull();
    process.env.DATABASE_URL = "postgres://not-mysql/db";
    expect(getDatabaseUrl()).toBeNull();
    process.env.DATABASE_URL = "mysql://user:pass@host:4000/sangini_identity";
    expect(getDatabaseUrl()).toBe("mysql://user:pass@host:4000/sangini_identity");

    delete process.env.GOOGLE_CLIENT_ID;
    expect(getGoogleOAuthConfig()).toBeNull();
    process.env.GOOGLE_CLIENT_ID = "test-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-secret";
    process.env.APP_ORIGIN = "http://localhost:3000";
    process.env.AUTH_COOKIE_SECRET = "short";
    expect(getGoogleOAuthConfig()).toBeNull();
    process.env.AUTH_COOKIE_SECRET = "a".repeat(32);
    expect(getGoogleOAuthConfig()?.redirectUri).toBe(
      "http://localhost:3000/api/auth/google/callback"
    );
  });

  it("verifies exact approved TiDB schema and rejects drift, extra columns, missing unique keys, or missing FK CASCADE", () => {
    const valid = buildValidSchemaSnapshot();
    expect(verifyIdentitySchemaSnapshot(valid)).toEqual({ ok: true, errors: [] });

    const withExtraCol = {
      ...valid,
      columns: [
        ...valid.columns,
        { TABLE_NAME: "accounts", COLUMN_NAME: "expenses_json", COLUMN_TYPE: "text", IS_NULLABLE: "YES" as const },
      ],
    };
    expect(verifyIdentitySchemaSnapshot(withExtraCol).ok).toBe(false);

    const missingUnique = {
      ...valid,
      indexes: valid.indexes.filter((i) => i.INDEX_NAME !== "uk_accounts_mobile_normalized"),
    };
    expect(verifyIdentitySchemaSnapshot(missingUnique).ok).toBe(false);

    const missingCascade = {
      ...valid,
      foreignKeys: [{ ...valid.foreignKeys[0], DELETE_RULE: "NO ACTION" }],
    };
    expect(verifyIdentitySchemaSnapshot(missingCascade).ok).toBe(false);

    // Reject unexpected extra table in dedicated `sangini_identity` database
    const extraTable = {
      ...valid,
      existingTables: [...valid.existingTables, "household_expenses"],
    };
    const extraTableRes = verifyIdentitySchemaSnapshot(extraTable);
    expect(extraTableRes.ok).toBe(false);
    expect(extraTableRes.errors.join(" ")).toContain("Unexpected table");

    // Reject unexpected extra index on approved tables
    const extraIndex = {
      ...valid,
      indexes: [
        ...valid.indexes,
        { TABLE_NAME: "accounts", INDEX_NAME: "idx_unexpected_email", NON_UNIQUE: 1, SEQ_IN_INDEX: 1, COLUMN_NAME: "google_email" },
      ],
    };
    const extraIndexRes = verifyIdentitySchemaSnapshot(extraIndex);
    expect(extraIndexRes.ok).toBe(false);
    expect(extraIndexRes.errors.join(" ")).toContain("Unexpected index");

    // Reject unexpected extra foreign key
    const extraFk = {
      ...valid,
      foreignKeys: [
        ...valid.foreignKeys,
        {
          TABLE_NAME: "auth_sessions",
          CONSTRAINT_NAME: "fk_unexpected",
          COLUMN_NAME: "account_id",
          REFERENCED_TABLE_NAME: "accounts",
          REFERENCED_COLUMN_NAME: "google_sub",
          DELETE_RULE: "RESTRICT",
        },
      ],
    };
    const extraFkRes = verifyIdentitySchemaSnapshot(extraFk);
    expect(extraFkRes.ok).toBe(false);
    expect(extraFkRes.errors.join(" ")).toContain("Unexpected foreign key");
  });

  it("verifies chk_accounts_mobile_e164_in regex (zero backslashes, CHAR_LENGTH = 13, RE2 & MySQL compatible)", () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), "db/migrations/001_stage_3_2_identity_registry.sql"),
      "utf8"
    );
    expect(sql).toContain("CHAR_LENGTH(mobile_normalized) = 13");
    const match = sql.match(/REGEXP_LIKE\(mobile_normalized,\s*'([^']+)'\)/);
    expect(match).not.toBeNull();
    const pattern = match![1];
    expect(pattern).not.toContain("\\"); // immune to NO_BACKSLASH_ESCAPES mode
    const rx = new RegExp(pattern);
    const check = (val: string | null) =>
      val === null || (val.length === 13 && rx.test(val));

    // Positive cases
    for (const validVal of [
      null,
      "+919825012345",
      "+916000000000",
      "+917999999999",
      "+918123456789",
    ]) {
      expect(check(validVal), `Expected valid: ${String(validVal)}`).toBe(true);
    }

    // Negative cases
    for (const badVal of [
      "",
      "9825012345",
      "919825012345",
      "+915825012345",
      "+91982501234",
      "+9198250123456",
      "+919825012345\n",
      "+91982501234a",
      "+14155551234",
      "00919825012345",
      " +919825012345",
      "+91 9825012345",
    ]) {
      expect(check(badVal), `Expected invalid: ${JSON.stringify(badVal)}`).toBe(false);
    }
  });

  it("classifies migration states cleanly and rejects partial migrations", () => {
    expect(classifyMigrationState([])).toBe("clean");
    expect(classifyMigrationState(["accounts", "auth_sessions"])).toBe("already_migrated");
    expect(classifyMigrationState(["accounts"])).toBe("partial");
    expect(classifyMigrationState(["auth_sessions"])).toBe("partial");
  });

  it("migration SQL and accounts.ts contain NO INSERT IGNORE, NO ON DUPLICATE KEY UPDATE, and NO household tables", () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), "db/migrations/001_stage_3_2_identity_registry.sql"),
      "utf8"
    );
    const accountsSrc = fs.readFileSync(
      path.join(process.cwd(), "src/lib/auth/accounts.ts"),
      "utf8"
    );
    const accountsCodeOnly = accountsSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "");
    expect(sql).not.toMatch(/INSERT\s+IGNORE/i);
    expect(sql).not.toMatch(/ON\s+DUPLICATE\s+KEY\s+UPDATE/i);
    expect(sql).not.toMatch(/TIMESTAMPTZ/i);
    expect(sql).not.toMatch(/ON\s+CONFLICT/i);
    expect(sql.match(/CREATE\s+TABLE/gi)).toHaveLength(2);
    expect(accountsCodeOnly).not.toMatch(/INSERT\s+IGNORE/i);
    expect(accountsCodeOnly).not.toMatch(/ON\s+DUPLICATE\s+KEY\s+UPDATE/i);
  });

  it("parses TiDB error 1062 / ER_DUP_ENTRY key names cleanly", () => {
    expect(
      parseDuplicateKeyError({
        errno: 1062,
        code: "ER_DUP_ENTRY",
        sqlMessage: "Duplicate entry 'sub-1' for key 'accounts.uk_accounts_google_sub'",
      })
    ).toEqual({ isDuplicate: true, keyName: "uk_accounts_google_sub" });

    expect(
      parseDuplicateKeyError({
        errno: 1062,
        sqlMessage: "Duplicate entry '+919825012345' for key 'uk_accounts_mobile_normalized'",
      })
    ).toEqual({ isDuplicate: true, keyName: "uk_accounts_mobile_normalized" });

    expect(parseDuplicateKeyError(new Error("ECONNREFUSED"))).toEqual({
      isDuplicate: false,
      keyName: null,
    });
  });

  it("resolves existing Google account, creates pending_mobile with multiple NULL mobiles, handles 1062 race, and fails closed on unexpected errors", async () => {
    const rows = new Map<
      string,
      {
        id: string;
        google_sub: string;
        google_email: string;
        mobile_normalized: string | null;
        mobile_verified_at: string | null;
        registration_status: string;
      }
    >();

    const mockDb: IdentityDbClient = {
      async queryRows<T>(sql: string, params: readonly unknown[] = []) {
        if (sql.includes("WHERE google_sub = ?")) {
          const found = rows.get(String(params[0]));
          return (found ? [found] : []) as T[];
        }
        return [] as T[];
      },
      async execute(sql: string, params: readonly unknown[] = []) {
        if (sql.startsWith("INSERT INTO accounts")) {
          const [id, sub, email] = params.map(String);
          if (rows.has(sub)) {
            throw Object.assign(new Error("dup"), {
              errno: 1062,
              code: "ER_DUP_ENTRY",
              sqlMessage: "Duplicate entry for key 'accounts.uk_accounts_google_sub'",
            });
          }
          rows.set(sub, {
            id,
            google_sub: sub,
            google_email: email,
            mobile_normalized: null,
            mobile_verified_at: null,
            registration_status: "pending_mobile",
          });
          return { affectedRows: 1 };
        }
        if (sql.startsWith("UPDATE accounts")) {
          const [email, id] = params.map(String);
          for (const r of rows.values()) {
            if (r.id === id) r.google_email = email;
          }
          return { affectedRows: 1 };
        }
        return { affectedRows: 0 };
      },
    };

    // Two distinct accounts with NULL mobile coexist cleanly
    const a1 = await resolveOrCreateGoogleAccount(mockDb, { sub: "sub-1", email: "one@example.com" });
    const a2 = await resolveOrCreateGoogleAccount(mockDb, { sub: "sub-2", email: "two@example.com" });
    expect(a1.created).toBe(true);
    expect(a2.created).toBe(true);
    expect(a1.account.id).toMatch(/^acc_[A-Za-z0-9_-]{22}$/);
    expect(a1.account.registrationStatus).toBe("pending_mobile");
    expect(a1.account.mobileNormalized).toBeNull();
    expect(a1.account.mobileVerifiedAt).toBeNull();

    // Existing account matched by google_sub refreshes email without creating duplicate
    const again = await resolveOrCreateGoogleAccount(mockDb, { sub: "sub-1", email: "newone@example.com" });
    expect(again.created).toBe(false);
    expect(again.account.id).toBe(a1.account.id);
    expect(again.account.googleEmail).toBe("newone@example.com");

    // Concurrent insert race on uk_accounts_google_sub re-SELECTs winning row
    let firstLookup = true;
    const raceDb: IdentityDbClient = {
      async queryRows<T>(sql: string, params: readonly SqlParam[] = []) {
        if (firstLookup) {
          firstLookup = false;
          return [] as T[];
        }
        return mockDb.queryRows<T>(sql, params);
      },
      execute: mockDb.execute,
    };
    const raceRes = await resolveOrCreateGoogleAccount(raceDb, { sub: "sub-1", email: "race@example.com" });
    expect(raceRes.created).toBe(false);
    expect(raceRes.account.id).toBe(a1.account.id);

    // Unexpected DB error fails closed
    const brokenDb: IdentityDbClient = {
      async queryRows() {
        throw new Error("DB_UNAVAILABLE");
      },
      async execute() {
        throw new Error("DB_UNAVAILABLE");
      },
    };
    await expect(
      resolveOrCreateGoogleAccount(brokenDb, { sub: "sub-x", email: "x@example.com" })
    ).rejects.toThrow("DB_UNAVAILABLE");

    // Unexpected 1062 on non-google_sub key fails closed
    const badDupDb: IdentityDbClient = {
      async queryRows() {
        return [] as never[];
      },
      async execute() {
        throw Object.assign(new Error("dup"), {
          errno: 1062,
          code: "ER_DUP_ENTRY",
          sqlMessage: "Duplicate entry for key 'accounts.uk_accounts_mobile_normalized'",
        });
      },
    };
    await expect(
      resolveOrCreateGoogleAccount(badDupDb, { sub: "sub-z", email: "z@example.com" })
    ).rejects.toThrow();
  });
});

describe("Stage 3.2 — OAuth PKCE, Redis State & Google ID Token Verification", () => {
  const origEnv = { ...process.env };
  beforeEach(() => {
    process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.local";
    process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";
  });
  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...origEnv };
  });

  it("derives exact RFC 7636 PKCE S256 challenge and CSPRNG account IDs", () => {
    // Official RFC 7636 Appendix B test vector
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    expect(derivePkceChallengeS256(verifier)).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    );
    expect(generatePkceVerifier().length).toBeGreaterThanOrEqual(43);
    expect(generateAccountId()).not.toBe(generateAccountId());
  });

  it("builds valid Google Authorization URL with PKCE S256, state, and nonce", () => {
    const state = generateOAuthState();
    const nonce = generateOAuthNonce();
    const challenge = derivePkceChallengeS256(generatePkceVerifier());
    const url = new URL(
      buildGoogleAuthorizationUrl({
        config: {
          clientId: "cid.apps.googleusercontent.com",
          clientSecret: "secret",
          appOrigin: "https://sangini-app.vercel.app",
          redirectUri: "https://sangini-app.vercel.app/api/auth/google/callback",
          authCookieSecret: "s".repeat(32),
        },
        state,
        nonce,
        codeChallengeS256: challenge,
      })
    );
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("code_challenge")).toBe(challenge);
    expect(url.searchParams.get("state")).toBe(state);
    expect(url.searchParams.get("nonce")).toBe(nonce);
  });

  it("stores hashed OAuth state in Redis (<=10m TTL), consumes atomically ONCE, rejects replay/expiry", async () => {
    const store = new Map<string, string>();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const urlStr = String(input);
        if (urlStr === "https://mock-redis.local") {
          const arr = JSON.parse(String(init?.body || "[]")) as string[];
          if (arr[0] === "SET") {
            const [, key, value, exFlag, exSeconds] = arr;
            expect(exFlag).toBe("EX");
            expect(Number(exSeconds)).toBeLessThanOrEqual(OAUTH_STATE_TTL_SECONDS);
            store.set(key, value);
            return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
          }
          if (arr[0] === "EVAL" && arr[1] === ATOMIC_CONSUME_STATE_LUA) {
            const key = arr[3];
            const val = store.get(key) ?? null;
            if (val !== null) store.delete(key);
            return new Response(JSON.stringify({ result: val }), { status: 200 });
          }
        }
        return new Response("not found", { status: 404 });
      })
    );

    const state = generateOAuthState();
    const binding = generateBrowserBinding();
    const ok = await storeOAuthHandshake(state, {
      nonce: "nonce-123",
      codeVerifier: "verifier-abc",
      browserBindingHash: sha256Hex(binding),
      createdAtMs: Date.now(),
    });
    expect(ok).toBe(true);
    expect(store.has(buildOAuthStateRedisKey(state))).toBe(true);
    expect(store.has(state)).toBe(false); // raw state is NEVER used as key

    // First consume succeeds
    const first = await consumeOAuthHandshake(state);
    expect(first?.nonce).toBe("nonce-123");
    // Second consume (replay) MUST return null
    expect(await consumeOAuthHandshake(state)).toBeNull();

    // Expired record MUST be rejected
    const expiredState = generateOAuthState();
    await storeOAuthHandshake(expiredState, {
      nonce: "nonce-exp",
      codeVerifier: "verifier-exp",
      browserBindingHash: sha256Hex(binding),
      createdAtMs: Date.now() - (OAUTH_STATE_TTL_SECONDS + 5) * 1000,
    });
    expect(await consumeOAuthHandshake(expiredState)).toBeNull();
  });

  it("verifies signed browser-binding cookie and rejects tampering", () => {
    const secret = "x".repeat(40);
    const token = generateBrowserBinding();
    const signed = signBrowserBinding(token, secret);
    expect(verifyBrowserBinding(signed, secret)).toBe(token);
    expect(verifyBrowserBinding(signed, "y".repeat(40))).toBeNull();
    expect(verifyBrowserBinding(`${token}.tampered`, secret)).toBeNull();
  });

  it("validates Google ID tokens cryptographically (sig, iss, aud, exp, nonce, email_verified, sub)", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256");
    const { privateKey: wrongKey } = await generateKeyPair("RS256");
    const pubJwk = await exportJWK(publicKey);
    pubJwk.kid = "test-kid";
    pubJwk.alg = "RS256";
    const localJwks = createLocalJWKSet({ keys: [pubJwk] });

    const signToken = (
      claims: Record<string, unknown>,
      opts?: { key?: CryptoKey; iss?: string; aud?: string; exp?: string }
    ) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: "RS256", kid: "test-kid" })
        .setIssuer(opts?.iss ?? "https://accounts.google.com")
        .setAudience(opts?.aud ?? "client-123")
        .setIssuedAt()
        .setExpirationTime(opts?.exp ?? "10m")
        .sign((opts?.key ?? privateKey) as unknown as Parameters<SignJWT["sign"]>[0]);

    const goodToken = await signToken({
      sub: "google-sub-001",
      email: "user@example.com",
      email_verified: true,
      nonce: "nonce-ok",
    });
    const ok = await verifyGoogleIdToken({
      idToken: goodToken,
      expectedAudience: "client-123",
      expectedNonce: "nonce-ok",
      jwks: localJwks,
    });
    expect(ok.ok).toBe(true);

    // Invalid signature
    const badSig = await signToken(
      { sub: "g", email: "a@b.com", email_verified: true, nonce: "nonce-ok" },
      { key: wrongKey as unknown as CryptoKey }
    );
    expect((await verifyGoogleIdToken({ idToken: badSig, expectedAudience: "client-123", expectedNonce: "nonce-ok", jwks: localJwks })).ok).toBe(false);

    // Invalid issuer
    const badIss = await signToken(
      { sub: "g", email: "a@b.com", email_verified: true, nonce: "nonce-ok" },
      { iss: "https://evil.example.com" }
    );
    expect((await verifyGoogleIdToken({ idToken: badIss, expectedAudience: "client-123", expectedNonce: "nonce-ok", jwks: localJwks })).ok).toBe(false);

    // Invalid audience
    const badAud = await signToken(
      { sub: "g", email: "a@b.com", email_verified: true, nonce: "nonce-ok" },
      { aud: "other-client" }
    );
    expect((await verifyGoogleIdToken({ idToken: badAud, expectedAudience: "client-123", expectedNonce: "nonce-ok", jwks: localJwks })).ok).toBe(false);

    // Expired
    const expired = await signToken(
      { sub: "g", email: "a@b.com", email_verified: true, nonce: "nonce-ok" },
      { exp: Math.floor(Date.now() / 1000 - 300) as unknown as string }
    );
    expect((await verifyGoogleIdToken({ idToken: expired, expectedAudience: "client-123", expectedNonce: "nonce-ok", jwks: localJwks })).ok).toBe(false);

    // Invalid nonce
    expect(await verifyGoogleIdToken({ idToken: goodToken, expectedAudience: "client-123", expectedNonce: "wrong-nonce", jwks: localJwks })).toEqual({ ok: false, reason: "invalid_nonce" });

    // Unverified email
    const unverified = await signToken({
      sub: "g",
      email: "a@b.com",
      email_verified: false,
      nonce: "nonce-ok",
    });
    expect(await verifyGoogleIdToken({ idToken: unverified, expectedAudience: "client-123", expectedNonce: "nonce-ok", jwks: localJwks })).toEqual({ ok: false, reason: "unverified_email" });

    // Missing sub
    const noSub = await signToken({
      email: "a@b.com",
      email_verified: true,
      nonce: "nonce-ok",
    });
    expect(await verifyGoogleIdToken({ idToken: noSub, expectedAudience: "client-123", expectedNonce: "nonce-ok", jwks: localJwks })).toEqual({ ok: false, reason: "missing_sub" });
  });
});

describe("Stage 3.2 — Server-Managed Sessions, Cookies & CSRF", () => {
  it("handles valid, invalid, expired, max-lifetime, revoked, disabled, throttled last_seen_at, and logout revocation", async () => {
    const sessions = new Map<
      string,
      {
        session_id: string;
        token_hash: string;
        account_id: string;
        created_at: string;
        expires_at: string;
        last_seen_at: string;
        revoked_at: string | null;
      }
    >();
    const accounts = new Map<string, { google_email: string; registration_status: string }>([
      ["acc-1", { google_email: "a@example.com", registration_status: "pending_mobile" }],
      ["acc-disabled", { google_email: "d@example.com", registration_status: "disabled" }],
    ]);

    const mockDb: IdentityDbClient = {
      async queryRows<T>(sql: string, params: readonly unknown[] = []) {
        if (sql.includes("WHERE s.token_hash = ?")) {
          const hash = String(params[0]);
          const s = sessions.get(hash);
          if (!s) return [] as T[];
          const acc = accounts.get(s.account_id);
          if (!acc) return [] as T[];
          return [{ ...s, ...acc }] as T[];
        }
        return [] as T[];
      },
      async execute(sql: string, params: readonly unknown[] = []) {
        if (sql.startsWith("INSERT INTO auth_sessions")) {
          const [id, hash, accountId, created, expires, lastSeen] = params.map(String);
          sessions.set(hash, {
            session_id: id,
            token_hash: hash,
            account_id: accountId,
            created_at: created,
            expires_at: expires,
            last_seen_at: lastSeen,
            revoked_at: null,
          });
          return { affectedRows: 1 };
        }
        if (sql.includes("SET last_seen_at = ?")) {
          const [lastSeen, expires, id] = params.map(String);
          for (const s of sessions.values()) {
            if (s.session_id === id && s.revoked_at === null) {
              s.last_seen_at = lastSeen;
              s.expires_at = expires;
              return { affectedRows: 1 };
            }
          }
        }
        if (sql.includes("SET revoked_at = UTC_TIMESTAMP(3)") && sql.includes("token_hash = ?")) {
          const hash = String(params[0]);
          const s = sessions.get(hash);
          if (s && s.revoked_at === null) {
            s.revoked_at = new Date().toISOString();
            return { affectedRows: 1 };
          }
        }
        return { affectedRows: 0 };
      },
    };

    const t0 = Date.parse("2026-12-25T10:00:00.000Z");
    const created = await createAuthSession(mockDb, "acc-1", t0);

    // Raw token is NEVER stored — only SHA-256 hash
    expect(sessions.has(created.rawToken)).toBe(false);
    expect(sessions.has(sha256Hex(created.rawToken))).toBe(true);

    // Valid immediately -> throttled (no DB write!)
    const v1 = await validateAuthSession(mockDb, created.rawToken, t0 + 60_000);
    expect(v1.ok).toBe(true);
    if (v1.ok) {
      expect(v1.touchedDb).toBe(false);
      expect(v1.session.registrationStatus).toBe("pending_mobile");
    }

    // After 15 min throttle window -> updates last_seen_at
    const v2 = await validateAuthSession(
      mockDb,
      created.rawToken,
      t0 + LAST_SEEN_THROTTLE_MS + 1000
    );
    expect(v2.ok && v2.touchedDb).toBe(true);

    // Invalid token rejected
    expect(await validateAuthSession(mockDb, "x".repeat(40), t0)).toEqual({
      ok: false,
      reason: "not_found",
    });

    // Expired session rejected
    expect(
      await validateAuthSession(mockDb, created.rawToken, t0 + SLIDING_TTL_SECONDS * 1000 + 1000)
    ).toEqual({ ok: false, reason: "expired" });

    // Exceeded 90-day absolute max lifetime rejected even if expires_at extended
    const stored = sessions.get(sha256Hex(created.rawToken))!;
    stored.expires_at = new Date(t0 + MAX_SESSION_LIFETIME_MS + 10 * 86_400_000)
      .toISOString()
      .replace("T", " ")
      .replace("Z", "");
    expect(
      await validateAuthSession(mockDb, created.rawToken, t0 + MAX_SESSION_LIFETIME_MS + 1000)
    ).toEqual({ ok: false, reason: "max_lifetime_exceeded" });

    // Logout revokes session
    expect(await revokeAuthSessionByToken(mockDb, created.rawToken)).toBe(true);
    expect(await validateAuthSession(mockDb, created.rawToken, t0 + 1000)).toEqual({
      ok: false,
      reason: "revoked",
    });

    // Disabled account rejected
    const dis = await createAuthSession(mockDb, "acc-disabled", t0);
    expect(await validateAuthSession(mockDb, dis.rawToken, t0 + 1000)).toEqual({
      ok: false,
      reason: "account_disabled",
    });
  });

  it("sets HttpOnly/SameSite=Lax cookies and clears both dev/prod cookies on logout", () => {
    const res = NextResponse.json({ ok: true });
    setSessionCookie(res, "t".repeat(43));
    const setCookie = res.headers.get("set-cookie") || "";
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/Path=\//i);

    const cleared = NextResponse.json({ ok: true });
    clearSessionCookie(cleared);
    const clearHeader = cleared.headers.get("set-cookie") || "";
    expect(clearHeader).toContain(SESSION_COOKIE_PROD);
    expect(clearHeader).toContain("Max-Age=0");
  });

  it("enforces same-origin CSRF validation", () => {
    expect(
      verifySameOriginCsrf(
        new Headers({ origin: "https://sangini-app.vercel.app" }),
        "https://sangini-app.vercel.app"
      )
    ).toBe(true);
    expect(
      verifySameOriginCsrf(
        new Headers({ origin: "https://attacker.example.com" }),
        "https://sangini-app.vercel.app"
      )
    ).toBe(false);
    expect(
      verifySameOriginCsrf(new Headers(), "https://sangini-app.vercel.app")
    ).toBe(false);
  });
});

describe("Stage 3.5.3 — Controlled Household Access Gate & Role Restrictions", () => {
  it("allows ONLY active accounts while blocking null, pending_mobile, and disabled accounts", () => {
    expect(canAccessHouseholdWorkspace(null)).toBe(false);
    expect(canAccessHouseholdWorkspace("pending_mobile")).toBe(false);
    expect(canAccessHouseholdWorkspace("active")).toBe(true);
    expect(canAccessHouseholdWorkspace("disabled")).toBe(false);

    for (const prefix of HOUSEHOLD_ROUTE_PREFIXES) {
      expect(
        evaluateHouseholdRouteGate({ pathname: prefix, hasAuthSessionCookie: true })
      ).toEqual({ allow: true });

      // Unauthenticated prototype / Demo Mode remains intact
      expect(
        evaluateHouseholdRouteGate({ pathname: prefix, hasAuthSessionCookie: false })
      ).toEqual({ allow: true });
    }

    // /auth stays accessible even with session cookie
    expect(
      evaluateHouseholdRouteGate({ pathname: "/auth", hasAuthSessionCookie: true })
    ).toEqual({ allow: true });
  });

  it("GET /api/auth/me ignores client-supplied accountId and never returns sensitive metadata", async () => {
    const { GET } = await import("@/app/api/auth/me/route");
    const req = new NextRequest(
      `http://localhost:3000/api/auth/me?accountId=acc_spoofed`,
      { headers: { "x-account-id": "acc_spoofed" } }
    );
    const res = await GET(req);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.authenticated).toBe(false);
    expect(body.accountId).toBeUndefined();
    expect(body.workspaceAccessEnabled).toBe(false);
    expect(SESSION_COOKIE_DEV).toBe("sangini_session");
  });

  it("allows active session cookies on household APIs while blocking pending_mobile, disabled, invalid, expired, and DB-down", async () => {
    expect(HOUSEHOLD_API_PATHS).toEqual(["/api/organize"]);

    // Allowed APIs & unauthenticated household API
    for (const allowedPath of [
      "/api/auth/me",
      "/api/auth/logout",
      "/api/auth/google/start",
      "/api/vip/verify",
    ]) {
      expect(
        evaluateHouseholdApiGate({ pathname: allowedPath, hasAuthSessionCookie: true })
      ).toEqual({ allow: true });
    }
    expect(
      evaluateHouseholdApiGate({ pathname: "/api/organize", hasAuthSessionCookie: false })
    ).toEqual({ allow: true });

    // Middleware passes household API & page requests through when gate is enabled
    const mwApi = middleware(
      new NextRequest("http://localhost:3000/api/organize", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_PROD}=${"v".repeat(43)}` },
      })
    );
    expect(mwApi.status).toBe(200);

    const mwPage = middleware(
      new NextRequest("http://localhost:3000/home", {
        headers: { cookie: `${SESSION_COOKIE_DEV}=${"v".repeat(43)}` },
      })
    );
    expect(mwPage.status).toBe(200);

    // Middleware allows unauthenticated /api/organize (prototype / Demo Mode)
    const mwAnonApi = middleware(
      new NextRequest("http://localhost:3000/api/organize", { method: "POST" })
    );
    expect(mwAnonApi.status).toBe(200);

    // Direct POST /api/organize validates session online when cookie is present
    const dbMod = await import("@/lib/auth/db");
    const sessionsMod = await import("@/lib/auth/sessions");
    const origDbUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "mysql://mock:pass@db.example:4000/sangini_identity";
    vi.spyOn(dbMod, "getIdentityDb").mockReturnValue({
      queryRows: async () => [],
      execute: async () => ({ affectedRows: 0 }),
    });
    const { POST: organizePost } = await import("@/app/api/organize/route");

    try {
      // Short / malformed cookie -> 401
      const shortRes = await organizePost(
        new NextRequest("http://localhost:3000/api/organize", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE_DEV}=invalid-short` },
          body: JSON.stringify({}),
        })
      );
      expect(shortRes.status).toBe(401);

      // Expired / invalid session -> 401 + cookie cleared
      vi.spyOn(sessionsMod, "validateAuthSession").mockResolvedValueOnce({
        ok: false,
        reason: "expired",
      });
      const expRes = await organizePost(
        new NextRequest("http://localhost:3000/api/organize", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE_DEV}=${"e".repeat(43)}` },
          body: JSON.stringify({}),
        })
      );
      expect(expRes.status).toBe(401);
      expect(expRes.cookies.get(SESSION_COOKIE_PROD)?.maxAge).toBe(0);

      // Disabled account -> 403 + cookie cleared
      vi.spyOn(sessionsMod, "validateAuthSession").mockResolvedValueOnce({
        ok: false,
        reason: "account_disabled",
      });
      const disRes = await organizePost(
        new NextRequest("http://localhost:3000/api/organize", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE_PROD}=${"d".repeat(43)}` },
          body: JSON.stringify({}),
        })
      );
      expect(disRes.status).toBe(403);
      expect(await disRes.json()).toMatchObject({ ok: false, error: "account_disabled" });
      expect(disRes.cookies.get(SESSION_COOKIE_PROD)?.maxAge).toBe(0);

      // pending_mobile account -> 403 mobile_registration_required
      vi.spyOn(sessionsMod, "validateAuthSession").mockResolvedValueOnce({
        ok: true,
        touchedDb: false,
        session: {
          sessionId: "ses_pm",
          accountId: "acc_pm",
          googleEmail: "pm@example.com",
          registrationStatus: "pending_mobile",
          createdAtMs: Date.now(),
          expiresAtMs: Date.now() + 100000,
          lastSeenAtMs: Date.now(),
        },
      });
      const pmRes = await organizePost(
        new NextRequest("http://localhost:3000/api/organize", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE_PROD}=${"p".repeat(43)}` },
          body: JSON.stringify({}),
        })
      );
      expect(pmRes.status).toBe(403);
      expect(await pmRes.json()).toMatchObject({ ok: false, error: "mobile_registration_required" });

      // DB error -> 503 service_unavailable (fail closed)
      vi.spyOn(sessionsMod, "validateAuthSession").mockRejectedValueOnce(new Error("db down"));
      const dbRes = await organizePost(
        new NextRequest("http://localhost:3000/api/organize", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE_PROD}=${"x".repeat(43)}` },
          body: JSON.stringify({}),
        })
      );
      expect(dbRes.status).toBe(503);

      // Active account passes auth gate (reaches normal body validation -> not 401/403/503 auth error)
      vi.spyOn(sessionsMod, "validateAuthSession").mockResolvedValueOnce({
        ok: true,
        touchedDb: false,
        session: {
          sessionId: "ses_act",
          accountId: "acc_act",
          googleEmail: "act@example.com",
          registrationStatus: "active",
          createdAtMs: Date.now(),
          expiresAtMs: Date.now() + 100000,
          lastSeenAtMs: Date.now(),
        },
      });
      const activeRes = await organizePost(
        new NextRequest("http://localhost:3000/api/organize", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE_PROD}=${"a".repeat(43)}` },
          body: JSON.stringify({}),
        })
      );
      expect(activeRes.status).not.toBe(401);
      expect(activeRes.status).not.toBe(403);
      expect(activeRes.status).not.toBe(503);
    } finally {
      if (origDbUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = origDbUrl;
      vi.restoreAllMocks();
    }
  });

  it("POST /api/auth/logout preserves cookies & returns 503 on DB failure, then succeeds on retry and clears both cookies", async () => {
    const dbMod = await import("@/lib/auth/db");
    const origEnv = { ...process.env };
    process.env.APP_ORIGIN = "http://localhost:3000";
    process.env.DATABASE_URL = "mysql://user:pass@host:4000/sangini_identity";

    try {
      const { POST: logoutPost } = await import("@/app/api/auth/logout/route");
      const token = "s".repeat(43);

      // 1. Missing DATABASE_URL while session cookie exists -> 503, cookie NOT cleared
      delete process.env.DATABASE_URL;
      const noDbRes = await logoutPost(
        new NextRequest("http://localhost:3000/api/auth/logout", {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            cookie: `${SESSION_COOKIE_DEV}=${token}`,
          },
        })
      );
      expect(noDbRes.status).toBe(503);
      expect(await noDbRes.json()).toMatchObject({ ok: false, revoked: false });
      expect(noDbRes.headers.get("set-cookie")).toBeNull();

      // 2. DB failure during revocation -> 503, cookie NOT cleared so retry can revoke
      process.env.DATABASE_URL = "mysql://user:pass@host:4000/sangini_identity";
      vi.spyOn(dbMod, "getIdentityDb").mockReturnValueOnce({
        async queryRows() {
          return [];
        },
        async execute() {
          throw new Error("DB_DOWN");
        },
      });
      const failRes = await logoutPost(
        new NextRequest("http://localhost:3000/api/auth/logout", {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            cookie: `${SESSION_COOKIE_DEV}=${token}`,
          },
        })
      );
      expect(failRes.status).toBe(503);
      expect(await failRes.json()).toMatchObject({
        ok: false,
        revoked: false,
        error: "revocation_failed",
      });
      expect(failRes.headers.get("set-cookie")).toBeNull();

      // 3. Retry succeeds when DB recovers -> 200, revoked: true, BOTH cookies cleared
      vi.spyOn(dbMod, "getIdentityDb").mockReturnValueOnce({
        async queryRows() {
          return [];
        },
        async execute() {
          return { affectedRows: 1 };
        },
      });
      const retryRes = await logoutPost(
        new NextRequest("http://localhost:3000/api/auth/logout", {
          method: "POST",
          headers: {
            origin: "http://localhost:3000",
            cookie: `${SESSION_COOKIE_DEV}=${token}`,
          },
        })
      );
      expect(retryRes.status).toBe(200);
      expect(await retryRes.json()).toMatchObject({
        ok: true,
        revoked: true,
        authenticated: false,
      });
      const setCookie = retryRes.headers.get("set-cookie") || "";
      expect(setCookie).toContain(SESSION_COOKIE_PROD);
      expect(setCookie).toContain(SESSION_COOKIE_DEV);
      expect(setCookie).toContain("Max-Age=0");
    } finally {
      vi.restoreAllMocks();
      process.env = origEnv;
    }
  });
});
