# Sangini — Stage 3.1: Identity Registry & Authentication Architecture

> **Status:** Architecture Specification Complete — **Pending Product-Owner Approval**  
> **Implementation Status:** **Not Started** (zero OAuth, DB, migration, session, or account-wiring code has been implemented)  
> **Repository:** `panchamiahemal/sangini-app` (`main`, inspected at `1b59be3`)  
> **Date:** 2026-12-24  
> **Authorisation Gate:** Completion of Stage 3.1 does **not** authorise Stage 3.2 implementation. Explicit owner approval of the database provider and technical design is required first.

---

## 1. Current Repository Findings vs. Approved Direction vs. Pending Decisions

### A. Verified Current Implementation *(inspected directly in `src/` and root)*
| Area | Current State | Verified Source |
| --- | --- | --- |
| Framework & Runtime | Next.js `^15.1.6` (builds as `15.5.31`), React `19`, App Router, TypeScript `5.7` | `package.json`, `next.config.mjs` |
| Middleware / Vercel config | Neither `src/middleware.ts` nor `vercel.json` exists | Root & `src/` check |
| API routes (2 only) | `POST /api/organize`, `GET/POST/DELETE /api/vip/verify` | `src/app/api/` |
| Existing auth/session code | Founder VIP passcode only (`FOUNDER_VIP_CODE`, HMAC-SHA256 `HttpOnly` cookie `sangini_vip_session`, 30-day TTL). **Not** normal-user auth. | `src/lib/vipAuth.ts`, `src/app/api/vip/verify/route.ts` |
| Existing Redis integration | Upstash Redis REST + Lua `EVAL` (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) strictly for **rate limiting and quota reservations** | `src/lib/redisAtomic.ts` |
| Existing env vars | `GEMINI_API_KEY`, `FOUNDER_VIP_CODE`, `VIP_SESSION_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `NODE_ENV` | `src/` scan |
| Offline PWA service worker | Versioned `sangini-pwa-v1` cache in `public/sw.js`; **never** caches `/api/*` or non-GET requests | `public/sw.js` |
| Local persistence & account scope | `normalizeAccountScope()` validates `/^[a-zA-Z0-9_-]{3,64}$/`; `resolveStorageKeyResult()` builds `sangini_acct_<id>_<normalKey>` and **fails closed** on invalid explicit IDs while keeping Demo Mode isolated. **Unwired** in runtime app code (only unit-tested). | `src/lib/persistence.ts` (`L253-L288`), `src/__tests__/clean-start-reset.test.ts` |
| Clean-start & startup gate | Web Locks API (`sangini-clean-start-v1`), strict UTC ISO-8601 validation, fail-closed `runSafeStartupGate()` | `src/lib/persistence.ts`, `src/lib/startupGate.ts` |
| Casual PIN lock | 4-digit local privacy lock with persistent 30s cooldown (`pinLockState`). **Not authentication or encryption.** | `src/components/PinLockOverlay.tsx`, `src/lib/pinLock.ts` |

### B. Approved Product Requirements *(locked — do not reopen unnecessarily)*
- Google OAuth 2.0 is the intended sign-in method (**credentials not yet available**; no fake/simulated login allowed).
- Mobile number is **mandatory** for every account; Google supplies email (do not ask for email separately).
- Consistent Indian mobile normalisation + **database-level global uniqueness**.
- **OTP verification is deferred** to a future phase; unverified mobile numbers must **never** be labelled verified.
- Safe conflict error message when a mobile number is already registered (never disclose another account's identity or details).
- Minimal central identity registry only — **never** a central household-data database.
- All personal household data (expenses, vendor ledgers, family/preferences, Home Staff & attendance, meal plans, grocery lists, reminders, Hunar albums, settings) remains **strictly local-first** on the user's device. **No cloud household-data sync or backup in Phase 3.**
- Existing **Hybrid Onboarding (Option 3)** runs after account activation (`src/lib/onboarding.ts`, `src/app/page.tsx`).

### C. Pending Technical Decisions *(awaiting owner approval before Stage 3.2)*
1. **Identity registry database provider** (recommendation: **Neon Serverless Postgres** — pending owner approval).
2. **Google OAuth 2.0 Web Client ID & Client Secret** (not yet provisioned).
3. **Session lifetime & offline grace policy** (recommended defaults in Section 5).
4. **Legacy unscoped pre-auth device data handling** when the first authenticated user signs in on an existing browser (recommended policy in Section 6).
5. **Account-deletion / retention SLA** (recommended minimal policy in Section 2).

---

## 2. Minimal Central Identity Registry Schema

Logical relational schema (PostgreSQL syntax). **No tables or migrations exist yet.**

### Table 1: `accounts`
Stores strictly identity and registration state — **zero household data**.

```sql
CREATE TABLE accounts (
  id                  TEXT PRIMARY KEY,               -- e.g. 'acc_<22-char base64url random>' (matches /^[a-zA-Z0-9_-]{3,64}$/)
  google_sub          TEXT NOT NULL,                  -- Google OIDC immutable 'sub' claim (NOT email!)
  google_email        TEXT NOT NULL,                  -- Latest email supplied by Google (display/support only)
  mobile_normalized   TEXT,                           -- E.164 Indian format '+91XXXXXXXXXX'; NULL while pending_mobile
  mobile_verified_at  TIMESTAMPTZ,                    -- Always NULL until future OTP phase; NEVER populated without OTP
  registration_status TEXT NOT NULL DEFAULT 'pending_mobile'
                      CHECK (registration_status IN ('pending_mobile', 'active', 'disabled')),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at       TIMESTAMPTZ,
  CONSTRAINT accounts_google_sub_unique UNIQUE (google_sub),
  CONSTRAINT accounts_mobile_unique UNIQUE (mobile_normalized),
  CONSTRAINT accounts_active_requires_mobile
    CHECK (registration_status <> 'active' OR mobile_normalized IS NOT NULL),
  CONSTRAINT accounts_mobile_e164_in
    CHECK (mobile_normalized IS NULL OR mobile_normalized ~ '^\+91[6-9][0-9]{9}$')
);
```

> **Note on `google_email`:** Intentionally **not** used as the primary lookup key because Google emails can change or be recycled across Workspace accounts. Identity matching always uses immutable `google_sub`. `google_email` is refreshed on login.

### Table 2: `auth_sessions`
Minimal server-managed sessions enabling immediate server-side revocation on logout, account disablement, or compromise (something pure stateless signed cookies cannot do).

```sql
CREATE TABLE auth_sessions (
  id                  TEXT PRIMARY KEY,               -- Random opaque session ID (internal row key)
  token_hash          TEXT NOT NULL UNIQUE,           -- SHA-256 hex hash of the secret cookie token (raw token never stored!)
  account_id          TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at          TIMESTAMPTZ NOT NULL,
  last_seen_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at          TIMESTAMPTZ
);

CREATE INDEX idx_auth_sessions_account_active
  ON auth_sessions (account_id, expires_at)
  WHERE revoked_at IS NULL;
```

> **Note on `auth_sessions`:** Does **not** store raw IP addresses, raw user agents, or household data. Expired/revoked rows can be pruned by a lightweight periodic cleanup job (or on login).

### Table 3 (Optional / Ephemeral — Recommend Upstash Redis instead of SQL): OAuth Handshake State
Short-lived (10-minute TTL) OAuth `state`, `nonce`, and PKCE `code_verifier` records fit cleanly in **HttpOnly signed short-lived cookie** (preferred — zero extra DB writes) or **Upstash Redis** (already configured for ephemeral TTL keys), not in `accounts`.

### Constraints, Lifecycle & Edge Cases
- **Primary Keys:** Random, unguessable `acc_<random>` IDs (`[a-zA-Z0-9_-]{3,64}`) — directly compatible with existing `normalizeAccountScope()` in `src/lib/persistence.ts`.
- **Unique Constraints (DB-enforced):**
  - `UNIQUE (google_sub)` — guarantees one Sangini account per Google identity even under concurrent first logins (`INSERT ... ON CONFLICT (google_sub) DO NOTHING` followed by `SELECT`).
  - `UNIQUE (mobile_normalized)` — guarantees global mobile uniqueness across all accounts (`NULL` values allowed simultaneously in PostgreSQL for multiple `pending_mobile` rows, so abandoned sign-ins never block anyone!).
- **Registration Lifecycle States:**
  1. `pending_mobile` — Google OAuth succeeded, row created with `mobile_normalized = NULL`; user **cannot** access the household workspace yet and is routed strictly to mandatory mobile entry.
  2. `active` — Valid normalised Indian mobile number linked (`CHECK` constraint guarantees `mobile_normalized IS NOT NULL`); user may proceed to Option 3 onboarding / `/home`.
  3. `disabled` — Reserved for future administrative abuse/lockout or soft deactivation (blocks session creation/validation).
- **Incomplete / Interrupted Registration:** Closing the browser at `pending_mobile` leaves a harmless row with `mobile_normalized = NULL`. Returning with the same Google account finds `google_sub`, sees `pending_mobile`, and resumes mobile-number entry without creating a duplicate account.
- **Duplicate Mobile Number:** Caught via PostgreSQL unique constraint violation (`23505` on `accounts_mobile_unique`) inside an atomic `UPDATE`. Returns HTTP `409` with a safe neutral message (*"This mobile number is already linked to another Sangini account. Please enter a different number or contact support."*). **Never** returns the other account's name, email, ID, or timestamp.
- **Retry-Safe Account Linking:** If the user submits the exact same mobile number already bound to **their own** `account_id` while retrying a timed-out request, the `UPDATE ... WHERE id = $1 AND (mobile_normalized IS NULL OR mobile_normalized = $2)` succeeds idempotently!
- **Explicit Non-OTP Limitation:** Without OTP, uniqueness prevents two accounts from claiming the same number, **but cannot prove the user owns that SIM/number**. `mobile_verified_at` remains `NULL`, UI must never show a "Verified" badge, and self-service mobile-number changes stay disabled until a verified change flow exists.
- **Retention & Deletion:**
  - Deleting an account removes its `auth_sessions` (`ON DELETE CASCADE`) and removes/anonymises its `accounts` row. (Does **not** touch local device data unless the user explicitly clears their own device.)
  - Future decision: whether to keep a 30-day soft-delete grace period before hard-deleting `google_sub` / `mobile_normalized`.
- **Forbidden Columns:** No `expenses`, `vendors`, `staff`, `familyMembers`, `preferences`, `city`, `language`, `tone`, `reminders`, `hunar`, `organizer`, `pinCode`, or `chat` fields may ever be added to `accounts`.

---

## 3. Identity Database Provider Evaluation & Recommendation

> **Why Upstash Redis is NOT automatically chosen:** Upstash Redis is already configured for **atomic rate limiting and quota counters** (`src/lib/redisAtomic.ts`). It is an in-memory key-value store with no native multi-column relational `UNIQUE` constraints, no `CHECK` constraints, no foreign keys (`ON DELETE CASCADE`), and no SQL schema migrations. Emulating dual unique indexes (`google_sub` + `mobile_normalized`) and transactional rollback in Redis risks orphaned index keys and split-brain bugs. **Upstash Redis should stay strictly for rate limiting, quota reservations, and ephemeral TTL data.**

### Comparison Table
| Criterion | **Neon Serverless Postgres** | Supabase (Postgres) | Turso (libSQL / SQLite) | Upstash Redis *(existing)* |
| --- | --- | --- | --- | --- |
| **Vercel integration** | First-class serverless HTTP/pooler driver (`@neondatabase/serverless`), Vercel Marketplace integration, branch previews | Good (Postgres + pooler), extra Auth/Storage/Realtime features unused in Phase 3 | Good via HTTP driver; smaller Next.js ecosystem | Already integrated for REST Lua rate limiting |
| **Relational `UNIQUE` & `CHECK` constraints** | **Full native PostgreSQL** (`UNIQUE`, `CHECK`, regex, partial indexes, `NULL`-distinct semantics) | **Full native PostgreSQL** | SQLite `UNIQUE`/`CHECK` (no native `TIMESTAMPTZ` or regex `CHECK` without custom funcs) | **None** (must hand-roll dual secondary index keys + Lua rollback) |
| **Transactional consistency** | **Full ACID** SQL transactions | **Full ACID** SQL transactions | ACID (single-writer model) | Atomic single-script Lua only; not a relational identity ledger |
| **Security & access control** | Least-privilege DB role, TLS enforced, zero accidental public REST API surface | Adds PostgREST public API surface unless carefully locked down with RLS | Token-based HTTP access | Bearer token full-keyspace access |
| **Scope fit for minimal registry** | **Exact fit** — pure Postgres only, zero temptation to pull in Supabase Auth or cloud household sync | Over-provisioned (bundles Auth, Storage, Edge Functions, Realtime) | Lean, lightweight | **Wrong tool** for durable identity registry |
| **Operational complexity** | Low (managed serverless, scale-to-zero, PITR/branching) | Low–Medium (more knobs/dashboard surface) | Low | Low (already running, but high code complexity to emulate SQL invariants) |
| **Free tier / early-stage cost** | Generous free tier (~0.5 GB storage, scale-to-zero compute — easily holds hundreds of thousands of minimal `accounts` rows) | Free tier (2 projects, pauses after 7 days inactivity!) | Generous free tier | Already paid/free for rate limiting |
| **Migration & maintainability** | Standard PostgreSQL SQL migrations; trivial to migrate to any Postgres host later | Standard Postgres SQL (slightly more vendor coupling if using Supabase SDK) | SQLite dialect differences if moving to Postgres later | Hard to query/audit/migrate |

### Recommendation *(Pending Owner Approval)*
**Recommended Provider: Neon Serverless PostgreSQL** (using standard SQL + `@neondatabase/serverless` or `pg` over TLS with parameterised queries only — no heavy ORM required for 2 tiny tables).

**Why Neon is the best fit for Sangini:**
1. Enforces `UNIQUE(google_sub)`, `UNIQUE(mobile_normalized)`, `CHECK` invariants, and `ON DELETE CASCADE` natively inside the database.
2. Keeps **minimal cloud footprint** — pure Postgres only, without bundling unused Supabase Auth/Storage/Realtime services or exposing a PostgREST surface.
3. Avoids Supabase's 7-day free-tier project pausing risk for an early pilot app that may have quiet days.
4. Zero vendor lock-in: standard PostgreSQL SQL migrates cleanly to RDS, Supabase, or self-hosted Postgres if future phases require it.
5. Preserves **Upstash Redis strictly for its current strength** (rate limiting `/api/organize`, `/api/vip/verify`, and Stage 3.2 auth endpoint throttling).

> **Approval status:** **Pending explicit owner approval.** No Neon account, project, or table has been created.

---

## 4. Registration & Account Lifecycle (Intended Stage 3.2 Flow)

```mermaid
flowchart TD
    A["User taps Sign in with Google"] --> B["GET /api/auth/google/start (set state, nonce, PKCE cookie)"]
    B --> C["Google OAuth Consent"]
    C --> D["GET /api/auth/google/callback (verify state, PKCE, ID token sig/iss/aud/nonce)"]
    D --> E{"Lookup account by google_sub"}
    E -- "Not found" --> F["INSERT accounts (status='pending_mobile', mobile=NULL) ON CONFLICT (google_sub) DO NOTHING; SELECT"]
    E -- "Found" --> G{"Check registration_status"}
    F --> H["Create server session (auth_sessions) + set HttpOnly cookie"]
    G -- "disabled" --> X["Reject login safely (clear cookie)"]
    G -- "pending_mobile" --> H
    G -- "active" --> H
    H --> I{"Is status active?"}
    I -- "No (pending_mobile)" --> J["Mandatory Indian Mobile Entry Screen"]
    J --> K["POST /api/auth/register-mobile (rate-limited, CSRF checked)"]
    K --> L{"Normalise to +91[6-9]XXXXXXXXX"}
    L -- "Invalid" --> J
    L -- "Valid" --> M["Atomic UPDATE WHERE id=$1 AND (mobile_normalized IS NULL OR mobile_normalized=$2)"]
    M -- "23505 unique conflict" --> N["Safe 409: number already linked (zero account info leaked)"]
    N --> J
    M -- "Updated -> active" --> O["Hybrid Onboarding (Option 3) — Name prefilled & editable"]
    I -- "Yes (active)" --> P{"Local onboarded flag set for this accountId?"}
    P -- "No (first time / new device)" --> O
    P -- "Yes (returning)" --> Q["Restore /home for sangini_acct_<accountId>_*"]
    O --> Q
```

### Indian Mobile Normalisation Rules (Server-Side Mandatory)
1. Strip whitespace, hyphens, parentheses, and dots.
2. Convert Gujarati (`૦-૯`) and Devanagari (`०-९`) numerals to ASCII `0-9`.
3. Accept formats:
   - `10 digits` (`9825012345`) → `+919825012345`
   - `0 + 10 digits` (`09825012345`) → `+919825012345`
   - `91 + 10 digits` (`919825012345`) → `+919825012345`
   - `+91 + 10 digits` (`+919825012345`) → `+919825012345`
4. Validate final value against `/^\+91[6-9]\d{9}$/`. Reject all other inputs (no silent truncation, no guessed country codes).
5. Enforce identically at DB layer (`accounts_mobile_e164_in` CHECK constraint).

### Interruption, Retry & Conflict Matrix
- **Google callback retried / double-clicked:** `state` cookie consumed on first hit; duplicate insert prevented by `UNIQUE(google_sub)`.
- **User closes tab on mobile screen and returns later:** Re-login with Google finds existing `pending_mobile` row by `google_sub` → resumes mobile entry cleanly (zero duplicate accounts).
- **Network timeout on `POST /api/auth/register-mobile` after DB commit:** Resubmitting same mobile for same `account_id` succeeds idempotently (`mobile_normalized IS NULL OR mobile_normalized = $2`) and proceeds to Option 3.
- **Number claimed by another account:** DB throws `23505` on `accounts_mobile_unique` → safe HTTP `409`, no leakage of owner name/email/ID.
- **Concurrent race (two different Google accounts submit same mobile simultaneously):** PostgreSQL `UNIQUE` index guarantees **strictly one** succeeds; the other gets safe HTTP `409`.
- **Non-OTP ownership risk:** System enforces uniqueness only; ownership verification requires future OTP stage. UI must clearly treat the mobile as **unverified** (`mobile_verified_at IS NULL`).

---

## 5. Session & Security Architecture

### Server-Managed Session Strategy
- **Opaque session token:** 32 bytes from `crypto.randomBytes(32)` encoded as `base64url` stored in cookie `sangini_session`.
- **Database storage:** Store **only** `SHA-256(token)` in `auth_sessions.token_hash` — even a read-only DB leak cannot hijack live sessions.
- **Cookie attributes:**
  - `HttpOnly: true` (inaccessible to JS/XSS)
  - `SameSite: "lax"` (blocks cross-site POST CSRF while allowing top-level Google OAuth redirect return)
  - `Secure: process.env.NODE_ENV === "production"` (HTTPS-only in prod; works on `http://localhost` in dev)
  - `Path: "/"`
  - Note: `__Host-` prefix recommended in production (`__Host-sangini_session`) if subdomain sharing is not needed.
- **Expiration & renewal:**
  - Default TTL: **30 days** sliding renewal (extend `expires_at` when `< 15 days` remaining on validated authenticated requests; cap absolute max lifetime at **90 days** if desired).
  - *Recommended defaults — confirm with owner before Stage 3.2.*
- **Logout & invalidation:** `POST /api/auth/logout` sets `revoked_at = NOW()` in `auth_sessions` **and** clears the cookie (`maxAge: 0`). Stolen or logged-out cookies fail immediately on server validation.
- **CSRF protection:** Enforce `Origin` / `Referer` same-origin check on all state-changing auth routes (`POST /api/auth/register-mobile`, `POST /api/auth/logout`) alongside `SameSite=Lax`.
- **OAuth hardening:**
  - Authorization Code flow with **PKCE (`S256`)**, random `state`, and random `nonce` stored in a short-lived (10-min) HMAC-signed `HttpOnly` cookie and deleted upon callback.
  - Validate Google ID token **server-side** (`iss`, `aud === GOOGLE_CLIENT_ID`, `exp`, `nonce`, signature via Google JWKS, `email_verified === true` check).
- **Rate limiting (reuses existing Upstash Redis):** Throttle `/api/auth/google/start`, `/api/auth/register-mobile` (prevent mobile enumeration!), and `/api/auth/logout` via existing `src/lib/redisAtomic.ts`. Fail closed (`503`) in production if Redis is unavailable.
- **Anti-spoofing rule:** Server routes **always** derive `accountId` from the validated `auth_sessions` row — **never** trust a client-sent `accountId`, header, or `localStorage` value as proof of identity.
- **PIN lock separation:** Existing 4-digit PIN (`PinLockOverlay`) remains strictly a **casual shared-device privacy overlay** inside an authenticated workspace — **never** reused as login authentication.
- **Environment variables (future Stage 3.2 — NOT yet set):**
  - `DATABASE_URL` (server-only secret; Neon pooled connection string, TLS required)
  - `GOOGLE_CLIENT_ID` (server-only; OAuth 2.0 Web Client ID)
  - `GOOGLE_CLIENT_SECRET` (server-only secret; never `NEXT_PUBLIC_*`)
  - `AUTH_COOKIE_SECRET` (server-only secret, min 32 chars; signs short-lived OAuth state/nonce cookie)
  - `APP_ORIGIN` (e.g., `https://sangini-app.vercel.app` prod, `http://localhost:3000` dev — strict redirect URI allowlist)
  - Existing `FOUNDER_VIP_CODE`, `VIP_SESSION_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `GEMINI_API_KEY` remain separate and unchanged.
- **Dev vs. Prod when OAuth creds are absent:** Never simulate or bypass Google login; show a clearly labelled disabled / "Sign-in pending configuration" state without creating fake accounts.

---

## 6. Local Account-Isolation Architecture

### Existing Helper Audit (`src/lib/persistence.ts`)
| Helper | Status Today | Stage 3.4 Wiring |
| --- | --- | --- |
| `normalizeAccountScope(accountId)` | Implemented & tested (`/^[a-zA-Z0-9_-]{3,64}$/`) | Already accepts `acc_<random>` IDs cleanly |
| `resolveStorageKeyResult(key, mode, accountId)` | Implemented & tested; returns `sangini_acct_<id>_<normalKey>`; fails closed on invalid explicit ID | Pass verified `accountId` returned by `GET /api/auth/me` into `readNamespacedItem`, `writeNamespacedItem`, `removeNamespacedItem` |
| `STORAGE_KEYS` (7 keys) | `mainState`, `groceryList`, `mealPlan`, `organizerDailyUsage`, `organizerTodayScans`, `organizerHistory`, `pinLockState` | **All 7** automatically isolate per account once `accountId` is passed |
| `APP_KEYS` (3 keys) | `firstVisitTs`, `actionCount`, `feedbackDismissedUntil` | Intentionally app-wide non-personal feedback keys; keep un-scoped |
| Demo Mode | Always uses `STORAGE_KEYS[key].demo` regardless of `accountId` | Unchanged; Demo Mode stays completely isolated |

### Workspace Switching, Logout, Offline & Failure Rules
1. **Authenticated binding:** On app start, `SanginiProvider` hydrates household data **only after** server session validation (`GET /api/auth/me`) returns an `active` account with a verified `accountId`.
2. **Logout locks without deleting:** `POST /api/auth/logout` revokes the server session, clears in-memory React state, resets active UI to the sign-in screen, and **does NOT delete any `sangini_acct_<id>_*` keys from `localStorage`**.
3. **Account switching:** Signing in as Account B immediately unmounts/clears Account A's in-memory state and hydrates `sangini_acct_<B>_*`. Account A's workspace is never rendered or merged into Account B.
4. **Same account, same device:** Re-authenticating as Account A on the same browser restores `sangini_acct_<A>_*` intact (and skips Option 3 onboarding if `onboarded: true`).
5. **Same account, new device:** Server returns Account A (`active`), local storage has no `sangini_acct_<A>_*` keys → starts with a **clean empty local workspace** (no cross-device sync in Phase 3) and offers Option 3 onboarding for local preferences.
6. **Offline behaviour:**
   - `public/sw.js` **already** refuses to cache `/api/*` and non-GET requests (keep unchanged).
   - **Offline access must NOT bypass authentication:** When offline with no validated active session, the app must render the offline/sign-in-required gate — **never** fall back to reading unscoped or previously signed-in `localStorage` records.
   - *Design choice for Stage 3.4 (pending owner approval):* When the user explicitly closes/reopens the PWA **offline** while holding a non-expired `HttpOnly` cookie, `/api/auth/me` cannot respond. Either (a) require online session check to unlock household data (strictest, safest — zero risk of unlocking a revoked session), or (b) evaluate a separate short-TTL offline UX policy later. **Strict default recommended: do not unlock household data offline without a validated session.**
7. **No broad deletion:** Never call `localStorage.clear()` or indiscriminately delete service-worker caches. Existing Stage 1 / 1.2 clean-start safeguards (`sangini-clean-start-v1` Web Lock, metadata checks, fail-closed `startupGate.ts`) remain **completely untouched**.
8. **Legacy pre-auth unscoped keys:** Do **not** silently assign existing unscoped `sangini_pwa_state_v1` data to the first Google user who logs in on a shared browser (cross-person leak risk!). During Stage 3.4, surface an explicit one-time prompt (Import into this account / Keep locked / Discard) only if unscoped pre-auth data exists.
9. **Local-only data loss disclosure:** Sign-in and Profile screens must clearly tell users that household data stays only on this device and will be lost if browser storage is cleared or the device is lost/replaced (until an optional cloud backup phase exists).

---

## 7. Decisions Requiring Owner Approval Before Stage 3.2
1. **Approve identity database provider:** Confirm **Neon Serverless PostgreSQL** (recommended) or choose an alternative.
2. **Provision Google OAuth 2.0 credentials:** Web Client ID & Client Secret (authorised redirect URI for Vercel prod + `http://localhost:3000`).
3. **Approve session TTL defaults:** 30-day sliding cookie (optional 90-day max), immediate revocation on logout, strict online session check before unlocking workspace.
4. **Approve legacy unscoped device-data policy:** Explicit user prompt before importing any pre-auth local data into an authenticated account (never auto-assign).
5. **Confirm account deletion grace period:** Hard delete immediately vs. 30-day soft-delete window.
