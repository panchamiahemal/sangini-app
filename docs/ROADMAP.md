# Sangini — Roadmap

> Items are only marked **Completed** once implemented and validated with passing type-check and production build. **Phase 3** product direction and **TiDB Cloud Starter (`v8.5.3`)** identity database are approved: Stages 3.1–3.5.3 are implemented on `main`, and **Stage 3.5.3** enabled controlled household access (`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = true` for `active` accounts only; `pending_mobile`, `disabled`, invalid, expired, and revoked sessions remain blocked). Manual Chrome checks (`offline`/Cache Storage, `bfcache`, 2-tab logout) remain pending post-activation verification. Later phases (**Phase 4**, **Phase 5**, and **Future**) remain proposed and subject to further approval.

## Completed
- **Pre-Phase-1 Working Prototype (2026-12-20 – 2026-12-21):** Chat, 7-day seasonal Rasoi, Ghar Hisab with vendor CRUD & bill split, Room Organizer with AI vision/After image & history, Mera Hunar 24h stories, Rewards, Guide, Family Taste Vault, 6-accordion Profile.
- **Phase 1 — New App Shell & Home Dashboard (2026-12-24, `f31e117`):** Gujarati 5-tab bottom navigation, `/home` dashboard, `/earning` entry screen, `PersistentAIButton`, `Noto Sans Gujarati`, safe-area viewport.
- **Phase 1 Stabilisation (2026-12-24, `7135c32`):** Home AI expense preview/confirm/edit flow, local calendar dates, accurate Earning Track B copy, dynamic `<html lang="...">`, keyboard-safe floating AI button, actionable-only notification bell dot.
- **Phase 2 — Rasoi/Hisab Improvements, Security Hardening, Cleanup & PDR (2026-12-24, `30e72b3`):** Upcoming-meal-first Rasoi, saved meal plan & grocery list, Hisab Today's Total + local date fix, HMAC `HttpOnly` VIP sessions, atomic Redis scan limiting, unused asset cleanup (~957 KB), complete `docs/` suite.
- **Phase 2.1 — Data Integrity, Hybrid Onboarding, Financial & Security Stabilisation (2026-12-24, `a25b1d6`):** Clean initial state, Option 3 onboarding foundation, `dateFinance.ts`, UPI removal, PIN privacy masking, security hardening.
- **Phase 2.1.1 — Completion & Integrity Fixes (2026-12-24, `b10adc0`):** Central `persistence.ts` isolating ALL user-specific storage modules across Demo/Normal modes, guarded `resetDemoData()` (Demo Mode only), zero fictional onboarding defaults & food preference deferred to Rasoi, honest offline AI preview, real DOM spotlight `InteractiveMiniTour`, language-aware `SectionGuidanceTip`, persistent PIN cooldown, atomic Redis Lua `EVAL` + production fail-closed for VIP & Organizer, bounded streaming request-body reader & strict ISO-BMFF AVIF validation, and `vitest` regression test suite.
- **Phase 2.1.2 — Final Integrity Corrections (2026-12-24, `83c069f`):** Versioned idempotent legacy migration & quarantine, zero direct storage bypasses outside `persistence.ts`, single atomic Lua `EVAL` reservation in `/api/vip/verify`, removed `"Meera Patel"`/`"Jetpur"`/`"Meera"` runtime defaults, fixed PIN cooldown expiry reset across reloads/resumes, and added 5 focused Vitest suites.
- **Phase 2.1.3 — Migration Failure Safety & Final Verification (2026-12-24, `1f2556c`):** Added explicit `not_started | in_progress | completed | failed` migration states, read-back equality checks on every critical write/delete, `runSafeStartupGate()` hydration blocking with retry UI, 16 fault-injection tests, 5 `/api/organize` route security tests, isolated non-skipping `npm run test:redis` suite, and `.github/workflows/ci.yml` with `redis:7-alpine`.
- **Product Corrections & Offline Readiness (2026-12-24, `5aeff55`):** Added `HomeStaffSection` (no hardcoded Sunita Didi in normal mode), Home Grocery preview synced with Rasoi, and offline PWA (`public/sw.js`, `/offline`, `PwaManager.tsx`).
- **Stage 1 / 1.1 / 1.2 — Clean-Start & Concurrency Hardening (2026-12-24, `133bf1b`, `d60d6ba`, `4de4003`):** Versioned one-time clean-start allowlist, optional pre-auth `accountId` fail-closed scoping, strict clean-start metadata validation, async Web Locks API (`sangini-clean-start-v1`), and strict UTC ISO-8601 validation.
- **Stage 2 — Ghar Hisab & Home Staff Restructuring (2026-12-24, `7b7927f`):** Pure integer-paise vendor ledgers (`ledger.ts`), WhatsApp ledger preview modal, removed Trusted Household Contacts & `vendorGroups`, separated Home Staff onto `/staff`, inactive-staff reactivation confirmation, and conversational Gujarati/Gujlish/English expense confirmation (`expenseIntent.ts`, `ExpenseConfirmCard.tsx`).
- **Stage 2.1 — Financial-Flow Corrections (2026-12-24, `625b983`):** Pure `expenseConfirmFlow.ts` state machine enforcing vendor resolution → `clarify_type` → final `confirm`, synchronous `addExpense()` idempotency, and archived vendor exclusion in legacy `vendor_pick`.
- **Stage 2.2 — Stale `expensesRef` Window Fix (2026-12-24, `f4ebe31`):** Synchronous `ExpenseStoreController` keeping `expensesRef` aligned across add/update/delete/split/rename/replace with zero side effects in React state updaters and no stale-overwriting `useEffect`.
- **Stage 2.3 — Restore Home Staff Attendance Dashboard Card (2026-12-24, `0580387`):** Prominent Gujarati-first `HomeStaffDashboardCard` on `/home` (`min-h-[48px]` touch targets, live Present/Absent/Half Day/Not Marked summary, quick mark with overwrite confirmation, inline Add Staff, compact monthly summary). Verified: 16 test files / 120 passed, migration 23 passed, security 14 passed, `tsc` exit `0`, clean `next build` 22/22 routes.

## Immediate Next Priority (Validation & Pre-Phase-3 Preparation)
- Configure `FOUNDER_VIP_CODE`, `UPSTASH_REDIS_REST_URL`, and `UPSTASH_REDIS_REST_TOKEN` in Vercel Environment Variables.
- Review and approve **Stage 3.1.1** (`docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md`) TiDB schema, session lifetime, legacy data, and deletion policies before starting Stage 3.2. *(TiDB database `sangini_identity` is already created; Google OAuth 2.0 credentials have been obtained by the owner — not yet configured in source/Vercel.)*
- Real Android Chrome & installed PWA field testing (soft keyboard, safe-area insets, voice mic permissions, midnight IST date rollover).
- Execute planned initial pilot validation with homemakers in Jetpur, Gujarat.

## Upcoming & Proposed Future Phases *(Not Yet Implemented)*

### Phase 3 — Authentication-Ready Onboarding & Local Account Isolation
**Status: Controlled Activation Enabled (Stage 3.5.3 — `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = true`, `active` accounts only; Kill-Switch Ready)**

#### Stage 3.1 — Identity Registry & Authentication Architecture
**Status: Approved (`559b8bd`)**
- Technical specification finalised for **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)** in [STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md).

#### Stage 3.2 — Google Authentication & Identity Infrastructure
**Status: Approved & Migrated (`dfd31de`, TiDB `accounts` + `auth_sessions` verified empty)**
- Implemented TiDB TLS pool (`mysql2/promise`), migration SQL (`db/migrations/001_stage_3_2_identity_registry.sql`) & safe verifier/runner (`scripts/migrate-identity.mjs` fixed in `dfd31de`), Google OAuth PKCE `S256` routes (`/api/auth/google/start`, `/api/auth/google/callback`), Upstash Redis single-use OAuth state store, `jose` JWKS verification, explicit `1062` account resolution, revocable SHA-256 sessions (`/api/auth/me`, `/api/auth/logout`), minimal `/auth` screen, and Edge `src/middleware.ts` + `POST /api/organize` hard gate blocking household access for authenticated sessions until Stage 3.4.
- Live TiDB migration executed and verified (`sangini_identity`, TiDB `v8.5.3`, 0 rows, `CHECK` disabled so app-side enforcement mandatory).

#### Stage 3.3 — Mandatory Mobile Number Registration & Account Activation
**Status: Completed & Approved (`b47a73a` — CI Passed; Release-Gated on Stage 3.4)**
- Implemented `src/lib/auth/mobile.ts`, `registerAccountMobile()` (`src/lib/auth/accounts.ts`), `POST /api/auth/mobile`, Gujarati-first `/auth` mobile registration screen, and `src/__tests__/stage-3-3-mobile-registration.test.ts`.
- Normalises Indian mobile numbers to `+91XXXXXXXXXX`, enforces global uniqueness via TiDB `uk_accounts_mobile_normalized` (error `1062`), transitions `pending_mobile` → `active` atomically and idempotently, and prevents overwriting existing numbers or reactivating `disabled` accounts.
- **No OTP verification:** A **registered** mobile number is **not** a **verified** mobile number (`mobile_verified_at` stays `NULL`).
- **Stage 3.4 release gate remains CLOSED** (`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = false`).

#### Stage 3.3 (Remaining) — Preserve and Integrate Hybrid Onboarding (Option 3)
Authentication & mobile activation must precede the existing first-time user onboarding (wired once Stage 3.4 unlocks the workspace). After successful account activation, retain the approved Option 3 flow (matching `src/lib/onboarding.ts` and `src/app/page.tsx`):
1. **Welcome screen:** Gujarati default, Name and optional City (prefill editable Name from Google profile where possible once real OAuth is live).
2. **Meet Sangini AI:** Show a real sample prompt; allow **Skip**.
3. Redirect to `/home`.
4. Show the existing live 3-step `InteractiveMiniTour` (`Next`, `Back`, `Skip`).
5. Keep contextual `SectionGuidanceTip` cards.
6. Preserve **Replay Interactive Tour** in Profile.
- Do **not** reintroduce mandatory family, vendor, expense, or food-preference setup during registration (food preferences remain progressively collected through Rasoi).
- Returning users must not be forced through first-time onboarding again.

#### Stage 3.4 — Account-Scoped Local Data Isolation, Live Acceptance & Security Hardening
**Status: Completed on `main` (`69a07f0`, `5cde801`, `97ff6a3`, `931dd84`, `8af54d6`); Release Gate CLOSED (`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = false`)**
- **Stage 3.4.2 (`69a07f0`, PR #1):** Explicit `PersonalStorageContext` / `StorageOperationContext`, fail-closed scoping across all 7 personal storage modules, non-destructive clean-start verification for account/demo startup, epoch-guarded `workspaceTransition.ts`.
- **Stage 3.4.3 (`5cde801`, PR #2):** Strict `authBootstrap.ts` state machine (`GET /api/auth/me` online identity authority), cross-tab `ACCOUNT_CHANGED`/`AUTH_LOGOUT`/`SESSION_EXPIRED` handling, persistent Gujarati offline-session banner (`PwaManager`), route/auth-guarded `LegacyQuarantineBanner`, and hardened `public/sw.js` (`v2`, `/offline` fallback, `PURGE_HTML_CACHE`).
- **Stage 3.4.4 (`97ff6a3`, PR #3):** Synchronous `storageContextRef`/`authSnapshotRef` lock hardening, logout online re-validation, `/offline` UX fix (removed misleading `/home`, `/rasoi`, `/hisab` links), and 8 acceptance tests (incl. `node:vm` SW execution & 7-module A/B isolation).
- **Stage 3.4.5 (`931dd84`, PR #4):** Fixed Upstash REST API contract to official `POST ${url}` command-array syntax (`["EVAL", ...]`, `["SET", ...]`). Live production acceptance on `https://sangini-app.vercel.app` **PASSED** for Google OAuth (`S256` PKCE + `__Host-sangini_oauth_bind`), mandatory mobile registration (`mobile_verified_at = NULL`), duplicate mobile rejection, SHA-256 session lifecycle & logout revocation, release gate (`307` / `403`), and exact transactional TiDB cleanup (`accounts: 0`, `auth_sessions: 0`).
- **Stage 3.4.6 (`8af54d6`, CI run `51844770924` passed):** Single shared strict HTTPS `getRedisRestConfig()` validator across `redisAtomic.ts`, `oauthRedis.ts`, and `env.ts`; removed all `req.nextUrl.origin` fallbacks from Google OAuth start/callback routes (`503` JSON `no-store` fail-closed); upgraded CI Redis proxy to HTTPS (`NODE_EXTRA_CA_CERTS`); added 7 security regression tests (`24/24` files, `193/193` tests).

#### Stage 3.5.3 — Controlled Household Access Activation
**Status: Activated (Owner Approved — `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = true` for `active` accounts only)**
- Enabled `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = true`, added online active-only session validation on `POST /api/organize` when a session cookie is present, updated `/api/auth/me` & `/api/auth/mobile` `releaseGate` values, and enabled the Gujarati `"સંગીની ખોલો (Open Sangini)"` flow on `/auth` for activated accounts.
- `pending_mobile`, `disabled`, invalid, expired, and revoked sessions remain strictly blocked; rollback restores `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = false` (or promotes `6SmvP97ixMvaPaqpiJEdtHFRkwfR` / `a7d714d`).
- Manual Chrome checks (offline reload, `sangini-pwa-v2` Cache Storage, `bfcache`, 2-tab logout) remain waived/pending post-activation verification.

#### Stage 3.6 — Google Sign-In First Entry, 1-Tap Local Backup/Restore & Mobile UI Polish
**Status: Completed (`main`)**
- Wired `/` as warm localized Welcome + Google Sign-In primary CTA + Demo Mode secondary CTA; added unauthenticated household-route guard redirecting back to `/` (zero stranded `unauth_local` data); routed `/auth` active users through `/` into Option 3 setup or `/home`.
- Added `/profile` `AccountBackupCard` + `src/lib/backup.ts` (1-tap Share Sheet/download backup & validated restore across all 7 personal storage modules, non-reversible fingerprint check, ₹0 local-first).
- Applied mobile-native CSS & interaction polish (`min-h-svh`, `overscroll-behavior: none`, `touch-action: manipulation`, `user-select: none` on controls, explicit transform transitions, inline Google mark, clean non-technical Gujarati copy).
- **Stage 3.6.1 (UI/UX & Transitions Polish):** Added shared compositor-only motion tokens (`--ease-out`, `--ease-in-out`, `--ease-drawer`) with `prefers-reduced-motion` fallbacks, Tailwind `hoverOnlyWhenSupported: true`, coarse-pointer `16px` input anti-zoom rule, `svh`/`dvh` viewport units across all 18 pages, explicit property transitions replacing all 6 `transition-all` usages, smooth sheet/modal/popover/accordion entrances, and smooth keyboard hide/show on `PersistentAIButton`. Completed line-verified audit & prioritized fix plan for Sangini Chat (pending owner approval before modifying chat logic).
- **Next optional milestones:** Capacitor native SQLite wrapper (Play Store storage separate from Chrome) and opt-in Google Drive `appDataFolder` backup.
- Remaining release blockers before general/controlled household-access activation:
  - Interactive live OAuth re-test specifically on `8af54d6` (**NOT RUN**; prior full live pass on `931dd84`).
  - Manual real-browser Chrome checks: Offline reload & `sangini-pwa-v2` Cache Storage (**BLOCKED** by tool policy), `bfcache` `pageshow.persisted` (**NOT RUN**), and 2-tab logout/`ACCOUNT_CHANGED` sync (**NOT RUN**).
  - Controlled Account A/B household workspace switching smoke test & rollback plan (**BLOCKED** while gate is `false`).
  - Option 3 post-activation onboarding check and separate explicit owner activation approval.
- All personal household data remains **local-first** (no cloud household-data database or sync in Phase 3); logout locks without deleting local data.
- Clearly communicate that local data may be lost if browser storage or the device is lost or cleared.
- Do **not** add cloud backup or household-data synchronization in Phase 3.

### Phase 4 — Product Engineering & UX Improvements
- Incremental modularisation of `src/app/chat/page.tsx`.
- Multi-month Hisab comparison charts.
- Unit-aware grocery consolidation.
- Self-hosted Gujarati `.woff2` fonts.

### Phase 5 — Mature Sangini Earning
- Develop the guided learning journey.
- Improve skill and service showcasing.
- Preserve the separation between Sangini and the separate **Sangini Marketplace** product.
- Never promise guaranteed orders, customers, employment, or income.

### Future — Optional Cloud Services
- Optional encrypted household-data backup/sync and cloud media storage (for Hunar & Organizer) remain separate from Phase 3 and require a separate explicit product and privacy decision.
