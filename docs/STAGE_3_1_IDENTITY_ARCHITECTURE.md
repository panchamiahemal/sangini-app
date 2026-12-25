# Sangini — Stage 3.1.1: Identity Registry & Authentication Architecture (TiDB)

> **Status:** Approved Baseline (`559b8bd`) — **Stages 3.2–3.4.6 Completed (`8af54d6`); Stage 3.5 Audit: `READY WITH CONDITIONS`; Release Gate CLOSED (`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = false`)**
>
> **Implementation Status:** Stage 3.2 Google OAuth/TiDB infrastructure migrated (`dfd31de`, `accounts` + `auth_sessions`). Stage 3.3 mandatory mobile registration completed (`b47a73a`; **registered ≠ verified**, `mobile_verified_at` stays `NULL`, OTP deferred). Stages 3.4.2–3.4.4 account-scoped local persistence, auth bootstrap, SW `v2`, `/offline` UX fix, and UI guards merged (`69a07f0`, `5cde801`, `97ff6a3`). Stage 3.4.5 fixed Upstash REST `POST /` command-array syntax (`931dd84`, PR #4) and passed live Google OAuth, mobile registration, duplicate rejection, SHA-256 session lifecycle, logout revocation, release gate, and exact `0`/`0` TiDB cleanup on `https://sangini-app.vercel.app`. Stage 3.4.6 (`8af54d6`, CI run `51844770924` passed) enforced single shared strict HTTPS `getRedisRestConfig()` validation and eliminated `req.nextUrl.origin` fallbacks in Google OAuth routes. **Remaining before activating `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH`: live interactive OAuth re-test on `8af54d6` (`NOT RUN`), manual Chrome checks for offline reload / `sangini-pwa-v2` (`BLOCKED` in tool env), `bfcache` (`NOT RUN`), and 2-tab sync (`NOT RUN`), controlled A/B smoke-test/rollback plan (`BLOCKED` while gate is `false`), and explicit owner approval.**
>
> **Repository:** `panchamiahemal/sangini-app` (`main`, baseline Stage 3.1 commit `a634c98`)
>
> **Date:** 2026-12-25
>
> **Authorisation Gate:** Completion of Stage 3.1.1 does **not** authorise Stage 3.2 implementation. Stop and wait for explicit product-owner review and approval.

---

## 1. Current Repository Findings vs. Approved Decisions vs. Pending Items

### A. Verified Current Implementation *(inspected directly in `src/` and root)*
| Area | Current State | Verified Source |
| --- | --- | --- |
| Framework & Runtime | Next.js `^15.1.6` (builds as `15.5.31`), React `19`, App Router, TypeScript `5.7` | `package.json`, `next.config.mjs` |
| Middleware / Vercel config | Neither `src/middleware.ts` nor `vercel.json` exists | Root & `src/` check |
| API routes (2 only) | `POST /api/organize`, `GET/POST/DELETE /api/vip/verify` | `src/app/api/` |
| Existing auth/session code | Founder VIP passcode only (`FOUNDER_VIP_CODE`, HMAC-SHA256 `HttpOnly` cookie `sangini_vip_session`). **Not** normal-user auth. | `src/lib/vipAuth.ts`, `src/app/api/vip/verify/route.ts` |
| Existing Redis integration | Upstash Redis REST + Lua `EVAL` (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) strictly for **rate limiting, quota reservations, and planned ephemeral OAuth state** | `src/lib/redisAtomic.ts` |
| Existing env vars | `GEMINI_API_KEY`, `FOUNDER_VIP_CODE`, `VIP_SESSION_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `NODE_ENV` | `src/` scan |
| Offline PWA service worker | Versioned `sangini-pwa-v1` cache in `public/sw.js`; **never** caches `/api/*` or non-GET requests | `public/sw.js` |
| Local persistence & account scope | `normalizeAccountScope()` validates `/^[a-zA-Z0-9_-]{3,64}$/`; `resolveStorageKeyResult()` builds `sangini_acct_<id>_<normalKey>` and **fails closed** on invalid explicit IDs while keeping Demo Mode isolated. **Unwired** in runtime app code (only unit-tested). | `src/lib/persistence.ts` (`L253-L288`), `src/__tests__/clean-start-reset.test.ts` |
| Clean-start & startup gate | Web Locks API (`sangini-clean-start-v1`), strict UTC ISO-8601 validation, fail-closed `runSafeStartupGate()` | `src/lib/persistence.ts`, `src/lib/startupGate.ts` |
| Casual PIN lock | 4-digit local privacy lock with persistent 30s cooldown (`pinLockState`). **Not authentication or encryption.** | `src/components/PinLockOverlay.tsx`, `src/lib/pinLock.ts` |

### B. Approved Product & Infrastructure Decisions
- **Selected identity database:** **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)**
  - Instance: `sangini-identity`
  - Database: `sangini_identity` *(already created — do **not** create another database)*
  - Region: Singapore (`ap-southeast-1`)
  - Neon / PostgreSQL recommendation from Stage 3.1 (`a634c98`) is **superseded**.
- **Upstash Redis role:** Remains **strictly** for rate limiting, quota counters, and **ephemeral OAuth handshake state** (max 10-min TTL). **Never** used as the identity database.
- **Google OAuth 2.0 credentials:** **Obtained by the project owner** (not yet configured in source code or Vercel; actual credential values must remain outside Git).
- **Mandatory Indian mobile number:** Normalised to `+91XXXXXXXXXX`, globally unique at DB level; Google supplies email identity (do not ask for email separately).
- **OTP verification deferred:** Unverified mobile numbers must **never** be labelled verified (`mobile_verified_at` stays `NULL`).
- **Local-first household data:** All personal household data (expenses, vendor ledgers, Home Staff attendance, family info/preferences, meal plans, grocery lists, reminders, Hunar media, settings) stays strictly local on the user's device. **No cloud household-data sync or backup in Phase 3.**
- **Existing Hybrid Onboarding (Option 3):** Runs after account activation (`src/lib/onboarding.ts`, `src/app/page.tsx`).

### C. Remaining Decisions Awaiting Explicit Owner Approval Before Stage 3.2
1. **Session lifetime & offline policy:** Confirm recommended 30-day sliding cookie (optional 90-day absolute cap) and strict online session validation before unlocking workspace.
2. **Legacy unscoped pre-auth data policy:** Confirm explicit one-time user prompt covering **all 7 personal keys** (never auto-assign).
3. **Account deletion & retention SLA:** Confirm immediate hard delete vs. 30-day soft-delete grace period before removing `google_sub` / `mobile_normalized`.
4. **Final sign-off on Stage 3.1.1 TiDB schema & security design** before starting Stage 3.2.

---

## 2. Minimal Central Identity Registry Schema *(TiDB Cloud Starter v8.5.3 — MySQL Compatible)*

> **Do NOT execute SQL or create tables in Stage 3.1.1.** Target existing database: **`sangini_identity`**.
> Only two tables are permitted: **`accounts`** and **`auth_sessions`**. **Zero household data may ever be stored in either table.**

```sql
-- Target existing database: sangini_identity (TiDB Cloud Starter v8.5.3, MySQL compatible)
-- Always set connection session timezone to UTC: SET time_zone = '+00:00';

CREATE TABLE accounts (
  id                  VARCHAR(64)  NOT NULL,                    -- CSPRNG: 'acc_' + base64url(crypto.randomBytes(16)); NEVER Math.random()
  google_sub          VARCHAR(255) NOT NULL,                    -- Immutable Google OIDC 'sub' claim (NOT email)
  google_email        VARCHAR(320) NOT NULL,                    -- Latest Google-supplied email (display/support only)
  mobile_normalized   VARCHAR(16)  NULL,                        -- E.164 Indian format '+91XXXXXXXXXX'; NULL while pending_mobile
  mobile_verified_at  DATETIME(3)  NULL,                        -- Always NULL until future OTP phase; NEVER set without OTP
  registration_status VARCHAR(20)  NOT NULL DEFAULT 'pending_mobile',
  created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  last_login_at       DATETIME(3)  NULL,

  PRIMARY KEY (id),
  UNIQUE KEY uk_accounts_google_sub (google_sub),
  UNIQUE KEY uk_accounts_mobile_normalized (mobile_normalized),

  -- Defence-in-depth CHECK constraints (NOTE: TiDB v8.5 defaults tidb_enable_check_constraint = OFF!
  -- Server-side validation MUST enforce all three rules independently.)
  CONSTRAINT chk_accounts_status
    CHECK (registration_status IN ('pending_mobile', 'active', 'disabled')),
  CONSTRAINT chk_accounts_active_requires_mobile
    CHECK (registration_status <> 'active' OR mobile_normalized IS NOT NULL),
  CONSTRAINT chk_accounts_mobile_e164_in
    CHECK (
      mobile_normalized IS NULL
      OR (CHAR_LENGTH(mobile_normalized) = 13 AND REGEXP_LIKE(mobile_normalized, '^[+]91[6-9][0-9]{9}$'))
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE auth_sessions (
  id           VARCHAR(64) NOT NULL,                            -- Random opaque internal row ID (CSPRNG)
  token_hash   CHAR(64)    NOT NULL,                            -- SHA-256 hex digest of raw cookie token (raw token NEVER stored)
  account_id   VARCHAR(64) NOT NULL,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at   DATETIME(3) NOT NULL,                            -- Stored in UTC
  last_seen_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), -- Throttled updates (NOT every request)
  revoked_at   DATETIME(3) NULL,

  PRIMARY KEY (id),
  UNIQUE KEY uk_auth_sessions_token_hash (token_hash),
  -- Standard composite secondary index (TiDB v8.5.3 does NOT use PostgreSQL partial indexes!)
  INDEX idx_auth_sessions_account_active (account_id, revoked_at, expires_at),
  INDEX idx_auth_sessions_expires_at (expires_at),

  CONSTRAINT fk_auth_sessions_account
    FOREIGN KEY (account_id) REFERENCES accounts(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
```

### TiDB v8.5.3 Feature Verification & Compatibility Notes *(Verified via Official PingCAP Docs `docs.pingcap.com`)*
| Feature | TiDB v8.5.3 Behaviour | Architecture Rule |
| --- | --- | --- |
| **`VARCHAR` / `CHAR` PK & `utf8mb4_bin`** | Supported; `utf8mb4_bin` ensures exact case-sensitive matching for `google_sub`, CSPRNG IDs, and SHA-256 hex hashes | Use `VARCHAR(64)` PKs, `CHAR(64)` for `token_hash` |
| **`UNIQUE` constraints & duplicate errors** | Supported natively across distributed TiKV; non-null conflicts raise MySQL **`ERROR 1062` (`ER_DUP_ENTRY`)** *(not Postgres `23505`)* | Catch `ER_DUP_ENTRY` (`1062`) as final concurrency authority |
| **Multiple `NULL`s in `UNIQUE` column** | Supported (MySQL/SQL standard): multiple `pending_mobile` rows may safely hold `mobile_normalized = NULL` without conflict | Abandoned sign-ins never block other users |
| **`CHECK` constraint enforcement** | **CRITICAL:** Accepted syntactically, **but `tidb_enable_check_constraint` defaults to `OFF` in TiDB v8.5!** Global variables on TiDB Cloud Starter are restricted/read-only. | Keep `CHECK` constraints (with MySQL `REGEXP_LIKE()`) as defence-in-depth, **AND enforce every rule strictly in server-side code**. Verify `SHOW VARIABLES LIKE 'tidb_enable_check_constraint';` in Stage 3.2. |
| **Foreign keys & `ON DELETE CASCADE`** | **GA starting in TiDB v8.5.0** (`foreign_key_checks` defaults to `ON`). Both parent and child columns must be indexed; default action is `NO ACTION`; max cascade depth ~15 (ours is depth 1). | Explicitly specify `ON DELETE CASCADE`; verify `SHOW VARIABLES LIKE 'foreign_key_checks';` on the live Starter instance in Stage 3.2. |
| **Partial indexes (`WHERE ...`)** | **NOT available in TiDB v8.5.3** (introduced in later `v8.5.7+` patch releases). | Removed PostgreSQL partial index; replaced with standard composite index `(account_id, revoked_at, expires_at)`. |
| **`DATETIME(3)` vs `TIMESTAMP`** | `TIMESTAMP` converts time zones implicitly and hits the Year-2038 limit. `DATETIME(3)` stores exact millisecond precision past 2038 without implicit timezone conversion. | Use `DATETIME(3)` everywhere with explicit UTC (`UTC_TIMESTAMP(3)` / `time_zone = '+00:00'`). |
| **Insert & duplicate handling** | **No `INSERT ... ON CONFLICT`.** Do **not** use `INSERT IGNORE` or blanket `ON DUPLICATE KEY UPDATE` — they conceal distinct duplicate-key conditions that require different responses. | Use **lookup by `google_sub` → normal `INSERT INTO accounts (...)` → explicit TiDB error `1062` (`ER_DUP_ENTRY`) handling** inspecting the conflicting constraint (`uk_accounts_google_sub` → re-SELECT existing row; `uk_accounts_mobile_normalized` → safe `409` with zero account leakage; any other `1062` → fail closed). |
| **Removed PostgreSQL syntax** | Removed `TIMESTAMPTZ`, `~` regex operator, `INSERT ... ON CONFLICT`, partial `WHERE` index, `INTERVAL '15 minutes'` Postgres literal (use `DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 15 MINUTE)`). | Schema is 100% TiDB MySQL-compatible syntax. |

### Forbidden Columns & Data
Neither `accounts` nor `auth_sessions` may ever store expenses, vendor ledgers, Home Staff attendance, family info, meal plans, grocery lists, reminders, Hunar albums/media, Organizer history, chat history, PIN lock codes, or user preferences (`name`, `city`, `language`, `tone`).

### Account ID Generation & Retention
- **Account IDs:** Generate server-side using a CSPRNG (`'acc_' + crypto.randomBytes(16).toString('base64url')`, 26 chars, matching existing `normalizeAccountScope()` `/^[a-zA-Z0-9_-]{3,64}$/`). **Never** use `Math.random()`. **Never** trust a client-provided `accountId`.
- **Retention & deletion *(Pending Owner Approval)*:** Exact retention SLA (immediate hard delete vs. 30-day soft-delete grace window) awaits owner sign-off. Deleting an `accounts` row cascades to `auth_sessions` (`ON DELETE CASCADE`) and does not remotely wipe local device storage.

---

## 3. Ephemeral OAuth State, Nonce & PKCE Security *(Upstash Redis)*

HMAC signing provides **integrity, not confidentiality**. Storing a PKCE `code_verifier` in a readable HMAC-signed cookie exposes the verifier to anyone who inspects cookies or logs.

**Approved Stage 3.2 design — Server-side Upstash Redis only:**
1. On `GET /api/auth/google/start`, generate cryptographically random values via `crypto.randomBytes`:
   - `state` (32 bytes base64url)
   - `nonce` (32 bytes base64url)
   - PKCE `code_verifier` (32 bytes base64url) → derive `code_challenge = base64url(SHA-256(code_verifier))` (`S256`)
   - `browserBinding` (32 bytes base64url opaque random token)
2. Store `{ nonce, codeVerifier, browserBindingHash: sha256(browserBinding), createdAt }` **server-side in Upstash Redis** under key `oauth:state:<sha256(state)>` with a **10-minute TTL (`EX 600`)**.
3. Set a short-lived (10-min) `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookie containing **only** the opaque `browserBinding` token (signed with `AUTH_COOKIE_SECRET` for integrity if desired — **never** containing `code_verifier` or OAuth `nonce`).
4. On `GET /api/auth/google/callback`:
   - Look up and **atomically consume exactly once** the Redis entry (`oauth:state:<sha256(state)>`) using atomic Lua `GET`+`DEL` (or `GETDEL`).
   - Reject missing, expired, replayed, or mismatched `state` or `browserBindingHash`.
   - Exchange the authorization code with Google token endpoint using the server-side `code_verifier` (`S256` validated by Google) and `GOOGLE_CLIENT_SECRET`.
   - Verify the Google ID token **signature using Google's JWKS**, and validate:
     - `iss` (`https://accounts.google.com` or `accounts.google.com`)
     - `aud === process.env.GOOGLE_CLIENT_ID`
     - `exp` (not expired)
     - `nonce` (constant-time match against stored Redis `nonce`)
     - `email_verified === true`
5. Never expose `code_verifier` or `nonce` to client-side JS, and never store OAuth handshake records in TiDB.

> **Role clarity:** **Upstash Redis** is used exclusively for rate limiting, quota reservations, and short-TTL OAuth handshake state. It is **not** the identity database.

---

## 4. `pending_mobile` Session Restrictions & Registration Lifecycle

### Strict `pending_mobile` Access Control
When Google authentication succeeds for a user with no linked mobile number, `registration_status = 'pending_mobile'`. A temporary session cookie may be issued, **but it is strictly restricted**:
- **Allowed endpoints ONLY:**
  - `POST /api/auth/register-mobile`
  - `GET /api/auth/me` (returns explicit `registrationStatus: "pending_mobile"`)
  - `POST /api/auth/logout`
- **Strictly Forbidden:** `/home`, `/hisab`, `/rasoi`, `/staff`, `/earning`, `/chat`, `/organizer`, `/hunar`, and any household-data API or protected household resource.
- **Server-side enforcement:** Every protected endpoint must independently verify session validity **and** `registration_status === 'active'` in TiDB. Never rely solely on frontend redirects or client state.
- **Workspace hydration:** Only an `active` account may enter or hydrate the household workspace.
- **`disabled` accounts:** Immediately rejected (`403`, session revoked/cleared).

### State-Aware Registration Rules (`POST /api/auth/register-mobile`)
1. **`pending_mobile` + valid available number:** Atomically execute:
   ```sql
   UPDATE accounts
      SET mobile_normalized = ?,
          registration_status = 'active',
          updated_at = UTC_TIMESTAMP(3)
    WHERE id = ?
      AND registration_status = 'pending_mobile'
      AND mobile_normalized IS NULL;
   ```
   Database `UNIQUE KEY uk_accounts_mobile_normalized` is the **final concurrency authority** for simultaneous registrations.
2. **`active` + same normalized number:** Return **idempotent `200 OK`** (`registrationStatus: "active"`, no DB mutation) so retried requests succeed safely.
3. **`active` + different normalized number:** **Reject** (`409` / `403`). Self-service mobile number changes remain disabled until a verified change flow exists.
4. **`disabled` account:** **Reject** (`403`). Mobile registration must **never** reactivate a disabled account.
5. **Duplicate mobile conflict (`ER_DUP_ENTRY` / error `1062`):** Return a **generic safe `409` response** (*"This mobile number is already linked to another Sangini account. Please enter a different number or contact support."*) without disclosing another account's identity, email, ID, or timestamps.

> **Enumeration & ownership limitation:** Rate limiting (via Upstash Redis) and generic conflict responses **mitigate automated mobile-number probing**; they do **not** make enumeration technically impossible. Without OTP verification, database uniqueness prevents duplicate claims **but cannot prove SIM/number ownership**. `mobile_verified_at` remains `NULL`, and UI must never label a mobile number as verified.

### Indian Mobile Normalisation Rules (Server-Side Mandatory)
1. Strip whitespace, hyphens, parentheses, and dots.
2. Convert Gujarati (`૦-૯`) and Devanagari (`०-९`) numerals to ASCII `0-9`.
3. Accept approved formats:
   - `10 digits` (`9825012345`) → `+919825012345`
   - `0 + 10 digits` (`09825012345`) → `+919825012345`
   - `91 + 10 digits` (`919825012345`) → `+919825012345`
   - `+91 + 10 digits` (`+919825012345`) → `+919825012345`
4. Validate strictly against `/^\+91[6-9]\d{9}$/`. Reject all other inputs (no truncation or guessed country codes).

### Google Account Resolution Rules *(No Blanket `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE`)*
- First execute a clean lookup by immutable `google_sub`: `SELECT id, google_email, registration_status FROM accounts WHERE google_sub = ?`.
- If found: refresh `google_email` / `last_login_at` via an explicit `UPDATE accounts SET google_email = ?, last_login_at = UTC_TIMESTAMP(3), updated_at = UTC_TIMESTAMP(3) WHERE id = ?` (only when needed).
- If not found: execute a **normal `INSERT INTO accounts (...) VALUES (...)`** with a CSPRNG `id` and `registration_status = 'pending_mobile'`, `mobile_normalized = NULL`.
- Catch TiDB error **`1062` (`ER_DUP_ENTRY`) explicitly**:
  - Conflict on `uk_accounts_google_sub` (concurrent duplicate callback for the same Google identity) → re-run `SELECT ... FROM accounts WHERE google_sub = ?` and proceed with the winning row.
  - Conflict on `uk_accounts_mobile_normalized` → return generic safe HTTP `409` without disclosing another account's identity or details.
  - Conflict on any other key (e.g., primary key) or unexpected DB error → fail closed and log safely without exposing PII/secrets.
- **Do not** use `INSERT IGNORE` or blanket `ON DUPLICATE KEY UPDATE` for registration conflicts.

### Complete Lifecycle Flow
```mermaid
flowchart TD
    A["User taps Sign in with Google"] --> B["GET /api/auth/google/start (store state/nonce/PKCE in Upstash Redis; TTL<=10m)"]
    B --> C["Google OAuth Consent"]
    C --> D["GET /api/auth/google/callback (atomic Redis consume; verify PKCE S256, JWKS sig, iss, aud, exp, nonce, email_verified)"]
    D --> E["SELECT by google_sub -> normal INSERT if absent -> handle error 1062 explicitly"]
    E --> F{"Check registration_status"}
    F -- "disabled" --> X["Reject 403 + revoke/clear cookie"]
    F -- "pending_mobile" --> G["Issue restricted session (SHA-256 hash in auth_sessions)"]
    F -- "active" --> H["Issue active session (SHA-256 hash in auth_sessions)"]
    G --> I["Mandatory Indian Mobile Entry ONLY (workspace blocked)"]
    I --> J["POST /api/auth/register-mobile (CSRF Origin check + Redis throttle)"]
    J --> K{"State-aware TiDB UPDATE"}
    K -- "1062 duplicate" --> L["Safe 409 (no other account info)"]
    L --> I
    K -- "pending_mobile -> active" --> M["Option 3 Onboarding (Name prefilled & editable)"]
    H --> N{"Local onboarded flag for this accountId?"}
    N -- "No (first time / new device)" --> M
    N -- "Yes (returning)" --> O["Restore /home for sangini_acct_<accountId>_* (gated on Stage 3.4!)"]
    M --> O
```

---

## 5. Session & Security Architecture

- **Opaque session tokens:** 32 random bytes (`crypto.randomBytes(32).toString('base64url')`). **Only** SHA-256 hex digest (`token_hash`) is stored in TiDB `auth_sessions` — raw tokens are never stored.
- **Cookie attributes:** `HttpOnly: true`, `SameSite: "lax"`, `Secure: process.env.NODE_ENV === "production"`, `Path: "/"` (recommend `__Host-sangini_session` in production if subdomain sharing is unnecessary).
- **Server-managed expiration & renewal *(recommended default; pending owner approval)*:** 30-day sliding TTL (extend `expires_at` when `< 15 days` remaining), optional 90-day absolute max lifetime.
- **Throttled `last_seen_at`:** Update `last_seen_at` in TiDB **only** when `last_seen_at < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 15 MINUTE)` (or hourly), avoiding a database write on every request.
- **Revocation:** `POST /api/auth/logout` sets `revoked_at = UTC_TIMESTAMP(3)` and clears the cookie (`maxAge: 0`). Account disablement revokes all active sessions for that `account_id`.
- **CSRF protection:** Verify same-origin `Origin` / `Referer` header on all state-changing auth routes (`POST /api/auth/register-mobile`, `POST /api/auth/logout`) alongside `SameSite=Lax`.
- **Identity trust boundary:** Always derive `accountId` from the validated server-side `auth_sessions` row. **Never** trust a client-provided `accountId`, header, or `localStorage` value.
- **PIN lock separation:** `PinLockOverlay` remains strictly casual shared-device privacy inside an authenticated workspace — never reused as authentication.

---

## 6. Local Account Isolation — Hard Security Gate (Stage 3.2 → Stage 3.4)

> **Hard Release Gate:** Stage 3.2 may implement Google OAuth, TiDB identity registry, and mobile registration infrastructure behind a disabled/feature-gated flag, **but ordinary users MUST NOT gain access to household features until Stage 3.4 local account isolation is implemented, tested, and approved.** Never deploy a partially authenticated app that exposes shared unscoped `localStorage`.

### Existing Helper (`src/lib/persistence.ts`) & Unscoped Legacy Keys
`normalizeAccountScope()` and fail-closed `resolveStorageKeyResult()` already exist (unwired in runtime callers) and support `sangini_acct_<accountId>_<normalKey>` for **all 7 personal keys**:
1. `sangini_pwa_state_v1` (`mainState`)
2. `sangini_grocery_list_v1` (`groceryList`)
3. `sangini_meal_plan_v1` (`mealPlan`)
4. `sangini_organizer_daily_usage` (`organizerDailyUsage`)
5. `sangini_organizer_today_scans` (`organizerTodayScans`)
6. `sangini_organizer_history` (`organizerHistory`)
7. `sangini_pin_lock_state_v1` (`pinLockState`)

*(Non-personal `APP_KEYS`: `sangini_first_visit_ts`, `sangini_action_count`, `sangini_feedback_dismissed_until` remain intentionally un-scoped.)*

### Isolation Guarantees Required in Stage 3.4
- **Never auto-assign legacy unscoped keys** to the first authenticated user; surface an explicit one-time user choice (Import bundle into this account / Keep locked / Discard) when any of the 7 unscoped keys exist *(policy confirmation pending owner approval)*.
- **Same account, same device:** Restores `sangini_acct_<accountId>_*` intact; skips Option 3 onboarding if already completed locally.
- **Logout locks without deleting:** Revokes server session and clears in-memory React state without deleting any `sangini_acct_<id>_*` keys.
- **Account switching:** Immediately clears Account A's in-memory state and hydrates `sangini_acct_<B>_*` — never exposes or merges Account A's records.
- **New device:** Starts with a clean empty household workspace (zero cloud household-data sync in Phase 3).
- **Offline safety:** `public/sw.js` already excludes `/api/*` and non-GET requests from caching. Offline access must **never** bypass authentication (strict default recommended: do not unlock household data offline without a validated active session).
- **No broad deletion:** Never call `localStorage.clear()` or delete unrelated caches; preserve Stage 1 / 1.2 Web Locks clean-start safeguards (`sangini-clean-start-v1`, `startupGate.ts`) unchanged.
- **Data-loss disclosure:** Clearly communicate that local household data stays on this device only and may be lost if browser storage is cleared or the device is lost/replaced.

---

## 7. Google OAuth Credentials Status & Environment Variables

**Status:** **Google OAuth 2.0 credentials have been obtained by the project owner** *(not yet configured in source code or Vercel; actual values remain strictly outside Git).*

Planned Stage 3.2 server-side environment variables *(do **not** configure in Stage 3.1.1; never prefix secrets with `NEXT_PUBLIC_`)*:
- `DATABASE_URL` — TiDB Cloud Starter MySQL connection string (`sangini_identity`, TLS enforced)
- `GOOGLE_CLIENT_ID` — OAuth 2.0 Web Client ID (server-only)
- `GOOGLE_CLIENT_SECRET` — OAuth 2.0 Web Client Secret (server-only secret)
- `AUTH_COOKIE_SECRET` — Server-only secret (min 32 bytes) for signing the opaque short-lived browser-binding cookie (integrity only; **never** stores `code_verifier` or OAuth `nonce`, which remain strictly in Upstash Redis)
- `APP_ORIGIN` — Strict redirect URI origin allowlist (`https://sangini-app.vercel.app` prod, `http://localhost:3000` dev)
- Existing `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (rate limiting + ephemeral OAuth state)
- Existing `FOUNDER_VIP_CODE`, `VIP_SESSION_SECRET`, `GEMINI_API_KEY` (unchanged & separate)

**Strict rule:** Never open, print, copy, or commit the Google OAuth JSON file, and never implement a fake or simulated OAuth flow.

---

## 8. Remaining Owner Decisions Before Stage 3.2 Starts
1. **Review & approve Stage 3.1.1** TiDB MySQL-compatible schema and security design.
2. **Confirm session lifetime policy** (recommended: 30-day sliding TTL, optional 90-day max cap, strict online session check before unlocking workspace).
3. **Confirm legacy unscoped local data policy** across all 7 personal keys (explicit user choice prompt; never auto-assign).
4. **Confirm account deletion & retention policy** (immediate hard delete vs. 30-day soft-delete window).
5. **Confirm whether to use `@tidbcloud/serverless` vs. `mysql2/promise` (TLS)** when Stage 3.2 begins. *(No dependency added in Stage 3.1.1.)*
