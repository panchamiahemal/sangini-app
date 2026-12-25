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

### Current Implementation *(As of `0580387`)*
- **No Google OAuth** is implemented.
- **No normal-user authentication** or account registration exists (only server-side founder VIP passcode verification for `/api/organize` via `/api/vip/verify`).
- **No identity registry database** exists (existing Upstash Redis REST integration is strictly for API rate limiting, not user identity storage).
- **Optional `accountId` persistence scoping** exists in `src/lib/persistence.ts` (with fail-closed validation on invalid explicit IDs), **but is not yet wired to authenticated user accounts**.
- **Personal household data remains strictly browser-local** (`localStorage`, separated only by `normal` vs `demo` mode).

### Stage 3.2 Authentication & Identity Infrastructure *(Implemented & Migrated — Release-Gated on Stage 3.4)*
Full technical specification lives in [STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md).
- **Implemented in Stage 3.2 (`65af520`, `5e771c8`, `dfd31de` — `src/lib/auth/*`, `src/app/api/auth/*`, `src/app/auth/page.tsx`, `src/middleware.ts`, `db/migrations/001_stage_3_2_identity_registry.sql`, `scripts/migrate-identity.mjs`):**
  - **TiDB Cloud Starter (`v8.5.3`, MySQL Compatible) TLS connector (`mysql2/promise`)** + safe migration SQL & verifier runner (`npm run db:migrate:identity`, `npm run db:verify:identity`) for exactly two tables (`accounts`, `auth_sessions`). *Initial migration executed and verified on TiDB Cloud Starter `v8.5.3` in Stage 3.2.3.2 (`dfd31de`: `accounts` + `auth_sessions`, `0` rows, `foreign_key_checks = ON`, `tidb_enable_check_constraint = OFF`).*
  - **Google OAuth 2.0 Authorization Code + PKCE (`S256`)** via `GET /api/auth/google/start` & `GET /api/auth/google/callback`; ephemeral `state`, `nonce`, and `code_verifier` stored server-side in Upstash Redis (10-min TTL, atomic single-use Lua `GET`+`DEL`), JWKS ID token verification via `jose` (`iss`, `aud`, `exp`, `nonce`, `email_verified === true`, `sub`).
  - **Account resolution (`src/lib/auth/accounts.ts`):** lookup by `google_sub` → explicit `UPDATE` if found → normal `INSERT` (`pending_mobile`, CSPRNG ID, `mobile_normalized = NULL`) → explicit TiDB error `1062` race handling (zero `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE`).
  - **Server-managed opaque sessions (`src/lib/auth/sessions.ts`):** SHA-256 `token_hash` only, 30-day sliding / 90-day max lifetime, 15-min throttled `last_seen_at`, `HttpOnly` / `SameSite=Lax` / `Secure` (prod) cookies, CSRF `Origin` validation, `GET /api/auth/me`, and `POST /api/auth/logout`.
  - **Hard Stage 3.2 → Stage 3.4 release gate (`src/lib/auth/accessGate.ts`, `src/middleware.ts`, `src/app/api/organize/route.ts`):** Any authenticated session cookie (`pending_mobile` or `active`, valid-looking, invalid, or expired) targeting household pages is redirected `307` to `/auth?gate=stage_3_4`, and any household API request returns `403` JSON (`household_access_disabled`). **Protected API endpoints:** `POST /api/organize` (gated via both Edge middleware and route handler). **Allowed endpoints:** `/api/auth/google/start`, `/api/auth/google/callback`, `/api/auth/me`, `/api/auth/mobile`, `/api/auth/logout`, and unrelated `/api/vip/verify`. Unauthenticated prototype and Demo Mode behavior remains intact.
- **Stage 3.3 implemented (`b47a73a` — Pending CI & Final Closeout; Release-Gated on Stage 3.4):**
  - Mandatory Indian mobile registration (`src/lib/auth/mobile.ts`, `registerAccountMobile()` in `src/lib/auth/accounts.ts`, `POST /api/auth/mobile`, updated Gujarati-first `/auth` screen).
  - Normalises valid Indian mobile inputs (incl. spaces/hyphens and Gujarati/Devanagari digits) strictly to `+91[6-9]XXXXXXXXX`; enforces global uniqueness via TiDB `uk_accounts_mobile_normalized` (error `1062` → safe `409` `mobile_unavailable` with zero account leakage); conditional atomic `UPDATE` transitions `pending_mobile` → `active` idempotently while preventing overwriting an existing number or reactivating `disabled` accounts.
  - **No OTP verification:** `mobile_verified_at` remains strictly `NULL`; registered mobile numbers are **never** labelled verified.
- **Not yet implemented (Stage 3.4 & future):** Option 3 onboarding integration post-activation, OTP verification (future phase), account-scoped `localStorage` wiring across all 7 personal `STORAGE_KEYS`, and cloud household-data sync (out of scope for Phase 3).
