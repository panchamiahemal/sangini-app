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

### Approved Future Design *(Phase 3 — Approved Direction, Not Implemented)*
Full technical specification lives in [STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md) (**Stage 3.1.1 TiDB correction complete — pending final owner approval; implementation has not started**).
- **Authentication:** Google OAuth 2.0 Authorization Code + PKCE (`S256`) with **credentials obtained by owner (not yet configured in source/Vercel)**. Random `state`, `nonce`, and PKCE `code_verifier` are stored **server-side in Upstash Redis** (max 10-min TTL, single-use atomic consume, never in a readable signed cookie or TiDB), paired with server-side JWKS ID token verification (`iss`, `aud`, `exp`, `nonce`, `email_verified === true`). No fake/simulated auth substitutes.
- **Minimal central identity registry (selected provider — NOT yet migrated):** **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)**, instance `sangini-identity`, existing database `sangini_identity`, region Singapore (`ap-southeast-1`). *(Supersedes Stage 3.1 Neon/PostgreSQL recommendation.)* Contains **only** two tables: `accounts` (CSPRNG IDs, `UNIQUE(google_sub)`, `UNIQUE(mobile_normalized)` allowing multiple `NULL`s, `DATETIME(3)` UTC, `mobile_verified_at = NULL` until OTP exists) and `auth_sessions` (SHA-256 `token_hash`, `ON DELETE CASCADE`, standard composite index, throttled `last_seen_at`). Note: TiDB v8.5 defaults `tidb_enable_check_constraint = OFF`, so server-side validation enforces all domain invariants independently. Zero household data stored in TiDB.
- **Upstash Redis role:** Remains strictly for rate limiting, quota reservations, and ephemeral OAuth handshake state — **not** the identity database.
- **Sessions, `pending_mobile` restriction & security:** Server-managed revocable opaque tokens in `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookies; `pending_mobile` sessions allowed **only** for mobile registration, registration status, and logout; `disabled` accounts rejected and never reactivated via mobile registration; `Origin` CSRF checks; rate limiting + generic `409` responses mitigate automated probing; client-provided `accountId` never trusted; 4-digit PIN lock never reused as authentication.
- **Hard release gate (Stage 3.2 → 3.4):** Ordinary users must **not** access household features until Stage 3.4 local account isolation wires all 7 personal `STORAGE_KEYS` (`sangini_acct_<accountId>_<normalKey>`); never expose unscoped pre-auth data to an authenticated account.
- **Onboarding order:** Authentication & mandatory unique mobile registration → existing **Option 3 Hybrid Onboarding** (`src/lib/onboarding.ts`, `src/app/page.tsx`) with optional Google-prefilled editable Name → `/home` + live 3-step `InteractiveMiniTour`.
- **Account-scoped local persistence:** Logout/switching locks the previous workspace without deleting local data; returning on the same device restores it; new devices start empty; offline access must not bypass authentication. No cloud household-data sync in Phase 3.
