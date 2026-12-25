# Sangini — Technical Architecture

Describes the **current implemented architecture** in `G:\Projects\Sangini App\Prototype`.

## High-Level System Diagram

```mermaid
flowchart TD
    User["Homemaker (Android / PWA / Desktop)"] --> NextApp["Next.js 15 App Router"]
    NextApp --> Pages["UI Routes (/home, /chat, /rasoi, /hisab, /staff, /earning, /hunar, /organizer, /profile, /offline, ...)"]
    Pages --> Store["SanginiProvider (src/lib/store.tsx) + ExpenseStoreController"]
    Store --> LS["Browser localStorage (namespaced normal/demo via persistence.ts + Web Locks clean-start)"]
    Pages --> DF["dateFinance.ts & ledger.ts (integer-paise vendor ledgers & monthly spending)"]
    Pages --> HS["homeStaff.ts (separate Home Staff attendance & dashboard summary)"]
    Pages --> GL["groceryList.ts (immutable synced Grocery List & Meal Plan)"]
    Pages --> Speech["Web Speech API (src/lib/speech.ts)"]
    Pages --> WA["WhatsApp Deep Links / Web Share (src/lib/whatsapp.ts)"]
    Pages --> OrgAPI["POST /api/organize (Node.js, maxDuration=60)"]
    Pages --> VipAPI["GET/POST/DELETE /api/vip/verify"]
    VipAPI --> Cookie["HttpOnly HMAC Signed Cookie (sangini_vip_session)"]
    OrgAPI --> Cookie
    OrgAPI --> Redis["Upstash Redis REST (atomic INCR/DECR)"]
    OrgAPI --> Gemini["Google Gemini REST API (Vision + Image)"]
    OrgAPI --> Poll["Pollinations Flux Fallback (512x512)"]
```

## Directory Layout

- `src/app/` — App Router pages (`home`, `chat`, `chats`, `rasoi`, `hisab`, `staff`, `earning`, `hunar`, `updates`, `story/[id]`, `organizer`, `communities`, `rewards`, `guide`, `profile`, `offline`) and API routes (`api/organize`, `api/vip/verify`).
- `src/components/` — Shell & shared UI (`BottomNav`, `PersistentAIButton`, `PinLockOverlay`, `PwaManager`, `ChatRedirectListener`, `DelayedFeedbackBanner`, `FeedbackFab`, `InstallAppHelper`, `LanguagePickerSheet`, `MealReminderChatCard`, `DemoModeBanner`, `LegacyQuarantineBanner`).
- `src/components/home/` — Home dashboard sections (`HomeHeader`, `SanginiAIEntryCard`, `HouseholdQuickActions`, `HomeStaffDashboardCard`, `EarningJourneyCard`, `HouseholdReminders`, `HomeGroceryPreview`).
- `src/components/chat/` — Interactive chat cards (`ExpenseConfirmCard`, `StaffAttendanceChatCard`).
- `src/components/hisab/` — Dedicated `HomeStaffSection` (rendered on `/staff`, separate from Ghar Hisab vendor ledgers).
- `src/lib/` — Shared state (`store.tsx`), persistence/Web Locks (`persistence.ts`, `startupGate.ts`), integer-paise ledgers (`ledger.ts`), conversational expense parsing & confirmation controller (`expenseIntent.ts`, `expenseConfirmFlow.ts`), Home Staff (`homeStaff.ts`), auth (`vipAuth.ts`), seed data (`seed.ts`), parsing/i18n (`i18n.ts`), speech (`speech.ts`), meal data (`rasoiData.ts`), grocery/plan (`groceryList.ts`), memory profiling (`memoryProfiler.ts`), organizer limits/history (`organizerLimit.ts`), guide (`guideData.ts`), media (`media.ts`), WhatsApp (`whatsapp.ts`).
- `public/sw.js` — Offline PWA service worker with `/offline` fallback page.
- `src/types/sangini.ts` — Shared TypeScript interfaces.
- `public/images/` — Active local offline-ready assets (`welcome-hero.png`, `bandhani-hunar.svg`, `kitchen-after.svg`, `kitchen-before.svg`, `moong-chilla.svg`, `sabudana-khichdi.svg`).

## Security Boundaries

1. **Complete Demo/Personal Data Separation, Web Locks Clean-Start & Fail-Safe Migration (`src/lib/persistence.ts`, `src/lib/startupGate.ts`):** Every user-specific key resolves to distinct `normal` vs `demo` keys based on `sessionStorage["sangini_active_mode"]` (with fail-closed optional `accountId` scope validation). `runOneTimeCleanStart()` executes exclusively under the browser Web Locks API (`navigator.locks.request("sangini-clean-start-v1", { mode: "exclusive" })`) with strict UTC ISO-8601 metadata validation and an explicit Sangini-owned key allowlist. `clearDemoNamespaceOnly()` refuses execution outside Demo Mode and verifies deletion. Legacy migration tracks explicit `not_started | in_progress | completed | failed` states, verifies exact content equality on read-back, and blocks hydration/persistence via async `runSafeStartupGate()` with a controlled retry UI if unsafe.
2. **Real Redis Testing & CI (`.github/workflows/ci.yml`):** Unit/migration/security tests run via `npm run test` (excluding real-Redis tests). Mandatory real-Redis Lua integration tests run via `npm run test:redis` strictly requiring `TEST_UPSTASH_REDIS_REST_URL` and `TEST_UPSTASH_REDIS_REST_TOKEN` (never falling back to production Redis). CI runs both jobs, executing `npm run test:redis` against an isolated disposable `redis:7-alpine` service via `scripts/redis-rest-proxy.mjs`.
2. **Client-side storage is untrusted:** Never used for VIP authorization or hard API quotas. Casual 4-digit PIN lock (`PinLockOverlay`) persists cooldown timestamps across reloads, but remains **casual shared-device privacy only** — not encryption, authentication, or strong cross-tab enforcement.
3. **VIP authentication:** Validated strictly server-side via `src/lib/vipAuth.ts` against `process.env.FOUNDER_VIP_CODE` (min 6 chars, timing-safe compare), brute-force throttled (5 attempts / 15 min via **atomic Lua `EVAL`** in `src/lib/redisAtomic.ts`), **failing closed (HTTP 503) in production** when Redis is unconfigured/unavailable. Stored only in an `HttpOnly`, `SameSite=Lax`, `Secure` (production) HMAC-SHA256 cookie.
4. **Organizer validation & atomic limits:** Enforces bounded streaming request-body size (`readBoundedRequestText`) **before** `JSON.parse()`, validates JPEG/PNG/WebP/strict ISO-BMFF AVIF binary signatures and MIME match (`imageValidation.ts`), and reserves slots via **atomic Lua `EVAL`** (`atomicReserveSlot` checks limit + increments + sets TTL on new key in one indivisible script execution). Fails closed in production if Redis is unconfigured/unavailable.
5. **Proxy IP note:** Prefers Vercel's `x-vercel-forwarded-for` → `x-real-ip` → first `x-forwarded-for`. IP-based abuse protection relies on the hosting platform's trusted proxy headers.

## Authentication & Account Isolation: Current vs. Approved Future Design

### Historical Baseline *(Prior to Stage 3.2 — As of `0580387`)*
- **No Google OAuth** was implemented.
- **No normal-user authentication** or account registration existed (only server-side founder VIP passcode verification for `/api/organize` via `/api/vip/verify`).
- **No identity registry database** existed (existing Upstash Redis REST integration was strictly for API rate limiting, not user identity storage).
- **Optional `accountId` persistence scoping** existed in `src/lib/persistence.ts` (with fail-closed validation on invalid explicit IDs), **not yet wired to authenticated user accounts**.
- **Personal household data remained strictly browser-local** (`localStorage`, separated only by `normal` vs `demo` mode).

### Current Implementation *(Stage 3.5.3 Activated on `main` — `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = true`, `active` accounts only)*
Full technical specification lives in [STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md).
- **Implemented in Stage 3.2 (`65af520`, `5e771c8`, `dfd31de` — `src/lib/auth/*`, `src/app/api/auth/*`, `src/app/auth/page.tsx`, `src/middleware.ts`, `db/migrations/001_stage_3_2_identity_registry.sql`, `scripts/migrate-identity.mjs`):**
  - **TiDB Cloud Starter (`v8.5.3`, MySQL Compatible) TLS connector (`mysql2/promise`)** + safe migration SQL & verifier runner (`npm run db:migrate:identity`, `npm run db:verify:identity`) for exactly two tables (`accounts`, `auth_sessions`). *Initial migration executed and verified on TiDB Cloud Starter `v8.5.3` in Stage 3.2.3.2 (`dfd31de`: `accounts` + `auth_sessions`, `0` rows, `foreign_key_checks = ON`, `tidb_enable_check_constraint = OFF`).*
  - **Google OAuth 2.0 Authorization Code + PKCE (`S256`)** via `GET /api/auth/google/start` & `GET /api/auth/google/callback`; ephemeral `state`, `nonce`, and `code_verifier` stored server-side in Upstash Redis (10-min TTL, atomic single-use Lua `GET`+`DEL`), JWKS ID token verification via `jose` (`iss`, `aud`, `exp`, `nonce`, `email_verified === true`, `sub`).
  - **Account resolution (`src/lib/auth/accounts.ts`):** lookup by `google_sub` → explicit `UPDATE` if found → normal `INSERT` (`pending_mobile`, CSPRNG ID, `mobile_normalized = NULL`) → explicit TiDB error `1062` race handling (zero `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE`).
  - **Server-managed opaque sessions (`src/lib/auth/sessions.ts`):** SHA-256 `token_hash` only, 30-day sliding / 90-day max lifetime, 15-min throttled `last_seen_at`, `HttpOnly` / `SameSite=Lax` / `Secure` (prod) cookies, CSRF `Origin` validation, `GET /api/auth/me`, and `POST /api/auth/logout`.
  - **Hard Stage 3.2 → Stage 3.4 release gate (`src/lib/auth/accessGate.ts`, `src/middleware.ts`, `src/app/api/organize/route.ts`):** Any authenticated session cookie (`pending_mobile` or `active`, valid-looking, invalid, or expired) targeting household pages is redirected `307` to `/auth?gate=stage_3_4`, and any household API request returns `403` JSON (`household_access_disabled`). **Protected API endpoints:** `POST /api/organize` (gated via both Edge middleware and route handler). **Allowed endpoints:** `/api/auth/google/start`, `/api/auth/google/callback`, `/api/auth/me`, `/api/auth/mobile`, `/api/auth/logout`, and unrelated `/api/vip/verify`. Unauthenticated prototype and Demo Mode behavior remains intact.
- **Stage 3.3 completed & approved (`b47a73a` — CI Passed; Release-Gated on Stage 3.4):**
  - Mandatory Indian mobile registration (`src/lib/auth/mobile.ts`, `registerAccountMobile()` in `src/lib/auth/accounts.ts`, `POST /api/auth/mobile`, updated Gujarati-first `/auth` screen).
  - Normalises valid Indian mobile inputs (incl. spaces/hyphens and Gujarati/Devanagari digits) strictly to `+91[6-9]XXXXXXXXX`; enforces global uniqueness via TiDB `uk_accounts_mobile_normalized` (error `1062` → safe `409` `mobile_unavailable` with zero account leakage); conditional atomic `UPDATE` transitions `pending_mobile` → `active` idempotently while preventing overwriting an existing number or reactivating `disabled` accounts.
  - **No OTP verification:** `mobile_verified_at` remains strictly `NULL`; registered mobile numbers are **never** labelled verified.
- **Stages 3.4.2–3.4.6 Account Isolation, Auth Bootstrap, Live Acceptance & Security Hardening *(Merged on `main` `8af54d6` — `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = false`)*:**
  - **Explicit Storage Scope & Satellite Isolation (`69a07f0`):** All 7 personal storage modules (`mainState`, `groceryList`, `mealPlan`, `organizerDailyUsage`, `organizerTodayScans`, `organizerHistory`, `pinLockState`) require explicit `StorageOperationContext` (`src/lib/auth/storageContext.ts`), fail closed on missing/invalid IDs, and use `sangini_acct_<accountId>_<key>` namespaces. Account and Demo startups never invoke legacy migration or destructive clean-start. Async transitions run through epoch-guarded `src/lib/workspaceTransition.ts`.
  - **Auth Bootstrap, SW `v2` & UI Guards (`5cde801`, `97ff6a3`):** `src/lib/auth/authBootstrap.ts` treats server-validated `GET /api/auth/me` (`cache: "no-store"`) as sole identity authority, allows `offline_existing_session` only on genuine network loss for an already-verified in-memory tab (HTTP `500`/`502`/`503` fail closed to `session_error`), immediately locks/clears `storageContextRef` and `authSnapshotRef` on logout/account-switch/bfcache/cross-tab events (preserving local data), and re-validates online on successful logout. `public/sw.js` (`v2`) never caches `/api/*`, `/auth`, or household HTML and falls back strictly to `/offline` (`src/app/offline/page.tsx`, misleading household links removed). `LegacyQuarantineBanner` uses `usePathname()` and renders only in `unauth_local` on non-auth/offline routes.
  - **Official Upstash REST Protocol (`931dd84`, PR #4):** `src/lib/redisAtomic.ts` and `src/lib/auth/oauthRedis.ts` use official Upstash **`POST ${url}` command-array syntax** (`["EVAL", script, numkeys, ...]`, `["SET", key, payload, "EX", ttl]`) — never `POST /eval`.
  - **Strict Redis HTTPS Config & Trusted OAuth Origins (`8af54d6`, Stage 3.4.6):** Single shared `getRedisRestConfig()` validator in `src/lib/redisAtomic.ts` (reused by `oauthRedis.ts` and `env.ts`) strictly enforces valid HTTPS URLs with valid hostnames (no `http://`, userinfo, query, or hash) and non-empty tokens. Google OAuth start/callback routes remove all `req.nextUrl.origin` fallbacks (`503` JSON `no-store` when `APP_ORIGIN` is missing/invalid; `trustedRedirect()` with `no-store` on all errors). CI Redis proxy `scripts/redis-rest-proxy.mjs` uses HTTPS (`NODE_EXTRA_CA_CERTS`).
  - **Stage 3.4.5 Live Acceptance (`931dd84`) & Stage 3.5 Audit (`8af54d6`):** Live Google OAuth (`S256` PKCE, `__Host-sangini_oauth_bind`), mobile registration (`active`, `mobile_verified_at = NULL`), duplicate rejection, SHA-256 session lifecycle & logout revocation, release gate (`307` / `403`), and exact TiDB cleanup (`0` / `0`) passed on `931dd84`; non-mutating spoofed-host OAuth probes, TiDB `--verify-only`, local Redis HTTPS `PING`, and release gate passed on `8af54d6`. Stage 3.5 verdict: **`READY WITH CONDITIONS`**.
  - **Controlled Household Access Activation (Stage 3.5.3):** `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = true` (`src/lib/auth/accessGate.ts`). Only server-validated `active` accounts receive `workspaceAccessEnabled: true` (`GET /api/auth/me`, `POST /api/auth/mobile`), `"Open Sangini"` link on `/auth` (routing through `/` → Option 3 setup or `/home`), and access to `POST /api/organize` (online session check when cookie is present: `401` invalid/expired/revoked, `403` `account_disabled` or `mobile_registration_required`, `503` DB down). Instant rollback kill-switch: revert flag to `false`.
  - **Google Sign-In First Entry & 1-Tap Local Backup (Stage 3.6):** `/` renders localized Google Sign-In primary CTA + Demo Mode secondary CTA; `SanginiProvider` redirects unauthenticated non-Demo visitors on household routes back to `/` to prevent stranded `unauth_local` data. `/profile` mounts `AccountBackupCard` (`src/lib/backup.ts`: `sangini-local-backup-v1`, 7-module strict allowlist, 5 MB cap, non-reversible SHA-256 `accountFingerprint`, Share Sheet → WhatsApp/Drive with download fallback, explicit confirm on restore, immediate-lock Logout).
- **Remaining / Future:** Post-activation manual Chrome/hardware checks (offline reload, `sangini-pwa-v2` Cache Storage, `bfcache`, 2-tab logout, real-phone safe-area/touch verification), OTP verification (future phase), Capacitor native SQLite wrapper (for Play Store isolation from Chrome storage), and optional opt-in Google Drive `appDataFolder` backup (future phase).
