# Sangini — Stage 3.2 Independent Code & Security Review Package

- **Repository:** `panchamiahemal/sangini-app` (`G:\Projects\Sangini App\Prototype`)
- **Branch:** `main`
- **Baseline commit:** `559b8bd`
- **Generated:** 2026-12-25T15:33:38+05:30
- **Repository modified:** NO (read-only export outside repository)
- **Committed / pushed / deployed / migrated:** NO

---

## 1. Full `git status --short`

```text
 M docs/ARCHITECTURE.md
 M docs/CHANGELOG.md
 M docs/DECISION_LOG.md
 M docs/ROADMAP.md
 M docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md
 M package-lock.json
 M package.json
?? .env.example
?? db/
?? scripts/migrate-identity.mjs
?? src/__tests__/stage-3-2-auth.test.ts
?? src/app/api/auth/
?? src/app/auth/
?? src/lib/auth/
?? src/middleware.ts
```

## 2. Change Summary Against Baseline `559b8bd`

```text
 docs/ARCHITECTURE.md                    |  18 ++---
 docs/CHANGELOG.md                       |  13 +++-
 docs/DECISION_LOG.md                    |   3 +-
 docs/ROADMAP.md                         |  23 +++----
 docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md |   4 +-
 package-lock.json                       | 115 +++++++++++++++++++++++++++++++-
 package.json                            |   7 +-
 7 files changed, 152 insertions(+), 31 deletions(-)
```

## 3. Complete Unified Diff of Tracked Changes (`git diff 559b8bd`, excluding bulk `package-lock.json` — see Section 6)

```diff
diff --git a/docs/ARCHITECTURE.md b/docs/ARCHITECTURE.md
index b18ba2d..75e1584 100644
--- a/docs/ARCHITECTURE.md
+++ b/docs/ARCHITECTURE.md
@@ -54,12 +54,12 @@ flowchart TD
 - **Optional `accountId` persistence scoping** exists in `src/lib/persistence.ts` (with fail-closed validation on invalid explicit IDs), **but is not yet wired to authenticated user accounts**.
 - **Personal household data remains strictly browser-local** (`localStorage`, separated only by `normal` vs `demo` mode).
 
-### Approved Future Design *(Phase 3 — Approved Direction, Not Implemented)*
-Full technical specification lives in [STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md) (**Stage 3.1.1 TiDB correction complete — pending final owner approval; implementation has not started**).
-- **Authentication:** Google OAuth 2.0 Authorization Code + PKCE (`S256`) with **credentials obtained by owner (not yet configured in source/Vercel)**. Random `state`, `nonce`, and PKCE `code_verifier` are stored **server-side in Upstash Redis** (max 10-min TTL, single-use atomic consume, never in a readable signed cookie or TiDB), paired with server-side JWKS ID token verification (`iss`, `aud`, `exp`, `nonce`, `email_verified === true`). No fake/simulated auth substitutes.
-- **Minimal central identity registry (selected provider — NOT yet migrated):** **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)**, instance `sangini-identity`, existing database `sangini_identity`, region Singapore (`ap-southeast-1`). *(Supersedes Stage 3.1 Neon/PostgreSQL recommendation.)* Contains **only** two tables: `accounts` (CSPRNG IDs, `UNIQUE(google_sub)`, `UNIQUE(mobile_normalized)` allowing multiple `NULL`s, `DATETIME(3)` UTC, `mobile_verified_at = NULL` until OTP exists) and `auth_sessions` (SHA-256 `token_hash`, `ON DELETE CASCADE`, standard composite index, throttled `last_seen_at`). Note: TiDB v8.5 defaults `tidb_enable_check_constraint = OFF`, so server-side validation enforces all domain invariants independently. Zero household data stored in TiDB.
-- **Upstash Redis role:** Remains strictly for rate limiting, quota reservations, and ephemeral OAuth handshake state — **not** the identity database.
-- **Sessions, `pending_mobile` restriction & security:** Server-managed revocable opaque tokens in `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookies; `pending_mobile` sessions allowed **only** for mobile registration, registration status, and logout; `disabled` accounts rejected and never reactivated via mobile registration; `Origin` CSRF checks; rate limiting + generic `409` responses mitigate automated probing; client-provided `accountId` never trusted; 4-digit PIN lock never reused as authentication.
-- **Hard release gate (Stage 3.2 → 3.4):** Ordinary users must **not** access household features until Stage 3.4 local account isolation wires all 7 personal `STORAGE_KEYS` (`sangini_acct_<accountId>_<normalKey>`); never expose unscoped pre-auth data to an authenticated account.
-- **Onboarding order:** Authentication & mandatory unique mobile registration → existing **Option 3 Hybrid Onboarding** (`src/lib/onboarding.ts`, `src/app/page.tsx`) with optional Google-prefilled editable Name → `/home` + live 3-step `InteractiveMiniTour`.
-- **Account-scoped local persistence:** Logout/switching locks the previous workspace without deleting local data; returning on the same device restores it; new devices start empty; offline access must not bypass authentication. No cloud household-data sync in Phase 3.
+### Stage 3.2 Authentication & Identity Infrastructure *(Implemented — Release-Gated on Stage 3.4)*
+Full technical specification lives in [STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md).
+- **Implemented in Stage 3.2 (`src/lib/auth/*`, `src/app/api/auth/*`, `src/app/auth/page.tsx`, `src/middleware.ts`, `db/migrations/001_stage_3_2_identity_registry.sql`, `scripts/migrate-identity.mjs`):**
+  - **TiDB Cloud Starter (`v8.5.3`, MySQL Compatible) TLS connector (`mysql2/promise`)** + safe migration SQL & verifier runner (`npm run db:migrate:identity`, `npm run db:verify:identity`) for exactly two tables (`accounts`, `auth_sessions`). *Live migration has not yet been executed.*
+  - **Google OAuth 2.0 Authorization Code + PKCE (`S256`)** via `GET /api/auth/google/start` & `GET /api/auth/google/callback`; ephemeral `state`, `nonce`, and `code_verifier` stored server-side in Upstash Redis (10-min TTL, atomic single-use Lua `GET`+`DEL`), JWKS ID token verification via `jose` (`iss`, `aud`, `exp`, `nonce`, `email_verified === true`, `sub`).
+  - **Account resolution (`src/lib/auth/accounts.ts`):** lookup by `google_sub` → explicit `UPDATE` if found → normal `INSERT` (`pending_mobile`, CSPRNG ID, `mobile_normalized = NULL`) → explicit TiDB error `1062` race handling (zero `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE`).
+  - **Server-managed opaque sessions (`src/lib/auth/sessions.ts`):** SHA-256 `token_hash` only, 30-day sliding / 90-day max lifetime, 15-min throttled `last_seen_at`, `HttpOnly` / `SameSite=Lax` / `Secure` (prod) cookies, CSRF `Origin` validation, `GET /api/auth/me`, and `POST /api/auth/logout`.
+  - **Hard Stage 3.2 → Stage 3.4 release gate (`src/lib/auth/accessGate.ts`, `src/middleware.ts`):** Any authenticated session cookie (`pending_mobile` or `active`) targeting household routes is redirected `307` to `/auth?gate=stage_3_4` — zero unscoped local household data exposed.
+- **Not yet implemented (Stages 3.3–3.4):** Mobile registration completion, Option 3 onboarding integration after activation, OTP verification (future phase), account-scoped `localStorage` wiring across all 7 personal `STORAGE_KEYS`, and cloud household-data sync (out of scope for Phase 3).
diff --git a/docs/CHANGELOG.md b/docs/CHANGELOG.md
index b950298..ed7c078 100644
--- a/docs/CHANGELOG.md
+++ b/docs/CHANGELOG.md
@@ -4,7 +4,18 @@ All dates and commit references below are verified from `git log` in `G:\Project
 
 ---
 
-## Stage 3.1.1 — TiDB Architecture Correction & Security Finalisation — 2026-12-25 *(documentation only; pending owner review)*
+## Stage 3.2 — Google Authentication & Identity Infrastructure — 2026-12-25 *(uncommitted on top of `559b8bd`)*
+- **Summary:** Implemented server-side Google OAuth 2.0 (`S256` PKCE), TiDB Cloud Starter `v8.5.3` connectivity (`mysql2/promise`), version-controlled schema migration & verifier, Upstash Redis single-use OAuth state store, `jose` JWKS verification, opaque revocable SHA-256 sessions, minimal `/auth` page, `.env.example`, and a hard Edge `src/middleware.ts` gate blocking household routes until Stage 3.4. **Mobile registration (Stage 3.3), OTP (future), and local account isolation (Stage 3.4) are NOT implemented.**
+- **Added:**
+  - `db/migrations/001_stage_3_2_identity_registry.sql` & `scripts/migrate-identity.mjs` — Exact `accounts` + `auth_sessions` DDL (no household data, no `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE`) and safe runner/verifier (`npm run db:migrate:identity`, `npm run db:verify:identity`).
+  - `src/lib/auth/` — `env.ts`, `crypto.ts`, `db.ts`, `schema.ts`, `oauthRedis.ts`, `googleOidc.ts`, `accounts.ts`, `sessions.ts`, `accessGate.ts`.
+  - `src/app/api/auth/` — `google/start/route.ts`, `google/callback/route.ts`, `me/route.ts`, `logout/route.ts`.
+  - `src/middleware.ts` & `src/app/auth/page.tsx` — Minimal Google Sign-In / pending-registration / Stage 3.4 gate UI and Edge middleware redirecting authenticated session cookies away from household routes.
+  - `.env.example` (placeholders only) & `src/__tests__/stage-3-2-auth.test.ts` (16 tests covering DB schema/errors/`1062` race, PKCE S256 RFC 7636 vector, Redis atomic consume/replay/expiry, cryptographic ID token verification via local JWKS, sessions/revocation/throttling/CSRF, and hard release gate).
+- **Modified:** `package.json` / `package-lock.json` (added `mysql2`, `jose`; scripts `test:auth`, `db:migrate:identity`, `db:verify:identity`) and `docs/`.
+- **Verification:** `npm run test` (17 files, 136/136 passed), `npm run test:migration` (23/23), `npm run test:security` (14/14), clean `npm run build` (23/23 static build entries + Edge `Middleware` `34.5 kB`, exit `0`). Live TiDB migration & Vercel env var setup remain pending owner execution.
+
+## Stage 3.1.1 — TiDB Architecture Correction & Security Finalisation — 2026-12-25 (`559b8bd`)
 - **Summary:** Updated Stage 3.1 architecture from Neon/PostgreSQL to the owner-selected **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)** identity database (`sangini-identity` / `sangini_identity`, Singapore `ap-southeast-1`), finalised Upstash Redis PKCE/state/nonce security, and recorded that Google OAuth 2.0 credentials have been obtained (not configured). Zero application code, tables, dependencies, or credentials changed.
 - **Updated (`docs/` only):**
   - `docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md` — Rewrote schema in verified TiDB v8.5.3 MySQL syntax (`VARCHAR`/`CHAR`, `DATETIME(3)` UTC, `UNIQUE` allowing multiple `NULL`s, GA foreign keys with `ON DELETE CASCADE`, standard composite index instead of partial index, explicit `tidb_enable_check_constraint = OFF` caveat requiring server-side validation, lookup by `google_sub` + normal `INSERT` + explicit error `1062` handling instead of blanket `INSERT IGNORE`/`ON DUPLICATE KEY UPDATE`, conditional atomic mobile `UPDATE`); kept PKCE `code_verifier`/`state`/`nonce` strictly server-side in Upstash Redis (10-min TTL, atomic single-use consume); restricted `pending_mobile` sessions; enforced state-aware registration (`disabled` never reactivated); enforced Stage 3.2 → Stage 3.4 release gate covering all 7 unscoped personal keys; recorded Google OAuth creds obtained (outside Git).
diff --git a/docs/DECISION_LOG.md b/docs/DECISION_LOG.md
index 1922b2c..6fcae79 100644
--- a/docs/DECISION_LOG.md
+++ b/docs/DECISION_LOG.md
@@ -28,4 +28,5 @@
 | ADR-024 | 2026-12-24 *(Stage 3.1 recommendation; pending owner approval)* | Minimal SQL identity registry (`accounts` + hashed `auth_sessions`) with server-managed revocable cookies & PKCE OAuth | Stateless cookies cannot be revoked on logout/compromise; registry must stay free of household data | Enforce `UNIQUE(google_sub)`, `UNIQUE(mobile_normalized)`, `CHECK` constraints, SHA-256 token hashing, `HttpOnly`/`SameSite=Lax`/`Secure` cookies, CSRF `Origin` checks, and Redis auth throttling | Full design in `docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md`; PIN lock never reused as auth; client-provided `accountId` never trusted | Pending Approval |
 | ADR-025 | 2026-12-24 *(Stage 3.1 recommendation; pending owner approval)* | Recommend **Neon Serverless PostgreSQL** as identity database; reject Upstash Redis as identity DB | Redis lacks relational multi-column `UNIQUE`, `CHECK`, FK, and SQL migration invariants; Supabase bundles unused Auth/Storage and pauses free-tier projects | Minimal pure-Postgres registry with native constraints, serverless Vercel fit, and zero vendor lock-in | Upstash Redis remains strictly for rate limiting and ephemeral TTL keys. **Superseded by ADR-027** | Superseded by ADR-027 |
 | ADR-026 | 2026-12-24 *(Stage 3.1.1 security correction; pending owner approval)* | Server-side Redis PKCE/state/nonce (not signed cookie), restricted `pending_mobile` sessions, state-aware mobile updates, official Neon Free limits, and Stage 3.2→3.4 release gate | HMAC signs integrity only (not confidentiality); `pending_mobile` sessions must not access workspace; auth must not deploy over unscoped shared `localStorage`; earlier Neon storage estimate was outdated | Close OAuth verifier exposure, privilege escalation, premature deployment leak, and inaccurate provider sizing | Updates `docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md`: atomic single-use Redis OAuth state (10-min TTL), CSPRNG account IDs, throttled `last_seen_at`, all 7 unscoped legacy keys covered, and `disabled` accounts blocked from reactivation | Superseded in DB choice by ADR-027 |
-| ADR-027 | 2026-12-25 *(owner decision; schema pending final review)* | Select **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)** as identity database (`sangini-identity` / `sangini_identity`, `ap-southeast-1`); record Google OAuth 2.0 credentials as obtained (not configured) | Owner created TiDB Cloud Starter database and obtained Google OAuth 2.0 credentials; Postgres/Neon syntax is incompatible with TiDB MySQL engine | Align schema strictly with verified TiDB v8.5.3 behaviour (`DATETIME(3)` UTC, lookup by `google_sub` + normal `INSERT` + explicit `ER_DUP_ENTRY` `1062` handling instead of blanket `INSERT IGNORE`/`ON DUPLICATE KEY UPDATE`, conditional atomic mobile `UPDATE`, no partial indexes, server-enforced `CHECK` invariants since `tidb_enable_check_constraint` defaults `OFF`, GA FK `ON DELETE CASCADE`) while keeping Upstash Redis strictly for rate limits & ephemeral OAuth state | Supersedes Neon/PostgreSQL choice in `ADR-025`. Zero tables created and zero code changed in Stage 3.1.1; Stage 3.2 remains blocked pending owner approval of Stage 3.1.1 | Selected (Impl Pending) |
+| ADR-027 | 2026-12-25 *(owner decision; approved `559b8bd`)* | Select **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)** as identity database (`sangini-identity` / `sangini_identity`, `ap-southeast-1`); record Google OAuth 2.0 credentials as obtained (not configured) | Owner created TiDB Cloud Starter database and obtained Google OAuth 2.0 credentials; Postgres/Neon syntax is incompatible with TiDB MySQL engine | Align schema strictly with verified TiDB v8.5.3 behaviour (`DATETIME(3)` UTC, lookup by `google_sub` + normal `INSERT` + explicit `ER_DUP_ENTRY` `1062` handling instead of blanket `INSERT IGNORE`/`ON DUPLICATE KEY UPDATE`, conditional atomic mobile `UPDATE`, no partial indexes, server-enforced `CHECK` invariants since `tidb_enable_check_constraint` defaults `OFF`, GA FK `ON DELETE CASCADE`) while keeping Upstash Redis strictly for rate limits & ephemeral OAuth state | Supersedes Neon/PostgreSQL choice in `ADR-025`. Approved as Stage 3.1.1 baseline for Stage 3.2 | Approved |
+| ADR-028 | 2026-12-25 *(Stage 3.2 implemented; uncommitted)* | Implement Google OAuth PKCE `S256` + TiDB (`mysql2/promise`) + `jose` JWKS + Edge `src/middleware.ts` Stage 3.4 release gate | Stage 3.2 requires real identity infrastructure without prematurely exposing shared unscoped `localStorage` | Keep auth driver lean (no heavy ORM for 2 tables), keep cookies/Edge middleware strictly Node-free (`accessGate.ts` holds cookie constants), store only SHA-256 session hashes, and fail-close every household route whenever a session cookie is present until Stage 3.4 | Mobile registration (Stage 3.3), OTP (future), and local `accountId` isolation (Stage 3.4) remain pending. Existing prototype & Demo Mode remain unaffected without a session cookie | Active |
diff --git a/docs/ROADMAP.md b/docs/ROADMAP.md
index d4345df..d48e6e9 100644
--- a/docs/ROADMAP.md
+++ b/docs/ROADMAP.md
@@ -30,22 +30,15 @@
 **Status: Approved Product Direction — Not Implemented (Detailed Technical Design & Identity DB Provider Pending)**
 
 #### Stage 3.1 — Identity Registry & Authentication Architecture
-**Status: Stage 3.1.1 TiDB Architecture Corrected — Pending Final Owner Approval (Not Implemented)**
-- Technical specification finalised for **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)** in [STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md) (instance `sangini-identity`, existing DB `sangini_identity`, Singapore `ap-southeast-1`; Neon/PostgreSQL recommendation superseded).
-- Defines minimal MySQL-compatible schema (`accounts` + `auth_sessions`, zero household data, CSPRNG IDs, `DATETIME(3)` UTC, `ER_DUP_ENTRY` conflict handling, standard composite index, server-enforced `CHECK` invariants since TiDB v8.5 defaults `tidb_enable_check_constraint = OFF`), Upstash Redis server-side PKCE/state/nonce (10-min TTL, atomic single-use consume), restricted `pending_mobile` sessions, state-aware mobile registration (`disabled` never reactivated), and Stage 3.2 → Stage 3.4 release gate covering all 7 personal `STORAGE_KEYS`.
-- **Google OAuth 2.0 credentials:** Obtained by project owner (**not configured** in code/Vercel; values remain outside Git).
-- **Stage 3.2 remains blocked** until Stage 3.1.1 is explicitly reviewed and approved. **Do not expose authenticated household workspace before Stage 3.4 isolation is complete.**
+**Status: Approved (`559b8bd`)**
+- Technical specification finalised for **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)** in [STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md).
 
-#### Stage 3.2 — Authentication & Registration
-- Intended authentication: **Google OAuth sign-in** (Google OAuth 2.0 credentials **obtained by owner**, not yet configured in source code or Vercel; actual values remain outside Git).
-- Do **not** implement fake Google login or simulate successful authentication; if credentials are unavailable, retain only a clearly labelled non-production placeholder or disabled authentication entry point without creating insecure substitute accounts.
-- After successful Google authentication, check whether the identity already has a Sangini account.
-- For new or incomplete registrations, require a mobile number immediately (Google supplies the email identity — do not ask for email separately).
-- Normalize Indian mobile numbers consistently and enforce global uniqueness at the database level.
-- On conflict (number already linked to another account), show a safe conflict message without disclosing that account's information.
-- Make registration retry-safe and resumable.
-- **OTP verification is explicitly deferred** to a future phase; never label the mobile number as verified until OTP exists.
-- Avoid insecure self-service mobile number changes until a verified change flow exists.
+#### Stage 3.2 — Google Authentication & Identity Infrastructure
+**Status: Implemented (Uncommitted — Release-Gated on Stage 3.4; Live Migration & Env Setup Pending Owner)**
+- Implemented TiDB TLS pool (`mysql2/promise`), migration SQL (`db/migrations/001_stage_3_2_identity_registry.sql`) & safe verifier/runner (`scripts/migrate-identity.mjs`), Google OAuth PKCE `S256` routes (`/api/auth/google/start`, `/api/auth/google/callback`), Upstash Redis single-use OAuth state store, `jose` JWKS verification, explicit `1062` account resolution, revocable SHA-256 sessions (`/api/auth/me`, `/api/auth/logout`), minimal `/auth` screen, and Edge `src/middleware.ts` hard gate blocking household routes for authenticated sessions until Stage 3.4.
+- **OAuth redirect URIs:** `http://localhost:3000/api/auth/google/callback` (local) and `https://sangini-app.vercel.app/api/auth/google/callback` (prod).
+- **Not implemented in Stage 3.2:** Mobile registration completion (Stage 3.3), OTP verification (future phase), Option 3 onboarding post-activation (Stage 3.3), local `accountId` isolation (Stage 3.4), live TiDB migration execution, and Vercel env var entry.
+- **Hard Gate:** Both `pending_mobile` and `active` authenticated accounts stay blocked from `/home`, `/hisab`, `/rasoi`, `/staff`, `/earning`, `/chat`, `/organizer`, `/hunar`, etc. until Stage 3.4 is implemented, tested, and approved.
 
 #### Stage 3.3 — Preserve and Integrate Hybrid Onboarding (Option 3)
 Authentication must precede the existing first-time user onboarding. After successful account activation, retain the approved Option 3 flow (matching `src/lib/onboarding.ts` and `src/app/page.tsx`):
diff --git a/docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md b/docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md
index cb2002a..2351350 100644
--- a/docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md
+++ b/docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md
@@ -1,8 +1,8 @@
 # Sangini — Stage 3.1.1: Identity Registry & Authentication Architecture (TiDB)
 
-> **Status:** Architecture Corrected for TiDB Cloud Starter (`v8.5.3`, MySQL Compatible) — **Pending Final Product-Owner Review & Approval**
+> **Status:** Approved Baseline (`559b8bd`) — **Stage 3.2 Infrastructure Implemented (Release-Gated on Stage 3.4)**
 >
-> **Implementation Status:** **Not Started** (zero OAuth routes, zero DB tables, zero dependencies, zero credentials configured, zero application source code changes)
+> **Implementation Status:** **Stage 3.2 complete in working tree** (`src/lib/auth/*`, `src/app/api/auth/*`, `src/app/auth/page.tsx`, `src/middleware.ts`, `db/migrations/001_stage_3_2_identity_registry.sql`, `scripts/migrate-identity.mjs`). Live TiDB migration & env vars are not yet applied. **Mobile registration (Stage 3.3), OTP (future), and local account isolation (Stage 3.4) are NOT implemented.**
 >
 > **Repository:** `panchamiahemal/sangini-app` (`main`, baseline Stage 3.1 commit `a634c98`)
 >
diff --git a/package.json b/package.json
index 2c8877e..8947647 100644
--- a/package.json
+++ b/package.json
@@ -10,10 +10,15 @@
     "test": "vitest run",
     "test:migration": "vitest run src/__tests__/legacy-migration.test.ts src/__tests__/migration-failure-recovery.test.ts",
     "test:security": "vitest run src/__tests__/security-validation.test.ts src/__tests__/organize-route-security.test.ts src/__tests__/vip-rate-limit.test.ts",
-    "test:redis": "vitest run --config vitest.redis.config.ts"
+    "test:auth": "vitest run src/__tests__/stage-3-2-auth.test.ts",
+    "test:redis": "vitest run --config vitest.redis.config.ts",
+    "db:migrate:identity": "node scripts/migrate-identity.mjs",
+    "db:verify:identity": "node scripts/migrate-identity.mjs --verify-only"
   },
   "dependencies": {
+    "jose": "^6.3.1",
     "lucide-react": "^0.468.0",
+    "mysql2": "^3.27.0",
     "next": "^15.1.6",
     "react": "^19.0.0",
     "react-dom": "^19.0.0"
```

## 4 & 5. Complete Contents of All Newly Created / Untracked Files

List of untracked non-ignored files (`git ls-files --others --exclude-standard`):
- `.env.example`
- `db/migrations/001_stage_3_2_identity_registry.sql`
- `scripts/migrate-identity.mjs`
- `src/__tests__/stage-3-2-auth.test.ts`
- `src/app/api/auth/google/callback/route.ts`
- `src/app/api/auth/google/start/route.ts`
- `src/app/api/auth/logout/route.ts`
- `src/app/api/auth/me/route.ts`
- `src/app/auth/page.tsx`
- `src/lib/auth/accessGate.ts`
- `src/lib/auth/accounts.ts`
- `src/lib/auth/crypto.ts`
- `src/lib/auth/db.ts`
- `src/lib/auth/env.ts`
- `src/lib/auth/googleOidc.ts`
- `src/lib/auth/oauthRedis.ts`
- `src/lib/auth/schema.ts`
- `src/lib/auth/sessions.ts`
- `src/middleware.ts`

### File: `.env.example`

````dotenv
# Sangini — Environment Variable Template (SAFE PLACEHOLDERS ONLY)
# Copy values into `.env.local` (local dev) and Vercel Environment Variables (production).
# NEVER commit `.env.local`, `client_secret.json`, or any real secrets to Git!

# ------------------------------------------------------------------------------
# Stage 3.2 — Google OAuth 2.0 & TiDB Identity Registry (server-only!)
# ------------------------------------------------------------------------------
# TiDB Cloud Starter (MySQL Compatible, v8.5.3) TLS connection URL for existing DB `sangini_identity`
DATABASE_URL=mysql://USERNAME:PASSWORD@HOST:4000/sangini_identity?ssl=%7B%22rejectUnauthorized%22%3Atrue%7D

# Google OAuth 2.0 Web Client credentials (from Google Cloud Console; NEVER prefix with NEXT_PUBLIC_)
GOOGLE_CLIENT_ID=your-google-oauth-web-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret

# Exact application origin (used for OAuth redirect URI & CSRF Origin checks)
# Local: http://localhost:3000 | Production: https://sangini-app.vercel.app
APP_ORIGIN=http://localhost:3000

# Server-only random secret (min 32 bytes) used to sign the short-lived OAuth browser-binding cookie
# Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
AUTH_COOKIE_SECRET=replace-with-at-least-32-random-bytes

# ------------------------------------------------------------------------------
# Existing Services (Unchanged)
# ------------------------------------------------------------------------------
# Upstash Redis REST (rate limiting, quotas & ephemeral OAuth state — NOT the identity DB)
UPSTASH_REDIS_REST_URL=https://your-redis-instance.upstash.io
UPSTASH_REDIS_REST_TOKEN=your-upstash-redis-rest-token

# Room Organizer AI vision/image generation (optional)
GEMINI_API_KEY=your-gemini-api-key

# Founder VIP passcode for unlimited Organizer scans (separate from user Google OAuth!)
FOUNDER_VIP_CODE=replace-with-min-6-char-vip-code
VIP_SESSION_SECRET=replace-with-min-16-char-vip-signing-secret
````

### File: `db/migrations/001_stage_3_2_identity_registry.sql`

````sql
-- Sangini Stage 3.2 — Identity Registry Schema (TiDB Cloud Starter v8.5.3, MySQL Compatible)
-- Target EXISTING database: sangini_identity (do NOT create a new database).
-- Exactly TWO approved tables: `accounts` and `auth_sessions`.
-- ZERO household data (expenses, vendors, staff, family, preferences, Hunar, chat, PIN) may ever be stored here.

CREATE TABLE accounts (
  id                  VARCHAR(64)  NOT NULL,
  google_sub          VARCHAR(255) NOT NULL,
  google_email        VARCHAR(320) NOT NULL,
  mobile_normalized   VARCHAR(16)  NULL,
  mobile_verified_at  DATETIME(3)  NULL,
  registration_status VARCHAR(20)  NOT NULL DEFAULT 'pending_mobile',
  created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  last_login_at       DATETIME(3)  NULL,

  PRIMARY KEY (id),
  UNIQUE KEY uk_accounts_google_sub (google_sub),
  UNIQUE KEY uk_accounts_mobile_normalized (mobile_normalized),

  -- Defence-in-depth CHECK constraints (NOTE: TiDB v8.5 defaults tidb_enable_check_constraint = OFF;
  -- server-side application code MUST enforce all three rules independently.)
  CONSTRAINT chk_accounts_status
    CHECK (registration_status IN ('pending_mobile', 'active', 'disabled')),
  CONSTRAINT chk_accounts_active_requires_mobile
    CHECK (registration_status <> 'active' OR mobile_normalized IS NOT NULL),
  CONSTRAINT chk_accounts_mobile_e164_in
    CHECK (mobile_normalized IS NULL OR REGEXP_LIKE(mobile_normalized, '^\\+91[6-9][0-9]{9}$'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE auth_sessions (
  id           VARCHAR(64) NOT NULL,
  token_hash   CHAR(64)    NOT NULL,
  account_id   VARCHAR(64) NOT NULL,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at   DATETIME(3) NOT NULL,
  last_seen_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revoked_at   DATETIME(3) NULL,

  PRIMARY KEY (id),
  UNIQUE KEY uk_auth_sessions_token_hash (token_hash),
  INDEX idx_auth_sessions_account_active (account_id, revoked_at, expires_at),
  INDEX idx_auth_sessions_expires_at (expires_at),

  CONSTRAINT fk_auth_sessions_account
    FOREIGN KEY (account_id) REFERENCES accounts(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
````

### File: `scripts/migrate-identity.mjs`

````javascript
#!/usr/bin/env node
/**
 * Safe Stage 3.2 TiDB Identity Registry migration & live-schema verifier.
 *
 * Usage:
 *   npm run db:migrate:identity   # creates tables ONLY if neither exists, then verifies schema
 *   npm run db:verify:identity    # read-only verification of live tables, columns, indexes, FKs
 *
 * Safety rules:
 *  - NEVER drops or recreates existing tables.
 *  - NEVER deletes or modifies existing rows.
 *  - Refuses partial migrations (only 1 of 2 tables present).
 *  - NEVER prints DATABASE_URL, passwords, or row contents.
 */
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

const VERIFY_ONLY = process.argv.includes("--verify-only");
const APPROVED_TABLES = ["accounts", "auth_sessions"];

function assertDatabaseUrl() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("ERROR: DATABASE_URL environment variable is not set.");
    process.exit(1);
  }
  return url;
}

function splitSqlStatements(sql) {
  return sql
    .split(";")
    .map((chunk) =>
      chunk
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim()
    )
    .filter(Boolean);
}

async function fetchSnapshot(conn) {
  const [tableRows] = await conn.query("SHOW TABLES");
  const existingTables = tableRows.map((r) => String(Object.values(r)[0]));

  const [dbRows] = await conn.query("SELECT DATABASE() AS dbName");
  const dbName = dbRows[0]?.dbName;
  if (!dbName) {
    throw new Error("Connection has no selected database.");
  }

  const [columns] = await conn.query(
    `SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
       FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?)`,
    [dbName, ...APPROVED_TABLES]
  );

  const [indexes] = await conn.query(
    `SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME
       FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?)`,
    [dbName, ...APPROVED_TABLES]
  );

  const [foreignKeys] = await conn.query(
    `SELECT k.TABLE_NAME, k.CONSTRAINT_NAME, k.COLUMN_NAME,
            k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME, rc.DELETE_RULE
       FROM information_schema.KEY_COLUMN_USAGE k
       JOIN information_schema.REFERENTIAL_CONSTRAINTS rc
         ON k.CONSTRAINT_SCHEMA = rc.CONSTRAINT_SCHEMA
        AND k.CONSTRAINT_NAME = rc.CONSTRAINT_NAME
        AND k.TABLE_NAME = rc.TABLE_NAME
      WHERE k.TABLE_SCHEMA = ?
        AND k.REFERENCED_TABLE_NAME IS NOT NULL
        AND k.TABLE_NAME IN (?, ?)`,
    [dbName, ...APPROVED_TABLES]
  );

  const [checkVar] = await conn.query(
    "SHOW VARIABLES LIKE 'tidb_enable_check_constraint'"
  );
  const [fkVar] = await conn.query(
    "SHOW VARIABLES LIKE 'foreign_key_checks'"
  );

  return {
    dbName,
    existingTables,
    columns,
    indexes,
    foreignKeys,
    checkConstraintVar: checkVar[0]?.Value ?? "unknown",
    foreignKeyChecksVar: fkVar[0]?.Value ?? "unknown",
  };
}

function verifySnapshot(snapshot) {
  const expected = {
    accounts: {
      columns: {
        id: ["varchar(64)", false],
        google_sub: ["varchar(255)", false],
        google_email: ["varchar(320)", false],
        mobile_normalized: ["varchar(16)", true],
        mobile_verified_at: ["datetime(3)", true],
        registration_status: ["varchar(20)", false],
        created_at: ["datetime(3)", false],
        updated_at: ["datetime(3)", false],
        last_login_at: ["datetime(3)", true],
      },
      indexes: {
        PRIMARY: [true, ["id"]],
        uk_accounts_google_sub: [true, ["google_sub"]],
        uk_accounts_mobile_normalized: [true, ["mobile_normalized"]],
      },
    },
    auth_sessions: {
      columns: {
        id: ["varchar(64)", false],
        token_hash: ["char(64)", false],
        account_id: ["varchar(64)", false],
        created_at: ["datetime(3)", false],
        expires_at: ["datetime(3)", false],
        last_seen_at: ["datetime(3)", false],
        revoked_at: ["datetime(3)", true],
      },
      indexes: {
        PRIMARY: [true, ["id"]],
        uk_auth_sessions_token_hash: [true, ["token_hash"]],
        idx_auth_sessions_account_active: [false, ["account_id", "revoked_at", "expires_at"]],
        idx_auth_sessions_expires_at: [false, ["expires_at"]],
      },
    },
  };

  const errors = [];
  const lowerTables = new Set(snapshot.existingTables.map((t) => t.toLowerCase()));

  for (const table of APPROVED_TABLES) {
    if (!lowerTables.has(table)) {
      errors.push(`Missing table: ${table}`);
      continue;
    }
    const spec = expected[table];
    const tCols = snapshot.columns.filter((c) => c.TABLE_NAME.toLowerCase() === table);
    const colMap = new Map(tCols.map((c) => [c.COLUMN_NAME.toLowerCase(), c]));
    for (const col of tCols) {
      if (!spec.columns[col.COLUMN_NAME.toLowerCase()]) {
        errors.push(`Unexpected column: ${table}.${col.COLUMN_NAME}`);
      }
    }
    for (const [name, [typePrefix, nullable]] of Object.entries(spec.columns)) {
      const actual = colMap.get(name);
      if (!actual) {
        errors.push(`Missing column: ${table}.${name}`);
        continue;
      }
      if (!actual.COLUMN_TYPE.toLowerCase().startsWith(typePrefix)) {
        errors.push(`Type mismatch on ${table}.${name}: expected ${typePrefix}, got ${actual.COLUMN_TYPE}`);
      }
      if ((actual.IS_NULLABLE === "YES") !== nullable) {
        errors.push(`Nullability mismatch on ${table}.${name}`);
      }
    }

    const idxMap = new Map();
    for (const row of snapshot.indexes) {
      if (row.TABLE_NAME.toLowerCase() !== table) continue;
      const cur = idxMap.get(row.INDEX_NAME) || { unique: Number(row.NON_UNIQUE) === 0, cols: [] };
      cur.cols.push({ seq: Number(row.SEQ_IN_INDEX), name: row.COLUMN_NAME.toLowerCase() });
      idxMap.set(row.INDEX_NAME, cur);
    }
    for (const [idxName, [unique, cols]] of Object.entries(spec.indexes)) {
      const actual = idxMap.get(idxName);
      if (!actual) {
        errors.push(`Missing index: ${table}.${idxName}`);
        continue;
      }
      if (actual.unique !== unique) {
        errors.push(`Uniqueness mismatch on ${table}.${idxName}`);
      }
      const actualCols = actual.cols.sort((a, b) => a.seq - b.seq).map((c) => c.name);
      if (actualCols.join(",") !== cols.join(",")) {
        errors.push(`Column list mismatch on ${table}.${idxName}: got (${actualCols.join(",")})`);
      }
    }
  }

  const fkOk = snapshot.foreignKeys.some(
    (fk) =>
      fk.TABLE_NAME.toLowerCase() === "auth_sessions" &&
      fk.COLUMN_NAME.toLowerCase() === "account_id" &&
      fk.REFERENCED_TABLE_NAME.toLowerCase() === "accounts" &&
      fk.REFERENCED_COLUMN_NAME.toLowerCase() === "id" &&
      String(fk.DELETE_RULE).toUpperCase() === "CASCADE"
  );
  if (!fkOk) {
    errors.push("Missing FK: auth_sessions.account_id -> accounts.id ON DELETE CASCADE");
  }

  return errors;
}

async function main() {
  const url = assertDatabaseUrl();
  const conn = await mysql.createConnection({
    uri: url,
    ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true },
    connectTimeout: 8000,
  });

  try {
    await conn.query("SET time_zone = '+00:00'");
    const before = await fetchSnapshot(conn);
    const present = APPROVED_TABLES.filter((t) =>
      before.existingTables.map((x) => x.toLowerCase()).includes(t)
    );

    console.log(`Database: ${before.dbName}`);
    console.log(`tidb_enable_check_constraint: ${before.checkConstraintVar}`);
    console.log(`foreign_key_checks: ${before.foreignKeyChecksVar}`);

    if (present.length === 1) {
      console.error(`ERROR: Partial migration detected (found only: ${present.join(", ")}). Aborting safely.`);
      process.exit(1);
    }

    if (!VERIFY_ONLY && present.length === 0) {
      const sqlPath = path.join(
        process.cwd(),
        "db",
        "migrations",
        "001_stage_3_2_identity_registry.sql"
      );
      const ddl = fs.readFileSync(sqlPath, "utf8");
      const statements = splitSqlStatements(ddl);
      for (const stmt of statements) {
        await conn.query(stmt);
      }
      console.log(`Applied ${statements.length} DDL statement(s) from 001_stage_3_2_identity_registry.sql.`);
    } else if (!VERIFY_ONLY && present.length === APPROVED_TABLES.length) {
      console.log("Both tables already exist — skipping DDL (no drops or recreations).");
    }

    const after = await fetchSnapshot(conn);
    const errors = verifySnapshot(after);
    if (errors.length > 0) {
      console.error("Schema verification FAILED:");
      for (const err of errors) console.error(` - ${err}`);
      process.exit(1);
    }
    console.log("Schema verification PASSED (accounts + auth_sessions match approved Stage 3.2 spec).");
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("Migration script failed:", err?.code || err?.name || "UNKNOWN_ERROR");
  process.exit(1);
});
````

### File: `src/__tests__/stage-3-2-auth.test.ts`

````ts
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
  evaluateHouseholdRouteGate,
  HOUSEHOLD_ROUTE_PREFIXES,
} from "@/lib/auth/accessGate";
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
        if (urlStr.includes("/set/")) {
          const key = decodeURIComponent(urlStr.split("/set/")[1]);
          const body = JSON.parse(String(init?.body || "{}")) as { ex: number; value: string };
          expect(body.ex).toBeLessThanOrEqual(OAUTH_STATE_TTL_SECONDS);
          store.set(key, body.value);
          return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
        }
        if (urlStr.endsWith("/eval")) {
          const arr = JSON.parse(String(init?.body || "[]")) as string[];
          if (arr[0] === ATOMIC_CONSUME_STATE_LUA) {
            const key = arr[2];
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

describe("Stage 3.2 — Hard Release Gate & Access Restrictions", () => {
  it("blocks BOTH pending_mobile AND active accounts from household workspace before Stage 3.4", () => {
    expect(canAccessHouseholdWorkspace(null)).toBe(false);
    expect(canAccessHouseholdWorkspace("pending_mobile")).toBe(false);
    expect(canAccessHouseholdWorkspace("active")).toBe(false);
    expect(canAccessHouseholdWorkspace("disabled")).toBe(false);

    for (const prefix of HOUSEHOLD_ROUTE_PREFIXES) {
      expect(
        evaluateHouseholdRouteGate({ pathname: prefix, hasAuthSessionCookie: true })
      ).toEqual({ allow: false, redirectTo: "/auth?gate=stage_3_4" });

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
});
````

### File: `src/app/api/auth/google/callback/route.ts`

````ts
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
    return failRedirect(req.nextUrl.origin, "not_configured");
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
````

### File: `src/app/api/auth/google/start/route.ts`

````ts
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

export async function GET(req: NextRequest) {
  const status = getAuthConfigStatus();
  const config = getGoogleOAuthConfig();

  if (!config || !status.databaseConfigured || !status.redisConfigured) {
    return NextResponse.redirect(
      new URL("/auth?error=not_configured", req.nextUrl.origin)
    );
  }

  // Mitigate automated probing/flooding via existing Upstash Redis atomic limiter
  const ip = getTrustedClientIp(req.headers);
  const slot = await atomicReserveSlot(
    `sangini:rl:auth_start:${sha256Hex(ip).slice(0, 16)}`,
    AUTH_START_MAX_PER_WINDOW,
    AUTH_START_WINDOW_SECONDS
  );
  if (slot === null) {
    return NextResponse.redirect(
      new URL("/auth?error=service_unavailable", config.appOrigin)
    );
  }
  if (slot === -1) {
    return NextResponse.redirect(
      new URL("/auth?error=rate_limited", config.appOrigin)
    );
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
    return NextResponse.redirect(
      new URL("/auth?error=service_unavailable", config.appOrigin)
    );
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
````

### File: `src/app/api/auth/logout/route.ts`

````ts
import { NextResponse, type NextRequest } from "next/server";
import { getIdentityDb } from "@/lib/auth/db";
import { getAppOrigin, getDatabaseUrl } from "@/lib/auth/env";
import {
  clearSessionCookie,
  getSessionTokenFromRequest,
  revokeAuthSessionByToken,
  verifySameOriginCsrf,
} from "@/lib/auth/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const expectedOrigin = getAppOrigin() || req.nextUrl.origin;
  if (!verifySameOriginCsrf(req.headers, expectedOrigin)) {
    return NextResponse.json(
      { ok: false, error: "invalid_origin" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const rawToken = getSessionTokenFromRequest(req);
  if (rawToken && getDatabaseUrl()) {
    try {
      const db = getIdentityDb();
      await revokeAuthSessionByToken(db, rawToken);
    } catch {
      // Clear browser cookie even if transient DB error occurs
      const res = NextResponse.json(
        { ok: false, error: "revocation_pending" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
      clearSessionCookie(res);
      return res;
    }
  }

  const res = NextResponse.json(
    { ok: true, authenticated: false },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
  clearSessionCookie(res);
  return res;
}
````

### File: `src/app/api/auth/me/route.ts`

````ts
import { NextResponse, type NextRequest } from "next/server";
import { canAccessHouseholdWorkspace } from "@/lib/auth/accessGate";
import { getIdentityDb } from "@/lib/auth/db";
import { getAuthConfigStatus } from "@/lib/auth/env";
import {
  clearSessionCookie,
  getSessionTokenFromRequest,
  validateAuthSession,
} from "@/lib/auth/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const status = getAuthConfigStatus();
  const rawToken = getSessionTokenFromRequest(req);

  const noStoreHeaders = { "Cache-Control": "no-store" };

  if (!rawToken) {
    return NextResponse.json(
      {
        authenticated: false,
        authConfigured: status.oauthConfigured && status.databaseConfigured && status.redisConfigured,
        workspaceAccessEnabled: false,
      },
      { status: 200, headers: noStoreHeaders }
    );
  }

  if (!status.databaseConfigured) {
    return NextResponse.json(
      {
        authenticated: false,
        authConfigured: false,
        workspaceAccessEnabled: false,
        error: "service_unavailable",
      },
      { status: 503, headers: noStoreHeaders }
    );
  }

  try {
    const db = getIdentityDb();
    const validation = await validateAuthSession(db, rawToken);
    if (!validation.ok) {
      const res = NextResponse.json(
        {
          authenticated: false,
          authConfigured: status.oauthConfigured && status.redisConfigured,
          workspaceAccessEnabled: false,
        },
        {
          status: validation.reason === "account_disabled" ? 403 : 200,
          headers: noStoreHeaders,
        }
      );
      clearSessionCookie(res);
      return res;
    }

    const { session } = validation;
    return NextResponse.json(
      {
        authenticated: true,
        accountId: session.accountId,
        email: session.googleEmail,
        registrationStatus: session.registrationStatus,
        // Hard Stage 3.2 -> Stage 3.4 release gate: ALWAYS false until isolation is approved
        workspaceAccessEnabled: canAccessHouseholdWorkspace(
          session.registrationStatus
        ),
        releaseGate: "stage_3_4_required",
      },
      { status: 200, headers: noStoreHeaders }
    );
  } catch {
    return NextResponse.json(
      {
        authenticated: false,
        workspaceAccessEnabled: false,
        error: "service_unavailable",
      },
      { status: 503, headers: noStoreHeaders }
    );
  }
}
````

### File: `src/app/auth/page.tsx`

````tsx
"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LogOut, ShieldCheck, ShieldAlert, Loader2 } from "lucide-react";

interface AuthMeResponse {
  authenticated: boolean;
  authConfigured?: boolean;
  accountId?: string;
  email?: string;
  registrationStatus?: "pending_mobile" | "active";
  workspaceAccessEnabled: boolean;
  error?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  not_configured:
    "Google સાઇન-ઇન હજુ સેટઅપ થયું નથી. (Server environment variables pending.)",
  oauth_cancelled: "Google સાઇન-ઇન રદ કરવામાં આવ્યું.",
  invalid_callback: "સાઇન-ઇન લિંક માન્ય નથી. કૃપા કરીને ફરી પ્રયાસ કરો.",
  invalid_state: "સાઇન-ઇન સેશન સમાપ્ત થયું અથવા માન્ય નથી. ફરી પ્રયાસ કરો.",
  token_exchange_failed: "Google ચકાસણી પૂર્ણ ન થઈ શકી. ફરી પ્રયાસ કરો.",
  invalid_identity: "ચકાસાયેલ Google ઈમેલ મળ્યો નથી. ફરી પ્રયાસ કરો.",
  account_disabled: "આ ખાતું હાલમાં નિષ્ક્રિય છે.",
  rate_limited: "ઘણા પ્રયાસો થયા છે. થોડી વાર પછી ફરી પ્રયાસ કરો.",
  service_unavailable: "સેવા હાલમાં ઉપલબ્ધ નથી. થોડી વાર પછી ફરી પ્રયાસ કરો.",
};

function AuthPageContent() {
  const params = useSearchParams();
  const errorCode = params.get("error");
  const gateCode = params.get("gate");

  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<AuthMeResponse | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: AuthMeResponse) => {
        if (!cancelled) {
          setMe(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMe({
            authenticated: false,
            workspaceAccessEnabled: false,
            error: "service_unavailable",
          });
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = async () => {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) {
        setLogoutError("લોગઆઉટ પૂર્ણ થયું નથી. ફરી પ્રયાસ કરો.");
      }
      setMe({
        authenticated: false,
        authConfigured: me?.authConfigured,
        workspaceAccessEnabled: false,
      });
    } catch {
      setLogoutError("નેટવર્ક ભૂલ. ફરી પ્રયાસ કરો.");
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col justify-center bg-[#EFEAE2] px-5 py-10">
      <div className="space-y-4 rounded-[24px] border border-[#075E54]/15 bg-white p-6 shadow-card">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D9FDD3] text-[#075E54]">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <div>
            <h1 className="font-heading text-xl text-[#075E54]">
              સંગિની ખાતું
            </h1>
            <p className="text-xs text-on-surface-variant">
              Sangini Account (Stage 3.2 Infrastructure)
            </p>
          </div>
        </div>

        {(errorCode || logoutError || me?.error) && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[#BA1A1A]/30 bg-[#FFDAD6] p-3 text-xs font-medium text-[#93000A]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {logoutError ||
                (errorCode && ERROR_MESSAGES[errorCode]) ||
                ERROR_MESSAGES.service_unavailable}
            </span>
          </div>
        )}

        {gateCode === "stage_3_4" && (
          <div className="rounded-xl border border-[#FE932C]/40 bg-[#FFEDE3] p-3 text-xs leading-relaxed text-[#663500]">
            તમારા ખાતાનો વ્યક્તિગત ડેટા અલગ રાખવાની સુરક્ષા (Stage 3.4) પૂર્ણ થાય ત્યાં સુધી ઘરના ફીચર્સ બંધ રાખવામાં આવ્યા છે.
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-on-surface-variant">
            <Loader2 className="h-5 w-5 animate-spin text-[#075E54]" />
            <span>ચકાસી રહ્યા છીએ...</span>
          </div>
        ) : me?.authenticated ? (
          <div className="space-y-4">
            <div className="space-y-1.5 rounded-2xl bg-[#ECF2EE] p-4 text-xs text-on-surface">
              <p className="font-semibold text-[#075E54]">
                Google સાઇન-ઇન સફળ થયું
              </p>
              {me.email && (
                <p className="break-all text-on-surface-variant">
                  Email: <span className="font-medium text-on-surface">{me.email}</span>
                </p>
              )}
              <p className="text-on-surface-variant">
                Status:{" "}
                <span className="font-semibold text-[#663500]">
                  {me.registrationStatus === "pending_mobile"
                    ? "મોબાઈલ નંબર નોંધણી બાકી (Pending Mobile)"
                    : "સક્રિય — Stage 3.4 સુરક્ષા ગેટ બાકી"}
                </span>
              </p>
            </div>

            <p className="text-xs leading-relaxed text-on-surface-variant">
              {me.registrationStatus === "pending_mobile"
                ? "મોબાઈલ નંબર નોંધણી Stage 3.3 માં ઉમેરવામાં આવશે. OTP ચકાસણી ભવિષ્યના તબક્કામાં આવશે. હાલમાં કોઈ ઘરગથ્થુ ડેટા ખોલવામાં કે જોડવામાં આવ્યો નથી."
                : "તમારું ખાતું સક્રિય છે, પરંતુ Stage 3.4 (લોકલ એકાઉન્ટ આઇસોલેશન) મંજૂર ન થાય ત્યાં સુધી ઘરના ફીચર્સ બંધ રહેશે."}
            </p>

            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#075E54]/30 bg-white text-sm font-semibold text-[#075E54] transition active:scale-95 disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span>{loggingOut ? "લોગઆઉટ થાય છે..." : "લોગઆઉટ કરો"}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-on-surface-variant">
              તમારા Google ખાતાથી સુરક્ષિત રીતે સાઇન-ઇન કરો. તમારા ઘરનો બધો ડેટા ફક્ત તમારા ફોનમાં જ રહે છે.
            </p>

            {me?.authConfigured === false ? (
              <div className="rounded-xl border border-outline-variant bg-[#FAF9F6] p-3 text-center text-xs font-medium text-on-surface-variant">
                Google સાઇન-ઇન હજુ સર્વર પર કન્ફિગર થયું નથી. (Disabled until credentials are set.)
              </div>
            ) : (
              <a
                href="/api/auth/google/start"
                className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#075E54] px-4 text-sm font-semibold text-white transition active:scale-95"
              >
                Google થી સાઇન-ઇન કરો
              </a>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#EFEAE2]">
          <Loader2 className="h-6 w-6 animate-spin text-[#075E54]" />
        </main>
      }
    >
      <AuthPageContent />
    </Suspense>
  );
}
````

### File: `src/lib/auth/accessGate.ts`

````ts
/**
 * Hard Stage 3.2 -> Stage 3.4 Release Gate.
 *
 * CRITICAL: Local `accountId` isolation in `src/lib/persistence.ts` is NOT wired into
 * runtime callers yet. Until Stage 3.4 is implemented, tested, and approved:
 *  - NO authenticated normal user (`pending_mobile` OR `active`) may access household routes.
 *  - Unauthenticated prototype/Demo Mode continues to operate strictly isolated as before.
 */

export const HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = false;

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

export function isHouseholdRoute(pathname: string): boolean {
  return HOUSEHOLD_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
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
 * Always returns `false` in Stage 3.2 — both `pending_mobile` AND `active` accounts
 * stay blocked until Stage 3.4 account isolation is complete and approved.
 */
export function canAccessHouseholdWorkspace(
  registrationStatus: "pending_mobile" | "active" | "disabled" | null
): boolean {
  if (!HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH) return false;
  return registrationStatus === "active";
}
````

### File: `src/lib/auth/accounts.ts`

````ts
import { generateAccountId } from "@/lib/auth/crypto";
import { parseDuplicateKeyError, type IdentityDbClient } from "@/lib/auth/db";

export type RegistrationStatus = "pending_mobile" | "active" | "disabled";

export interface AccountRecord {
  id: string;
  googleSub: string;
  googleEmail: string;
  mobileNormalized: string | null;
  mobileVerifiedAt: string | null;
  registrationStatus: RegistrationStatus;
}

interface RawAccountRow {
  id: string;
  google_sub: string;
  google_email: string;
  mobile_normalized: string | null;
  mobile_verified_at: string | Date | null;
  registration_status: string;
}

function isValidRegistrationStatus(value: string): value is RegistrationStatus {
  return value === "pending_mobile" || value === "active" || value === "disabled";
}

function mapRow(row: RawAccountRow): AccountRecord {
  if (!isValidRegistrationStatus(row.registration_status)) {
    throw new Error("invalid_registration_status");
  }
  // Defence-in-depth invariant (TiDB v8.5 defaults tidb_enable_check_constraint = OFF)
  if (row.registration_status === "active" && !row.mobile_normalized) {
    throw new Error("corrupt_active_account_missing_mobile");
  }
  return {
    id: row.id,
    googleSub: row.google_sub,
    googleEmail: row.google_email,
    mobileNormalized: row.mobile_normalized,
    mobileVerifiedAt:
      row.mobile_verified_at instanceof Date
        ? row.mobile_verified_at.toISOString()
        : row.mobile_verified_at ?? null,
    registrationStatus: row.registration_status,
  };
}

async function selectAccountByGoogleSub(
  db: IdentityDbClient,
  googleSub: string
): Promise<AccountRecord | null> {
  const rows = await db.queryRows<RawAccountRow>(
    `SELECT id, google_sub, google_email, mobile_normalized, mobile_verified_at, registration_status
       FROM accounts
      WHERE google_sub = ?
      LIMIT 1`,
    [googleSub]
  );
  if (rows.length === 0) return null;
  return mapRow(rows[0]);
}

export async function getAccountById(
  db: IdentityDbClient,
  accountId: string
): Promise<AccountRecord | null> {
  const rows = await db.queryRows<RawAccountRow>(
    `SELECT id, google_sub, google_email, mobile_normalized, mobile_verified_at, registration_status
       FROM accounts
      WHERE id = ?
      LIMIT 1`,
    [accountId]
  );
  if (rows.length === 0) return null;
  return mapRow(rows[0]);
}

/**
 * Approved Stage 3.1.1 / 3.2 Google account resolution:
 *  1. Lookup by immutable `google_sub` (NEVER by email).
 *  2. If found: explicit UPDATE to refresh email & `last_login_at` (never auto-activates or reactivates).
 *  3. If not found: normal INSERT with CSPRNG ID, `pending_mobile`, `mobile_normalized = NULL`, `mobile_verified_at = NULL`.
 *  4. Explicitly handle TiDB error 1062 (`ER_DUP_ENTRY`):
 *     - On `uk_accounts_google_sub` race -> re-SELECT winning row.
 *     - On any other key or unexpected error -> fail closed.
 *  - ZERO `INSERT IGNORE` or blanket `ON DUPLICATE KEY UPDATE`.
 */
export async function resolveOrCreateGoogleAccount(
  db: IdentityDbClient,
  identity: { sub: string; email: string }
): Promise<{ account: AccountRecord; created: boolean }> {
  const googleSub = identity.sub.trim();
  const googleEmail = identity.email.trim().toLowerCase();
  if (!googleSub || !googleEmail) {
    throw new Error("invalid_google_identity");
  }

  const existing = await selectAccountByGoogleSub(db, googleSub);
  if (existing) {
    if (existing.registrationStatus !== "disabled") {
      await db.execute(
        `UPDATE accounts
            SET google_email = ?,
                last_login_at = UTC_TIMESTAMP(3),
                updated_at = UTC_TIMESTAMP(3)
          WHERE id = ?`,
        [googleEmail, existing.id]
      );
      return {
        account: { ...existing, googleEmail },
        created: false,
      };
    }
    return { account: existing, created: false };
  }

  const newId = generateAccountId();
  try {
    await db.execute(
      `INSERT INTO accounts (
         id,
         google_sub,
         google_email,
         mobile_normalized,
         mobile_verified_at,
         registration_status,
         created_at,
         updated_at,
         last_login_at
       ) VALUES (?, ?, ?, NULL, NULL, 'pending_mobile', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
      [newId, googleSub, googleEmail]
    );
    return {
      account: {
        id: newId,
        googleSub,
        googleEmail,
        mobileNormalized: null,
        mobileVerifiedAt: null,
        registrationStatus: "pending_mobile",
      },
      created: true,
    };
  } catch (err) {
    const dup = parseDuplicateKeyError(err);
    if (dup.isDuplicate && dup.keyName === "uk_accounts_google_sub") {
      const winner = await selectAccountByGoogleSub(db, googleSub);
      if (winner) {
        if (winner.registrationStatus !== "disabled") {
          await db.execute(
            `UPDATE accounts
                SET google_email = ?,
                    last_login_at = UTC_TIMESTAMP(3),
                    updated_at = UTC_TIMESTAMP(3)
              WHERE id = ?`,
            [googleEmail, winner.id]
          );
          return {
            account: { ...winner, googleEmail },
            created: false,
          };
        }
        return { account: winner, created: false };
      }
    }
    // Fail closed on unexpected duplicate keys (e.g., mobile/PK) or DB errors
    throw err;
  }
}
````

### File: `src/lib/auth/crypto.ts`

````ts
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
````

### File: `src/lib/auth/db.ts`

````ts
import mysql, { type Pool, type RowDataPacket, type ResultSetHeader } from "mysql2/promise";
import { getDatabaseUrl } from "@/lib/auth/env";

/**
 * Server-only TiDB Cloud Starter (MySQL Compatible v8.5.3) TLS connection pool.
 * NEVER import into client components. NEVER log credentials or SQL parameter values.
 */

export type SqlParam = string | number | boolean | null | Date | Buffer;

export interface IdentityDbClient {
  queryRows<T = Record<string, unknown>>(
    sql: string,
    params?: readonly SqlParam[]
  ): Promise<T[]>;
  execute(
    sql: string,
    params?: readonly SqlParam[]
  ): Promise<{ affectedRows: number }>;
}

let cachedPool: Pool | null = null;
let cachedUrl: string | null = null;

export function getIdentityPool(): Pool {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error("identity_db_not_configured");
  }
  if (cachedPool && cachedUrl === url) {
    return cachedPool;
  }

  const parsed = new URL(url);
  const database = parsed.pathname.replace(/^\//, "");
  if (!database) {
    throw new Error("identity_db_missing_database");
  }

  cachedPool = mysql.createPool({
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 4000,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database,
    ssl: {
      minVersion: "TLSv1.2",
      rejectUnauthorized: true,
    },
    timezone: "Z",
    connectionLimit: 5,
    queueLimit: 20,
    connectTimeout: 8000,
    waitForConnections: true,
    enableKeepAlive: true,
  });

  // Ensure every pooled connection runs in explicit UTC mode
  cachedPool.on("connection", (conn) => {
    conn.query("SET time_zone = '+00:00'");
  });

  cachedUrl = url;
  return cachedPool;
}

export function getIdentityDb(): IdentityDbClient {
  const pool = getIdentityPool();
  return {
    async queryRows<T = Record<string, unknown>>(
      sql: string,
      params: readonly SqlParam[] = []
    ): Promise<T[]> {
      const [rows] = await pool.execute<RowDataPacket[]>(sql, [...params]);
      return rows as unknown as T[];
    },
    async execute(
      sql: string,
      params: readonly SqlParam[] = []
    ): Promise<{ affectedRows: number }> {
      const [res] = await pool.execute<ResultSetHeader>(sql, [...params]);
      return { affectedRows: res.affectedRows ?? 0 };
    },
  };
}

/** Detect MySQL/TiDB duplicate-key error (1062 / ER_DUP_ENTRY) and extract conflicting key name safely. */
export function parseDuplicateKeyError(
  err: unknown
): { isDuplicate: boolean; keyName: string | null } {
  if (!err || typeof err !== "object") {
    return { isDuplicate: false, keyName: null };
  }
  const e = err as { errno?: number; code?: string; sqlMessage?: string; message?: string };
  if (e.errno !== 1062 && e.code !== "ER_DUP_ENTRY") {
    return { isDuplicate: false, keyName: null };
  }
  const msg = String(e.sqlMessage || e.message || "");
  const match = msg.match(/for key '([^']+)'/i);
  const fullKey = match ? match[1] : null;
  const shortKey = fullKey ? fullKey.split(".").pop() || fullKey : null;
  return { isDuplicate: true, keyName: shortKey };
}
````

### File: `src/lib/auth/env.ts`

````ts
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
````

### File: `src/lib/auth/googleOidc.ts`

````ts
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
````

### File: `src/lib/auth/oauthRedis.ts`

````ts
import { sha256Hex } from "@/lib/auth/crypto";

/**
 * Ephemeral Upstash Redis storage for OAuth 2.0 handshake data.
 * - Stores `nonce`, PKCE `codeVerifier`, and `browserBindingHash` strictly server-side.
 * - Lookup key is SHA-256 hash of random OAuth `state`.
 * - Maximum TTL: 600 seconds (10 minutes).
 * - Atomic single-use consumption via Lua GET + DEL prevents replay races.
 * - Redis is NEVER used as the identity database.
 */

export const OAUTH_STATE_TTL_SECONDS = 600; // 10 minutes max

export interface OAuthHandshakeRecord {
  nonce: string;
  codeVerifier: string;
  browserBindingHash: string;
  createdAtMs: number;
}

/** Atomic Lua script: read value and delete key in one indivisible Redis operation. */
export const ATOMIC_CONSUME_STATE_LUA = `
local val = redis.call("GET", KEYS[1])
if val then
  redis.call("DEL", KEYS[1])
end
return val
`;

export function buildOAuthStateRedisKey(rawState: string): string {
  return `sangini:oauth:state:${sha256Hex(rawState)}`;
}

function getRedisCreds(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token };
}

export async function storeOAuthHandshake(
  rawState: string,
  record: OAuthHandshakeRecord,
  ttlSeconds: number = OAUTH_STATE_TTL_SECONDS
): Promise<boolean> {
  const creds = getRedisCreds();
  if (!creds) return false;
  const boundedTtl = Math.min(Math.max(1, Math.floor(ttlSeconds)), OAUTH_STATE_TTL_SECONDS);
  const key = buildOAuthStateRedisKey(rawState);
  const payload = JSON.stringify(record);

  try {
    const res = await fetch(`${creds.url}/set/${encodeURIComponent(key)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ex: boundedTtl, value: payload }),
      cache: "no-store",
    });
    if (res.ok) {
      const json = await res.json().catch(() => null);
      if (json?.result === "OK") return true;
    }
    // Fallback for Upstash REST command array syntax (works with both real Upstash & redis-rest-proxy)
    const cmdRes = await fetch(`${creds.url}/eval`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        `redis.call("SET", KEYS[1], ARGV[1], "EX", tonumber(ARGV[2])); return 1`,
        "1",
        key,
        payload,
        String(boundedTtl),
      ]),
      cache: "no-store",
    });
    if (!cmdRes.ok) return false;
    const cmdJson = await cmdRes.json().catch(() => null);
    return Number(cmdJson?.result) === 1;
  } catch {
    return false;
  }
}

export async function consumeOAuthHandshake(
  rawState: string
): Promise<OAuthHandshakeRecord | null> {
  if (!rawState || rawState.length < 32) return null;
  const creds = getRedisCreds();
  if (!creds) return null;
  const key = buildOAuthStateRedisKey(rawState);

  try {
    const res = await fetch(`${creds.url}/eval`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([ATOMIC_CONSUME_STATE_LUA, "1", key]),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (typeof json?.result !== "string" || !json.result) return null;

    const parsed = JSON.parse(json.result) as Partial<OAuthHandshakeRecord>;
    if (
      typeof parsed.nonce !== "string" ||
      typeof parsed.codeVerifier !== "string" ||
      typeof parsed.browserBindingHash !== "string" ||
      typeof parsed.createdAtMs !== "number"
    ) {
      return null;
    }
    if (Date.now() - parsed.createdAtMs > OAUTH_STATE_TTL_SECONDS * 1000) {
      return null;
    }
    return parsed as OAuthHandshakeRecord;
  } catch {
    return null;
  }
}
````

### File: `src/lib/auth/schema.ts`

````ts
/**
 * Strict expected schema contract & live verifier for the TiDB v8.5.3 identity registry.
 * Never logs credentials, connection URLs, or row data.
 */

export interface ExpectedColumnSpec {
  name: string;
  dataTypePrefix: string; // e.g., "varchar(64)", "char(64)", "datetime(3)"
  nullable: boolean;
}

export interface ExpectedIndexSpec {
  name: string;
  unique: boolean;
  columns: string[];
}

export const APPROVED_IDENTITY_TABLES = ["accounts", "auth_sessions"] as const;

export const EXPECTED_SCHEMA: Record<
  (typeof APPROVED_IDENTITY_TABLES)[number],
  {
    columns: ExpectedColumnSpec[];
    indexes: ExpectedIndexSpec[];
  }
> = {
  accounts: {
    columns: [
      { name: "id", dataTypePrefix: "varchar(64)", nullable: false },
      { name: "google_sub", dataTypePrefix: "varchar(255)", nullable: false },
      { name: "google_email", dataTypePrefix: "varchar(320)", nullable: false },
      { name: "mobile_normalized", dataTypePrefix: "varchar(16)", nullable: true },
      { name: "mobile_verified_at", dataTypePrefix: "datetime(3)", nullable: true },
      { name: "registration_status", dataTypePrefix: "varchar(20)", nullable: false },
      { name: "created_at", dataTypePrefix: "datetime(3)", nullable: false },
      { name: "updated_at", dataTypePrefix: "datetime(3)", nullable: false },
      { name: "last_login_at", dataTypePrefix: "datetime(3)", nullable: true },
    ],
    indexes: [
      { name: "PRIMARY", unique: true, columns: ["id"] },
      { name: "uk_accounts_google_sub", unique: true, columns: ["google_sub"] },
      {
        name: "uk_accounts_mobile_normalized",
        unique: true,
        columns: ["mobile_normalized"],
      },
    ],
  },
  auth_sessions: {
    columns: [
      { name: "id", dataTypePrefix: "varchar(64)", nullable: false },
      { name: "token_hash", dataTypePrefix: "char(64)", nullable: false },
      { name: "account_id", dataTypePrefix: "varchar(64)", nullable: false },
      { name: "created_at", dataTypePrefix: "datetime(3)", nullable: false },
      { name: "expires_at", dataTypePrefix: "datetime(3)", nullable: false },
      { name: "last_seen_at", dataTypePrefix: "datetime(3)", nullable: false },
      { name: "revoked_at", dataTypePrefix: "datetime(3)", nullable: true },
    ],
    indexes: [
      { name: "PRIMARY", unique: true, columns: ["id"] },
      { name: "uk_auth_sessions_token_hash", unique: true, columns: ["token_hash"] },
      {
        name: "idx_auth_sessions_account_active",
        unique: false,
        columns: ["account_id", "revoked_at", "expires_at"],
      },
      {
        name: "idx_auth_sessions_expires_at",
        unique: false,
        columns: ["expires_at"],
      },
    ],
  },
};

export interface SchemaColumnRow {
  TABLE_NAME: string;
  COLUMN_NAME: string;
  COLUMN_TYPE: string;
  IS_NULLABLE: "YES" | "NO";
}

export interface SchemaIndexRow {
  TABLE_NAME: string;
  INDEX_NAME: string;
  NON_UNIQUE: number;
  SEQ_IN_INDEX: number;
  COLUMN_NAME: string;
}

export interface SchemaForeignKeyRow {
  TABLE_NAME: string;
  CONSTRAINT_NAME: string;
  COLUMN_NAME: string;
  REFERENCED_TABLE_NAME: string;
  REFERENCED_COLUMN_NAME: string;
  DELETE_RULE: string;
}

export interface SchemaVerificationResult {
  ok: boolean;
  errors: string[];
}

/**
 * Pure verifier comparing live `information_schema` rows against the approved Stage 3.2 DDL.
 * Rejects missing tables, unexpected extra columns, mismatched types/nullability,
 * missing unique/secondary indexes, or missing `ON DELETE CASCADE` foreign key.
 */
export function verifyIdentitySchemaSnapshot(snapshot: {
  existingTables: string[];
  columns: SchemaColumnRow[];
  indexes: SchemaIndexRow[];
  foreignKeys: SchemaForeignKeyRow[];
}): SchemaVerificationResult {
  const errors: string[] = [];
  const tableSet = new Set(snapshot.existingTables.map((t) => t.toLowerCase()));

  for (const table of APPROVED_IDENTITY_TABLES) {
    if (!tableSet.has(table)) {
      errors.push(`Missing required table: ${table}`);
      continue;
    }

    const spec = EXPECTED_SCHEMA[table];
    const tableCols = snapshot.columns.filter(
      (c) => c.TABLE_NAME.toLowerCase() === table
    );
    const colMap = new Map(
      tableCols.map((c) => [c.COLUMN_NAME.toLowerCase(), c])
    );

    // Reject unexpected extra columns (e.g., accidental household data columns)
    const allowedColNames = new Set(spec.columns.map((c) => c.name));
    for (const col of tableCols) {
      if (!allowedColNames.has(col.COLUMN_NAME.toLowerCase())) {
        errors.push(`Unexpected column ${table}.${col.COLUMN_NAME}`);
      }
    }

    for (const expected of spec.columns) {
      const actual = colMap.get(expected.name);
      if (!actual) {
        errors.push(`Missing column ${table}.${expected.name}`);
        continue;
      }
      const actualType = actual.COLUMN_TYPE.toLowerCase();
      if (!actualType.startsWith(expected.dataTypePrefix)) {
        errors.push(
          `Column type mismatch on ${table}.${expected.name}: expected ${expected.dataTypePrefix}, got ${actual.COLUMN_TYPE}`
        );
      }
      const actualNullable = actual.IS_NULLABLE === "YES";
      if (actualNullable !== expected.nullable) {
        errors.push(
          `Nullability mismatch on ${table}.${expected.name}: expected nullable=${expected.nullable}, got ${actualNullable}`
        );
      }
    }

    // Group indexes by name ordered by SEQ_IN_INDEX
    const indexMap = new Map<
      string,
      { unique: boolean; cols: { seq: number; name: string }[] }
    >();
    for (const row of snapshot.indexes) {
      if (row.TABLE_NAME.toLowerCase() !== table) continue;
      const existing = indexMap.get(row.INDEX_NAME) || {
        unique: Number(row.NON_UNIQUE) === 0,
        cols: [],
      };
      existing.cols.push({
        seq: Number(row.SEQ_IN_INDEX),
        name: row.COLUMN_NAME.toLowerCase(),
      });
      indexMap.set(row.INDEX_NAME, existing);
    }

    for (const expectedIdx of spec.indexes) {
      const actualIdx = indexMap.get(expectedIdx.name);
      if (!actualIdx) {
        errors.push(`Missing index ${table}.${expectedIdx.name}`);
        continue;
      }
      if (actualIdx.unique !== expectedIdx.unique) {
        errors.push(
          `Index uniqueness mismatch on ${table}.${expectedIdx.name}`
        );
      }
      const sortedCols = actualIdx.cols
        .sort((a, b) => a.seq - b.seq)
        .map((c) => c.name);
      if (sortedCols.join(",") !== expectedIdx.columns.join(",")) {
        errors.push(
          `Index columns mismatch on ${table}.${expectedIdx.name}: expected (${expectedIdx.columns.join(",")}), got (${sortedCols.join(",")})`
        );
      }
    }
  }

  // Verify foreign key auth_sessions.account_id -> accounts.id ON DELETE CASCADE
  const hasCascadeFk = snapshot.foreignKeys.some(
    (fk) =>
      fk.TABLE_NAME.toLowerCase() === "auth_sessions" &&
      fk.COLUMN_NAME.toLowerCase() === "account_id" &&
      fk.REFERENCED_TABLE_NAME.toLowerCase() === "accounts" &&
      fk.REFERENCED_COLUMN_NAME.toLowerCase() === "id" &&
      fk.DELETE_RULE.toUpperCase() === "CASCADE"
  );
  if (!hasCascadeFk) {
    errors.push(
      "Missing foreign key auth_sessions.account_id -> accounts.id ON DELETE CASCADE"
    );
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Detect migration state from existing tables without touching or dropping data.
 * Rejects partial migrations (only 1 of 2 tables present).
 */
export function classifyMigrationState(
  existingTables: string[]
): "clean" | "already_migrated" | "partial" {
  const present = new Set(existingTables.map((t) => t.toLowerCase()));
  const found = APPROVED_IDENTITY_TABLES.filter((t) => present.has(t));
  if (found.length === 0) return "clean";
  if (found.length === APPROVED_IDENTITY_TABLES.length) return "already_migrated";
  return "partial";
}
````

### File: `src/lib/auth/sessions.ts`

````ts
import type { NextRequest } from "next/server";
import type { NextResponse } from "next/server";
import {
  generateSessionId,
  generateSessionToken,
  sha256Hex,
} from "@/lib/auth/crypto";
import type { IdentityDbClient } from "@/lib/auth/db";
import type { RegistrationStatus } from "@/lib/auth/accounts";

/**
 * Server-managed opaque session infrastructure for Stage 3.2.
 * - Stores ONLY SHA-256 hex hashes in TiDB `auth_sessions` (raw tokens NEVER stored or logged).
 * - 30-day sliding TTL, 90-day absolute max lifetime from `created_at`.
 * - Throttled `last_seen_at` updates (15-minute minimum interval).
 * - Rejects invalid, expired, absolute-expired, revoked sessions, and `disabled` accounts.
 */

import {
  SESSION_COOKIE_DEV,
  SESSION_COOKIE_PROD,
} from "@/lib/auth/accessGate";

export { SESSION_COOKIE_DEV, SESSION_COOKIE_PROD };
export const OAUTH_BIND_COOKIE_PROD = "__Host-sangini_oauth_bind";
export const OAUTH_BIND_COOKIE_DEV = "sangini_oauth_bind";

export const SLIDING_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const SLIDING_RENEW_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 15; // renew when < 15 days left
export const MAX_SESSION_LIFETIME_MS = 1000 * 60 * 60 * 24 * 90; // 90 days absolute cap
export const LAST_SEEN_THROTTLE_MS = 1000 * 60 * 15; // 15 minutes

export function getSessionCookieName(): string {
  return process.env.NODE_ENV === "production"
    ? SESSION_COOKIE_PROD
    : SESSION_COOKIE_DEV;
}

export function getOAuthBindCookieName(): string {
  return process.env.NODE_ENV === "production"
    ? OAUTH_BIND_COOKIE_PROD
    : OAUTH_BIND_COOKIE_DEV;
}

export function getSessionTokenFromRequest(req: NextRequest): string | null {
  const token =
    req.cookies.get(SESSION_COOKIE_PROD)?.value ||
    req.cookies.get(SESSION_COOKIE_DEV)?.value ||
    null;
  if (!token || token.length < 32) return null;
  return token;
}

export function setSessionCookie(res: NextResponse, rawToken: string): void {
  res.cookies.set(getSessionCookieName(), rawToken, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SLIDING_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  const opts = {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  };
  res.cookies.set(SESSION_COOKIE_PROD, "", opts);
  res.cookies.set(SESSION_COOKIE_DEV, "", opts);
}

export function setOAuthBindCookie(res: NextResponse, signedValue: string): void {
  res.cookies.set(getOAuthBindCookieName(), signedValue, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600, // 10 minutes max
  });
}

export function clearOAuthBindCookie(res: NextResponse): void {
  const opts = {
    path: "/",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  };
  res.cookies.set(OAUTH_BIND_COOKIE_PROD, "", opts);
  res.cookies.set(OAUTH_BIND_COOKIE_DEV, "", opts);
}

/** Verify same-origin CSRF protection on state-changing auth routes. */
export function verifySameOriginCsrf(
  headers: Headers,
  expectedOrigin: string
): boolean {
  const originHeader = headers.get("origin")?.trim();
  if (originHeader) {
    try {
      return new URL(originHeader).origin === expectedOrigin;
    } catch {
      return false;
    }
  }
  const refererHeader = headers.get("referer")?.trim();
  if (refererHeader) {
    try {
      return new URL(refererHeader).origin === expectedOrigin;
    } catch {
      return false;
    }
  }
  return false;
}

function toUtcMs(value: string | Date): number {
  if (value instanceof Date) return value.getTime();
  // TiDB DATETIME(3) strings come back as "YYYY-MM-DD HH:mm:ss.SSS" (UTC)
  const iso = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  return Date.parse(iso);
}

function toMysqlUtcDatetime(ms: number): string {
  return new Date(ms).toISOString().replace("T", " ").replace("Z", "");
}

export interface ValidatedSession {
  sessionId: string;
  accountId: string;
  googleEmail: string;
  registrationStatus: "pending_mobile" | "active";
  createdAtMs: number;
  expiresAtMs: number;
  lastSeenAtMs: number;
}

export type SessionValidationResult =
  | { ok: true; session: ValidatedSession; touchedDb: boolean }
  | {
      ok: false;
      reason:
        | "missing_token"
        | "not_found"
        | "revoked"
        | "expired"
        | "max_lifetime_exceeded"
        | "account_disabled";
    };

interface RawSessionJoinRow {
  session_id: string;
  account_id: string;
  created_at: string | Date;
  expires_at: string | Date;
  last_seen_at: string | Date;
  revoked_at: string | Date | null;
  google_email: string;
  registration_status: string;
}

export async function createAuthSession(
  db: IdentityDbClient,
  accountId: string,
  nowMs: number = Date.now()
): Promise<{ rawToken: string; sessionId: string; expiresAtMs: number }> {
  const sessionId = generateSessionId();
  const rawToken = generateSessionToken();
  const tokenHash = sha256Hex(rawToken);
  const expiresAtMs = nowMs + SLIDING_TTL_SECONDS * 1000;

  await db.execute(
    `INSERT INTO auth_sessions (
       id, token_hash, account_id, created_at, expires_at, last_seen_at, revoked_at
     ) VALUES (?, ?, ?, ?, ?, ?, NULL)`,
    [
      sessionId,
      tokenHash,
      accountId,
      toMysqlUtcDatetime(nowMs),
      toMysqlUtcDatetime(expiresAtMs),
      toMysqlUtcDatetime(nowMs),
    ]
  );

  return { rawToken, sessionId, expiresAtMs };
}

export async function validateAuthSession(
  db: IdentityDbClient,
  rawToken: string | null | undefined,
  nowMs: number = Date.now()
): Promise<SessionValidationResult> {
  if (!rawToken || rawToken.length < 32) {
    return { ok: false, reason: "missing_token" };
  }
  const tokenHash = sha256Hex(rawToken);

  const rows = await db.queryRows<RawSessionJoinRow>(
    `SELECT s.id AS session_id,
            s.account_id,
            s.created_at,
            s.expires_at,
            s.last_seen_at,
            s.revoked_at,
            a.google_email,
            a.registration_status
       FROM auth_sessions s
       JOIN accounts a ON a.id = s.account_id
      WHERE s.token_hash = ?
      LIMIT 1`,
    [tokenHash]
  );

  if (rows.length === 0) {
    return { ok: false, reason: "not_found" };
  }
  const row = rows[0];
  if (row.revoked_at !== null) {
    return { ok: false, reason: "revoked" };
  }
  if (row.registration_status === "disabled") {
    return { ok: false, reason: "account_disabled" };
  }
  if (
    row.registration_status !== "pending_mobile" &&
    row.registration_status !== "active"
  ) {
    return { ok: false, reason: "account_disabled" };
  }

  const createdAtMs = toUtcMs(row.created_at);
  const expiresAtMs = toUtcMs(row.expires_at);
  const lastSeenAtMs = toUtcMs(row.last_seen_at);

  if (!Number.isFinite(expiresAtMs) || nowMs >= expiresAtMs) {
    return { ok: false, reason: "expired" };
  }
  const absoluteMaxMs = createdAtMs + MAX_SESSION_LIFETIME_MS;
  if (!Number.isFinite(createdAtMs) || nowMs >= absoluteMaxMs) {
    return { ok: false, reason: "max_lifetime_exceeded" };
  }

  // Throttle `last_seen_at` writes and perform 30-day sliding renewal (capped at 90-day max)
  const shouldTouchLastSeen = nowMs - lastSeenAtMs >= LAST_SEEN_THROTTLE_MS;
  const remainingMs = expiresAtMs - nowMs;
  const candidateExpiresMs = Math.min(
    nowMs + SLIDING_TTL_SECONDS * 1000,
    absoluteMaxMs
  );
  const shouldRenew =
    remainingMs < SLIDING_RENEW_THRESHOLD_MS && candidateExpiresMs > expiresAtMs;

  let nextExpiresAtMs = expiresAtMs;
  let nextLastSeenAtMs = lastSeenAtMs;
  let touchedDb = false;

  if (shouldTouchLastSeen || shouldRenew) {
    nextLastSeenAtMs = shouldTouchLastSeen ? nowMs : lastSeenAtMs;
    nextExpiresAtMs = shouldRenew ? candidateExpiresMs : expiresAtMs;
    await db.execute(
      `UPDATE auth_sessions
          SET last_seen_at = ?,
              expires_at = ?
        WHERE id = ? AND revoked_at IS NULL`,
      [
        toMysqlUtcDatetime(nextLastSeenAtMs),
        toMysqlUtcDatetime(nextExpiresAtMs),
        row.session_id,
      ]
    );
    touchedDb = true;
  }

  return {
    ok: true,
    touchedDb,
    session: {
      sessionId: row.session_id,
      accountId: row.account_id,
      googleEmail: row.google_email,
      registrationStatus: row.registration_status as Exclude<
        RegistrationStatus,
        "disabled"
      >,
      createdAtMs,
      expiresAtMs: nextExpiresAtMs,
      lastSeenAtMs: nextLastSeenAtMs,
    },
  };
}

export async function revokeAuthSessionByToken(
  db: IdentityDbClient,
  rawToken: string | null | undefined
): Promise<boolean> {
  if (!rawToken || rawToken.length < 32) return false;
  const tokenHash = sha256Hex(rawToken);
  const res = await db.execute(
    `UPDATE auth_sessions
        SET revoked_at = UTC_TIMESTAMP(3)
      WHERE token_hash = ? AND revoked_at IS NULL`,
    [tokenHash]
  );
  return res.affectedRows > 0;
}

export async function revokeAllAccountSessions(
  db: IdentityDbClient,
  accountId: string
): Promise<void> {
  await db.execute(
    `UPDATE auth_sessions
        SET revoked_at = UTC_TIMESTAMP(3)
      WHERE account_id = ? AND revoked_at IS NULL`,
    [accountId]
  );
}
````

### File: `src/middleware.ts`

````ts
import { NextResponse, type NextRequest } from "next/server";
import {
  evaluateHouseholdRouteGate,
  SESSION_COOKIE_DEV,
  SESSION_COOKIE_PROD,
} from "@/lib/auth/accessGate";

/**
 * Edge/Next.js Middleware enforcing the Stage 3.2 -> Stage 3.4 hard release gate.
 * Any request carrying a Sangini auth session cookie targeting a household route
 * is redirected immediately to `/auth?gate=stage_3_4` before page HTML is served.
 */
export function middleware(req: NextRequest) {
  const hasAuthSessionCookie = Boolean(
    req.cookies.get(SESSION_COOKIE_PROD)?.value ||
      req.cookies.get(SESSION_COOKIE_DEV)?.value
  );

  const decision = evaluateHouseholdRouteGate({
    pathname: req.nextUrl.pathname,
    hasAuthSessionCookie,
  });

  if (!decision.allow) {
    const url = req.nextUrl.clone();
    const [targetPath, query] = decision.redirectTo.split("?");
    url.pathname = targetPath;
    url.search = query ? `?${query}` : "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/home/:path*",
    "/hisab/:path*",
    "/rasoi/:path*",
    "/staff/:path*",
    "/earning/:path*",
    "/chat/:path*",
    "/chats/:path*",
    "/organizer/:path*",
    "/hunar/:path*",
    "/updates/:path*",
    "/communities/:path*",
    "/rewards/:path*",
    "/profile/:path*",
    "/guide/:path*",
    "/story/:path*",
  ],
};
````

## 6. Dependency Changes (`package.json` and `package-lock.json`)

### `package.json` diff
```diff
diff --git a/package.json b/package.json
index 2c8877e..8947647 100644
--- a/package.json
+++ b/package.json
@@ -10,10 +10,15 @@
     "test": "vitest run",
     "test:migration": "vitest run src/__tests__/legacy-migration.test.ts src/__tests__/migration-failure-recovery.test.ts",
     "test:security": "vitest run src/__tests__/security-validation.test.ts src/__tests__/organize-route-security.test.ts src/__tests__/vip-rate-limit.test.ts",
-    "test:redis": "vitest run --config vitest.redis.config.ts"
+    "test:auth": "vitest run src/__tests__/stage-3-2-auth.test.ts",
+    "test:redis": "vitest run --config vitest.redis.config.ts",
+    "db:migrate:identity": "node scripts/migrate-identity.mjs",
+    "db:verify:identity": "node scripts/migrate-identity.mjs --verify-only"
   },
   "dependencies": {
+    "jose": "^6.3.1",
     "lucide-react": "^0.468.0",
+    "mysql2": "^3.27.0",
     "next": "^15.1.6",
     "react": "^19.0.0",
     "react-dom": "^19.0.0"
```

### `package-lock.json` stat
```text
 package-lock.json | 115 +++++++++++++++++++++++++++++++++++++++++++++++++++++-
 1 file changed, 113 insertions(+), 2 deletions(-)
```

### `package-lock.json` unified diff
```diff
diff --git a/package-lock.json b/package-lock.json
index 8058474..fc206ce 100644
--- a/package-lock.json
+++ b/package-lock.json
@@ -8,7 +8,9 @@
       "name": "sangini-app",
       "version": "0.1.0",
       "dependencies": {
+        "jose": "^6.3.1",
         "lucide-react": "^0.468.0",
+        "mysql2": "^3.27.0",
         "next": "^15.1.6",
         "react": "^19.0.0",
         "react-dom": "^19.0.0"
@@ -1093,7 +1095,6 @@
       "version": "22.20.8",
       "resolved": "https://registry.npmjs.org/@types/node/-/node-22.20.8.tgz",
       "integrity": "sha512-HIbu2jGjtyPQptTmB/D/rtGXwdz5ZRxQ9AkMJCT/t7jNNg/+91X+pOBGV9/PC1Qt78QXrnptUfkssoDQyWgsAA==",
-      "dev": true,
       "license": "MIT",
       "dependencies": {
         "undici-types": "~6.21.0"
@@ -1307,6 +1308,15 @@
         "postcss": "^8.1.0"
       }
     },
+    "node_modules/aws-ssl-profiles": {
+      "version": "1.1.2",
+      "resolved": "https://registry.npmjs.org/aws-ssl-profiles/-/aws-ssl-profiles-1.1.2.tgz",
+      "integrity": "sha512-NZKeq9AfyQvEeNlN0zSYAaWrmBffJh3IELMZfRpJVWgrpEbtEpnjvzqBPf+mxoI287JohRDoa+/nsfqqiZmF6g==",
+      "license": "MIT",
+      "engines": {
+        "node": ">= 6.0.0"
+      }
+    },
     "node_modules/baseline-browser-mapping": {
       "version": "2.11.45",
       "resolved": "https://registry.npmjs.org/baseline-browser-mapping/-/baseline-browser-mapping-2.11.45.tgz",
@@ -1658,6 +1668,15 @@
         "url": "https://github.com/sponsors/ljharb"
       }
     },
+    "node_modules/generate-function": {
+      "version": "2.3.1",
+      "resolved": "https://registry.npmjs.org/generate-function/-/generate-function-2.3.1.tgz",
+      "integrity": "sha512-eeB5GfMNeevm/GRYq20ShmsaGcmI81kIX2K9XQx5miC8KdHaC6Jm0qQ8ZNeGOi7wYB8OsdxKs+Y2oVuTFuVwKQ==",
+      "license": "MIT",
+      "dependencies": {
+        "is-property": "^1.0.2"
+      }
+    },
     "node_modules/glob-parent": {
       "version": "6.0.2",
       "resolved": "https://registry.npmjs.org/glob-parent/-/glob-parent-6.0.2.tgz",
@@ -1684,6 +1703,22 @@
         "node": ">= 0.4"
       }
     },
+    "node_modules/iconv-lite": {
+      "version": "0.7.3",
+      "resolved": "https://registry.npmjs.org/iconv-lite/-/iconv-lite-0.7.3.tgz",
+      "integrity": "sha512-IKXpvIzjnC9XTAUbVBcMfGS0EPaIXtW6v+zr+RRp+hqULEpo0owZax6wyRwPOJbWbzjYspQwusTsfVr0ifh4uQ==",
+      "license": "MIT",
+      "dependencies": {
+        "safer-buffer": ">= 2.1.2 < 3.0.0"
+      },
+      "engines": {
+        "node": ">=0.10.0"
+      },
+      "funding": {
+        "type": "opencollective",
+        "url": "https://opencollective.com/express"
+      }
+    },
     "node_modules/is-binary-path": {
       "version": "2.1.0",
       "resolved": "https://registry.npmjs.org/is-binary-path/-/is-binary-path-2.1.0.tgz",
@@ -1746,6 +1781,12 @@
         "node": ">=0.12.0"
       }
     },
+    "node_modules/is-property": {
+      "version": "1.0.2",
+      "resolved": "https://registry.npmjs.org/is-property/-/is-property-1.0.2.tgz",
+      "integrity": "sha512-Ks/IoX00TtClbGQr4TWXemAnktAQvYB7HzcCxDGqEZU6oCmb2INHuOoKxbtR+HFkmYWBKv/dOZtGRiAjDhj92g==",
+      "license": "MIT"
+    },
     "node_modules/jiti": {
       "version": "1.21.7",
       "resolved": "https://registry.npmjs.org/jiti/-/jiti-1.21.7.tgz",
@@ -1756,6 +1797,15 @@
         "jiti": "bin/jiti.js"
       }
     },
+    "node_modules/jose": {
+      "version": "6.3.1",
+      "resolved": "https://registry.npmjs.org/jose/-/jose-6.3.1.tgz",
+      "integrity": "sha512-mk93iX+xGxYGLrE4ClUZQ7ejfBIr6BO8ZZJ0/sFHlMAA1lJJRkVTN1eOOf+OWHvX6d0yEAixxyPOE7P6oZhOEg==",
+      "license": "MIT",
+      "funding": {
+        "url": "https://github.com/sponsors/panva"
+      }
+    },
     "node_modules/lightningcss": {
       "version": "1.33.0",
       "resolved": "https://registry.npmjs.org/lightningcss/-/lightningcss-1.33.0.tgz",
@@ -2037,6 +2087,27 @@
       "dev": true,
       "license": "MIT"
     },
+    "node_modules/long": {
+      "version": "5.3.2",
+      "resolved": "https://registry.npmjs.org/long/-/long-5.3.2.tgz",
+      "integrity": "sha512-mNAgZ1GmyNhD7AuqnTG3/VQ26o760+ZYBPKjPvugO8+nLbYfX6TVpJPseBvopbdY+qpZ/lKUnmEc1LeZYS3QAA==",
+      "license": "Apache-2.0"
+    },
+    "node_modules/lru.min": {
+      "version": "1.1.5",
+      "resolved": "https://registry.npmjs.org/lru.min/-/lru.min-1.1.5.tgz",
+      "integrity": "sha512-5J9ysMYUpYIg9RF2vJpy9SinEmSviFSe0GyPpCQ4L5QSkLAgeLXlTAOu2ZwWUU5m+0SBl6gUU1R1ZQB3aKypfA==",
+      "license": "MIT",
+      "engines": {
+        "bun": ">=1.0.0",
+        "deno": ">=1.30.0",
+        "node": ">=8.0.0"
+      },
+      "funding": {
+        "type": "github",
+        "url": "https://github.com/sponsors/wellwelwel"
+      }
+    },
     "node_modules/lucide-react": {
       "version": "0.468.0",
       "resolved": "https://registry.npmjs.org/lucide-react/-/lucide-react-0.468.0.tgz",
@@ -2080,6 +2151,26 @@
         "node": ">=8.6"
       }
     },
+    "node_modules/mysql2": {
+      "version": "3.27.0",
+      "resolved": "https://registry.npmjs.org/mysql2/-/mysql2-3.27.0.tgz",
+      "integrity": "sha512-KpQtTHxL5zxnAgkxeTGxqD7IJozLIXleWLXw814ic07jY/+1N6r2CFjdvzdwGmN8hmKRbkFzWSPigEhpubliLw==",
+      "license": "MIT",
+      "dependencies": {
+        "aws-ssl-profiles": "^1.1.2",
+        "generate-function": "^2.3.1",
+        "iconv-lite": "^0.7.3",
+        "long": "^5.3.2",
+        "lru.min": "^1.1.5",
+        "sql-escaper": "^1.10.0"
+      },
+      "engines": {
+        "node": ">= 8.0"
+      },
+      "peerDependencies": {
+        "@types/node": ">= 8"
+      }
+    },
     "node_modules/mz": {
       "version": "2.7.0",
       "resolved": "https://registry.npmjs.org/mz/-/mz-2.7.0.tgz",
@@ -2621,6 +2712,12 @@
         "queue-microtask": "^1.2.2"
       }
     },
+    "node_modules/safer-buffer": {
+      "version": "2.1.2",
+      "resolved": "https://registry.npmjs.org/safer-buffer/-/safer-buffer-2.1.2.tgz",
+      "integrity": "sha512-YZo3K82SD7Riyi0E1EQPojLz7kpepnSQI9IyPbHHg1XXXevb5dJI7tpyN2ADxGcQbHG7vcyRHk0cbwqcQriUtg==",
+      "license": "MIT"
+    },
     "node_modules/scheduler": {
       "version": "0.28.0",
       "resolved": "https://registry.npmjs.org/scheduler/-/scheduler-0.28.0.tgz",
@@ -2706,6 +2803,21 @@
         "node": ">=6.0.0"
       }
     },
+    "node_modules/sql-escaper": {
+      "version": "1.10.6",
+      "resolved": "https://registry.npmjs.org/sql-escaper/-/sql-escaper-1.10.6.tgz",
+      "integrity": "sha512-ayQ91lFQje78cQMzDTJnJiFIQ3qP/VCKOhvIobRibXZ1jKdkRdi9Wvwa+iecG3dXjvB3L3Fce9SVBSTiQppYLA==",
+      "license": "MIT",
+      "engines": {
+        "bun": ">=1.0.0",
+        "deno": ">=2.0.0",
+        "node": ">=12.0.0"
+      },
+      "funding": {
+        "type": "github",
+        "url": "https://github.com/mysqljs/sql-escaper?sponsor=1"
+      }
+    },
     "node_modules/stackback": {
       "version": "0.0.2",
       "resolved": "https://registry.npmjs.org/stackback/-/stackback-0.0.2.tgz",
@@ -2959,7 +3071,6 @@
       "version": "6.21.0",
       "resolved": "https://registry.npmjs.org/undici-types/-/undici-types-6.21.0.tgz",
       "integrity": "sha512-iwDZqg0QAGrg9Rav5H4n0M64c3mkR59cJ6wQp+7C4nI0gsmExaedaYLNO44eT4AtBBwjbTiGPMlt2Md0T9H9JQ==",
-      "dev": true,
       "license": "MIT"
     },
     "node_modules/update-browserslist-db": {
```

## 7. Secret & Credential Exclusion Confirmation

- `.env.local`: **EXCLUDED** (never opened, read, or printed; ignored by `.gitignore`).
- `client_secret.json`: **EXCLUDED** (never opened, read, or printed; ignored by `.gitignore` rule `client_secret*.json`).
- `.env.example`: Included above — contains **safe placeholder strings only** (zero real secrets, tokens, or connection URLs).
- Automated tests (`src/__tests__/stage-3-2-auth.test.ts`): Use synthetic mock values and ephemeral locally generated RS256 JWKS key pairs only.

## 8. Protected Stage 1 & Stage 2 Files Unchanged Confirmation

Checked via `git diff --stat 559b8bd -- src/lib/persistence.ts src/lib/startupGate.ts src/lib/vipAuth.ts src/lib/redisAtomic.ts src/lib/ledger.ts src/lib/expenseIntent.ts src/lib/expenseConfirmFlow.ts src/lib/homeStaff.ts src/lib/store.tsx src/app/hisab/page.tsx src/app/staff/page.tsx src/app/home/page.tsx src/app/chat/page.tsx src/components/home/HomeStaffDashboardCard.tsx src/components/chat/ExpenseConfirmCard.tsx src/components/chat/StaffAttendanceChatCard.tsx public/sw.js`:

**Result: EMPTY (0 changes across all 17 protected Stage 1, Stage 2, VIP, Redis, and PWA files).**
