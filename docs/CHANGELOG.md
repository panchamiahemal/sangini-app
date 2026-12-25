# Sangini — Changelog

All dates and commit references below are verified from `git log` in `G:\Projects\Sangini App\Prototype`.

---

## Stage 3.6.1 — Cross-Page UI/UX, Motion Tokens & Mobile-Native Polish — 2026-12-26
- **Status:** Implemented locally (pending owner review & push). **Sangini Chat logic fixes are documented in the review plan (`sangini_chat_fix_plan.md`) and intentionally NOT applied yet.**
- **Motion & Mobile-Native CSS (`src/app/globals.css`, `tailwind.config.ts`):**
  - Added semantic motion tokens (`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`).
  - Added compositor-only (`transform` + `opacity`) entrance utilities (`.sangini-page-enter`, `.sangini-sheet-enter`, `.sangini-modal-enter`, `.sangini-popover-enter`, `.sangini-backdrop-enter`, `.sangini-fade-enter`) with `transform-origin: top right` on trigger-anchored popovers and `@media (prefers-reduced-motion: reduce)` opacity-only fallbacks.
  - Added coarse-pointer `16px` input font-size rule (`@media (pointer: coarse)`) to prevent iOS Safari focus auto-zoom without disabling pinch zoom.
  - Enabled `future: { hoverOnlyWhenSupported: true }` in `tailwind.config.ts` (Tailwind v3) to eliminate sticky touch `:hover` states globally.
- **Viewport & Explicit Property Transitions (All 18 Pages + Shared Shell/Overlays):**
  - Replaced remaining `min-h-screen` / `h-screen` / `max-h-[90vh]` / `max-h-[88vh]` with `min-h-svh`, `min-h-dvh`, `h-[100dvh]`, `max-h-[90dvh]`, and `max-h-[88dvh]` across `layout.tsx`, `lib/store.tsx`, `page.tsx`, `auth`, `home`, `rasoi`, `hisab`, `earning`, `profile`, `staff`, `organizer`, `hunar`, `rewards`, `guide`, `communities`, `chats`, `chat` (thread view CSS only), and `story/[id]`.
  - Replaced all 6 `transition-all` occurrences (`profile/page.tsx` toggle thumbs using `translate-x-[18px]`, `PinLockOverlay.tsx` PIN dots, `InteractiveMiniTour.tsx` spotlight/callout) with explicit compositor properties.
  - Upgraded `BottomNav.tsx` (explicit `transition-[transform,color]`, active pill transition, `active:scale-[0.96]`), `PersistentAIButton.tsx` (smooth opacity/transform hide on soft-keyboard focus instead of abrupt unmount), `LanguagePickerSheet.tsx` (sheet slide-in + `pb-safe-nav`), `PinLockOverlay.tsx` (modal scale/fade), `InteractiveMiniTour.tsx` (wrapped inner modal so animation transform never collides with `-translate-x-1/2`), `profile/page.tsx` (accordion fade + member sheet), `hisab/page.tsx` (3 bottom sheets), `organizer/page.tsx` (sponsor modal), and `chat/page.tsx` (CSS-only popover + sheet transitions).

## Stage 3.6 — Google Sign-In First Entry, 1-Tap Local Backup/Restore & Mobile UI Polish — 2026-12-26
- **Status:** Implemented & verified on `main`. **`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH` remains `true` (`active` accounts only).** Zero cloud household storage or sync added (still 100% local-first, ₹0 cost).
- **Added:**
  - `src/lib/backup.ts` — account-scoped local backup/restore (`sangini-local-backup-v1`, 5 MB limit, strict 7-module allowlist, `mainState` structural check, non-reversible SHA-256 `accountFingerprint` warning on cross-account restore, zero raw `accountId` in JSON, native Share Sheet → WhatsApp/Drive with file download fallback).
  - `src/components/profile/AccountBackupCard.tsx` — Gujarati-first Account & Backup card inside `/profile` (Google email, offline-logout honesty notice, OTP-pending / no-cloud-backup notice, Backup, Restore with explicit confirm, Logout; Demo Mode shows Sign-In + Exit Demo without backup).
  - `src/components/auth/GoogleSignInMark.tsx` — reusable inline Google brand mark SVG.
  - `src/__tests__/stage-3-6-backup-and-entry.test.ts` — 4 tests covering backup isolation/validation/cross-account flag/invalid payloads + `<WelcomeOnboardingPage />` and `<AccountBackupCard />` renders.
- **Modified:**
  - `src/app/page.tsx` — warm Gujarati Welcome screen with **localized** primary Google Sign-In CTA (`googleCta` across all 7 language codes) + secondary Demo button; removed unauthenticated `/chat` shortcut; auto-routes signed-in new users into Option 3 setup and returning users to `/home`.
  - `src/app/auth/page.tsx` — routes activated users via `"સંગીની ખોલો (Open Sangini)"` to `/` (handles both new and returning users); removed raw `(Stage 3.4)` dev jargon from gate banner; added Google brand mark & mobile press polish.
  - `src/lib/store.tsx` — redirects unauthenticated non-Demo visitors away from household routes back to `/` (prevents stranded `unauth_local` data); exposes `authEmail` and `hydrateFromStorage`.
  - `src/app/profile/page.tsx` — renders `<AccountBackupCard />` near the top of Profile.
  - `src/app/globals.css`, `src/app/page.tsx`, `src/app/auth/page.tsx`, `src/app/offline/page.tsx` — mobile-native polish (`min-h-svh`, `overscroll-behavior: none`, `touch-action: manipulation`, `user-select: none` on controls, explicit `transition-[transform,background-color] duration-150`, `active:scale-[0.97]`).

## Stage 3.5.3 — Controlled Household Access Activation — 2026-12-26 *(Owner Authorized)*
- **Status:** Activated **`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = true`** directly on `main` (controlled production activation; `active` accounts only). Manual browser checks for offline reload / `sangini-pwa-v2` Cache Storage, `bfcache`, and 2-tab logout remain waived/pending post-activation verification.
- **Modified:**
  - `src/lib/auth/accessGate.ts` — set `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = true`; updated comments to document active-only access and instant kill-switch rollback (`false`).
  - `src/app/api/organize/route.ts` — added online session validation whenever a Sangini auth cookie is present: allows **only `active`**, returns `401` (cookie cleared) for invalid/expired/revoked, `403` `account_disabled` (cookie cleared) for `disabled`, `403` `mobile_registration_required` for `pending_mobile`, and `503` on DB error (fail closed). Unauthenticated prototype/Demo Mode requests (no cookie) remain unchanged.
  - `src/app/api/auth/me/route.ts` & `src/app/api/auth/mobile/route.ts` — return `releaseGate: "enabled"` when `workspaceAccessEnabled === true` (remains `"stage_3_4_required"` for `pending_mobile`).
  - `src/app/auth/page.tsx` — updated `handleMobileSubmit` to use server-returned `data.workspaceAccessEnabled`; renders Gujarati `"સંગીની ખોલો (Open Sangini)"` link to `/home` for `active` accounts when enabled.
  - `src/middleware.ts` — updated release-gate/kill-switch comments.
  - Tests updated for controlled activation: `stage-3-2-auth.test.ts` (added `POST /api/organize` online role checks for short/expired/disabled/`pending_mobile`/DB-down/`active`), `stage-3-3-mobile-registration.test.ts`, `stage-3-4-2-storage-isolation.test.ts`, `stage-3-4-3-auth-workspace.test.ts`, `stage-3-4-3-ui-guards.test.ts`, `stage-3-4-4-acceptance.test.ts` (added `pending_mobile` `/api/auth/me` check), and `stage-3-4-6-auth-hardening.test.ts`.
- **Rollback Plan:** Revert `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH = false` (or promote previous gate-closed Vercel deployment `6SmvP97ixMvaPaqpiJEdtHFRkwfR` / `a7d714d`). No TiDB schema/data, Redis config, or local-first household architecture changes.

## Stage 3.5 — Release Readiness Audit — 2026-12-26 *(Audit Only on `8af54d6`)*
- **Status:** **READY WITH CONDITIONS** (for controlled pilot / staged activation decision; **NOT READY** for unguarded general public activation). **`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH` remains `false`.**
- **Verified Live (read-only, zero accounts created):** `GET /api/auth/me` (`200`, `no-store`, `authConfigured: true`, `workspaceAccessEnabled: false`), spoofed `x-forwarded-host` ignored on `GET /api/auth/google/start` (`307` `accounts.google.com`, `S256`, `__Host-sangini_oauth_bind` cookie) and invalid `GET /api/auth/google/callback` (`307` `/auth?error=invalid_state`), `GET /home` (`307 /auth?gate=stage_3_4`), `POST /api/organize` (`403 household_access_disabled`), `/sw.js` `v2`, `/offline` (no `/home`, `/rasoi`, `/hisab` links), TiDB `--verify-only` (`PASSED`, `accounts: 0`, `auth_sessions: 0`, `foreign_key_checks: ON`, `tidb_enable_check_constraint: OFF`), and local Upstash Redis HTTPS `POST / ["PING"]` (`200 PONG`).
- **Remaining / Not Run / Blocked:** Interactive live OAuth re-test on `8af54d6` (**NOT RUN**, prior full live pass was on `931dd84`), live browser offline reload & `sangini-pwa-v2` Cache Storage (**BLOCKED** by tool policy; needs manual Chrome check), `bfcache` `pageshow.persisted` (**NOT RUN**), 2-tab logout/`ACCOUNT_CHANGED` (**NOT RUN**), live interactive A/B household switching (**BLOCKED** while gate is `false`), controlled A/B smoke-test & rollback plan, and Option 3 post-activation onboarding check.

## Stage 3.4.6 — Redis HTTPS Config Validation & Trusted OAuth Redirects — 2026-12-26 (`8af54d6`)
- **Status:** Completed & pushed directly to `main` (`8af54d6`); GitHub Actions CI run `51844770924` passed. **`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH` remains `false`.**
- **Modified:**
  - `src/lib/redisAtomic.ts` — added single shared `getRedisRestConfig()` validator strictly enforcing valid HTTPS URLs with valid hostnames (rejecting missing/empty values, `http://`, malformed URLs, unsupported protocols, embedded userinfo, query strings, and hash fragments) and non-empty tokens; reused by `isRedisConfigured()`, `atomicReserveVipAttempt()`, `evalRedis()`, `redisGetInt()`, and `redisDelete()`.
  - `src/lib/auth/oauthRedis.ts` & `src/lib/auth/env.ts` — reused shared `getRedisRestConfig()` / `isRedisConfigured()`, removing duplicate validation.
  - `src/app/api/auth/google/start/route.ts` & `src/app/api/auth/google/callback/route.ts` — removed all `req.nextUrl.origin` fallbacks; missing/invalid `APP_ORIGIN` fails closed with `503` JSON (`no-store`, no `Location` header, binding cookies cleared on callback); all error redirects strictly use `config.appOrigin` with `Cache-Control: no-store`.
  - `scripts/redis-rest-proxy.mjs` & `.github/workflows/ci.yml` — upgraded CI Redis test bridge to HTTPS (`https://127.0.0.1:8079`) with an ephemeral self-signed cert via `NODE_EXTRA_CA_CERTS` (zero `http:` exceptions in `getRedisRestConfig()`).
- **Added:** `src/__tests__/stage-3-4-6-auth-hardening.test.ts` (7 test groups covering 19 invalid Redis config states, zero `fetch()` on invalid config, spoofed `Host` / `X-Forwarded-Host` / request origin, PKCE/nonce/binding/replay regressions, and `HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH === false`).
- **Verification:** `npm run test` (24 files, 193/193 passed), `npx tsc --noEmit`, `npm run build` (23/23 static pages, `Middleware` `34.7 kB`), `git diff --check`.

## Stage 3.4.5 — Upstash REST API Fix & Live Production Acceptance — 2026-12-26 (`931dd84`, PR #4, commit `ca39aa4`)
- **Status:** Upstash REST API fix merged to `main` (`931dd84`) and deployed to `https://sangini-app.vercel.app`. Live OAuth, mobile registration, duplicate rejection, session lifecycle, logout revocation, release gate, and exact TiDB cleanup **PASSED**. **`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH` remains `false`.**
- **Root-Cause Fix (`ca39aa4` — PR #4):**
  - Updated `src/lib/redisAtomic.ts` (`atomicReserveVipAttempt`, `evalRedis`) and `src/lib/auth/oauthRedis.ts` (`storeOAuthHandshake`, `consumeOAuthHandshake`) from legacy `POST ${url}/eval` / `POST ${url}/set/...` to Upstash's official **`POST ${url}` command-array API** (`["EVAL", script, numkeys, ...]`, `["SET", key, payload, "EX", ttl]`), stripping trailing slashes. Live Upstash previously rejected `/eval` with HTTP `400 ERR wrong number of arguments for 'eval' command`.
  - Updated CI proxy `scripts/redis-rest-proxy.mjs` and contract tests (`organize-route-security.test.ts`, `security-validation.test.ts`, `stage-3-2-auth.test.ts`, `vip-rate-limit.test.ts`) to match `POST /` command-array syntax.
- **Live Production Acceptance (`https://sangini-app.vercel.app`, `sangini_identity` baseline `0` / `0`):**
  - **PASS:** Google OAuth (`GET /api/auth/google/start` → `307` `accounts.google.com`, PKCE `S256`, `state`/`nonce`, `__Host-sangini_oauth_bind` `HttpOnly`/`Secure`/`SameSite=Lax`/`Max-Age=600`, `Cache-Control: no-store`; invalid callback → `307 /auth?error=invalid_state`; real Google sign-in completed).
  - **PASS:** Mandatory Indian mobile registration (`active` transition, distinct valid `+91` E.164, `mobile_verified_at` strictly `NULL`).
  - **PASS:** Duplicate mobile rejection (confirmed live; extra test account remained `pending_mobile` with no mobile saved).
  - **PASS:** Session lifecycle (64-char SHA-256 hex `token_hash` only, 30-day TTL, live logout revocation sets `revoked_at`, `no-store` on `/api/auth/me`).
  - **PASS:** Release gate (`GET /home` with auth cookie → `307 /auth?gate=stage_3_4`; `POST /api/organize` → `403 household_access_disabled`; `workspaceAccessEnabled: false`).
  - **PASS:** Exact transactional cleanup (deleted only the 3 disposable test accounts & 3 revoked sessions created in this run; verified post-cleanup `accounts: 0`, `auth_sessions: 0`, schema unchanged).
- **Not Run / Blocked in Stage 3.4.5:** Live interactive browser verification for Account A/B household switching (**BLOCKED** while release gate is `false`), offline-reload/SW cache check (**BLOCKED** by tool policy), `bfcache` (`pageshow.persisted`) (**NOT RUN**), and 2-tab logout/`ACCOUNT_CHANGED` sync (**NOT RUN**).
- **Verification:** Live Upstash smoke test (`1 → 2 → -1`, `SET OK`, single-use consume + replay `null`), `npm run test` (23 files, 186/186 passed), `npx tsc --noEmit` (`TSC_OK`), `npm run build` (23/23 static pages, `Middleware` `34.7 kB`), `git diff --check` (`DIFF_CHECK_OK`).

## Stage 3.4.4 — Acceptance Hardening & Offline UX Fix — 2026-12-25 (`97ff6a3`, PR #3, commit `af74ca7`)
- **Status:** Merged to `main` (`97ff6a3`). **`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH` remains `false`.**
- **Modified:**
  - `src/lib/workspaceTransition.ts` — `executeLockAndClearWorkspace()` synchronously resets `storageContextRef.current = UNAUTH_LOCAL_STORAGE_CONTEXT`.
  - `src/lib/store.tsx` — synchronously updates `authSnapshotRef.current` on lock/bfcache/cross-tab/logout transitions and re-validates via `bootstrapAuthAndWorkspace({ allowOfflineExisting: false })` on successful logout so the app exits the checking screen cleanly.
  - `src/app/offline/page.tsx` — removed misleading `/home`, `/rasoi`, and `/hisab` links; updated Gujarati copy to state an internet connection is required to verify the account and open Sangini, with a `ફરી પ્રયાસ કરો` reload button.
- **Added:** `src/__tests__/stage-3-4-4-acceptance.test.ts` (8 behavioral tests: all 7 personal storage modules A/B/Demo/legacy isolation, invalid/forged account IDs, stale async races, real `public/sw.js` execution inside `node:vm`, mocked `GET /api/auth/me` & `POST /api/auth/logout`, `LegacyQuarantineBanner` non-mutation, and `<OfflinePage />` render check).
- **Verification:** `npm run test` (23 files, 186/186 passed), `npx tsc --noEmit`, `npm run build` (23/23 static pages), `git diff --check`.

## Stage 3.4.3 — Auth Bootstrap, Account Workspace Wiring & SW Hardening — 2026-12-25 (`5cde801`, PR #2)
- **Status:** Merged to `main` (`5cde801`; includes `5d67675`, `1e4cfee`, `54f7c5e`). **`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH` remains `false`.**
- **Added:** `src/lib/auth/authBootstrap.ts` (strict `checking | unauthenticated | authenticated_blocked | authenticated_ready | offline_existing_session | session_error` state machine; only genuine network errors retain an already-verified in-memory tab session; HTTP `500`/`502`/`503` fail closed to `session_error`; immediate-lock logout; cross-tab `AUTH_LOGOUT`/`ACCOUNT_CHANGED`/`SESSION_EXPIRED` handler ignoring forged fields), `src/__tests__/stage-3-4-3-auth-workspace.test.ts`, and `src/__tests__/stage-3-4-3-ui-guards.test.ts` (zero-dep `react-dom/server` component tests + `vitest.config.ts` `oxc.jsx.runtime: "automatic"`).
- **Modified:** `src/lib/store.tsx`, `src/lib/workspaceTransition.ts`, `src/app/auth/page.tsx` (`ACCOUNT_CHANGED` broadcast after verified session), `src/components/PwaManager.tsx` (persistent Gujarati offline-session banner until online revalidation completes), `src/components/LegacyQuarantineBanner.tsx` (`usePathname()` + pure `shouldShowLegacyQuarantineBanner()` hidden on `/auth`, `/auth/*`, `/offline`, non-`unauthenticated` phases, and Demo/Account contexts; copy updated to `"Keep in Local Prototype"`), and `public/sw.js` (`v2`: never caches `/api/*`, `/auth`, or household HTML; offline navigation strictly falls back to `/offline`; supports `PURGE_HTML_CACHE`).

## Stage 3.4.2 — Storage Scope Authority & Satellite Isolation — 2026-12-25 (`69a07f0`, PR #1)
- **Status:** Merged to `main` (`69a07f0`; includes `7a4b945`, `5cb66f5`, `ddf7795`, `c9de6d9`, `69f8c05`). **`HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH` remains `false`.**
- **Summary:** Introduced explicit discriminated `PersonalStorageContext` / `StorageOperationContext` (`src/lib/auth/storageContext.ts`), fail-closed scoped read/write/remove helpers across all 7 personal storage modules (`mainState`, `groceryList`, `mealPlan`, `organizerDailyUsage`, `organizerTodayScans`, `organizerHistory`, `pinLockState`), read-only `verifyCleanStartSafetyStateOnly()` for account/demo startup (never runs destructive clean-start or legacy migration), SSR `storage_unavailable` semantics, production `APP_ORIGIN` fail-closed `503` on `/api/auth/logout`, and extracted epoch-guarded `src/lib/workspaceTransition.ts` orchestration (`executeHydrateFromStorage`, `executeEnterDemoMode`, `executeExitDemoMode`, `executeLockAndClearWorkspace`) with deterministic race and Demo-entry failure consistency tests.

## Stage 3.3 — Mandatory Mobile Number Registration & Account Activation — 2026-12-25 (`b47a73a`, parent `dfd31de`)
- **Status:** Committed & pushed (`b47a73a`); pending final CI/review closeout. **Stage 3.4 release gate remains CLOSED.**
- **Summary:** Implemented mandatory Indian mobile-number registration and `pending_mobile` → `active` account activation over the existing TiDB `accounts` table (zero new tables or migrations). **Registered mobile is NOT verified mobile (`mobile_verified_at` remains `NULL`; OTP deferred).**
- **Added:**
  - `src/lib/auth/mobile.ts` — Pure Indian mobile normalisation & validation (`normalizeIndianMobile`, `isValidIndianE164Mobile`) rejecting control characters (`CR/LF/NUL/tabs`), supporting Gujarati/Devanagari digits and harmless spaces/hyphens → `+91[6-9]XXXXXXXXX`.
  - `src/app/api/auth/mobile/route.ts` — `POST /api/auth/mobile` with fail-closed production `APP_ORIGIN` CSRF validation, online session validation (`getIdentityDb()` inside `try/catch`, ignores client `accountId`), Upstash Redis throttling (wrapped in `try/catch` → `503` on failure), 1 KB bounded body read, `Cache-Control: no-store`, and generic `409` duplicate responses preserving the session.
  - `src/__tests__/stage-3-3-mobile-registration.test.ts` — 10 tests covering normalisation, activation, `1062` conflicts, concurrency, idempotency, overwrite protection, disabled/invalid states, API security, `413` body limit, Redis `429`/`503`, missing production `APP_ORIGIN`, `getIdentityDb()` throw, and Stage 3.4 release gate.
- **Modified:** `src/lib/auth/accounts.ts` (`registerAccountMobile`), `src/app/auth/page.tsx` (Gujarati-first mobile registration UI with loading/error/success states, preserving logout retry, zero full mobile display after save, explicit non-verified status), and `docs/`.
- **Local Verification:** `npm run test` (19 files, 152/152 passed), `npx tsc --noEmit` (exit `0`), `npm run build` (23/23 static pages + `/api/auth/mobile` + Edge `Middleware` `34.7 kB`, exit `0`), `git diff --check` (exit `0`). *(Vercel deployment completed for `b47a73a`; end-to-end live OAuth/mobile testing not yet executed.)*

## Stage 3.2.3.1 / 3.2.3.2 — SQL Splitter Fix & Initial TiDB Migration — 2026-12-25 (`dfd31de`)
- Fixed `splitSqlStatements()` in `scripts/migrate-identity.mjs` (comment lines stripped before splitting on `;`, single-quoted string literals preserved) and added `src/__tests__/migrate-sql-splitter.test.ts`.
- Executed and verified initial migration on TiDB Cloud Starter `v8.5.3` (`sangini_identity`: `accounts` + `auth_sessions`, `0` rows, `foreign_key_checks = ON`, `tidb_enable_check_constraint = OFF`).

## Stage 3.2 — Google Authentication & Identity Infrastructure — 2026-12-25 (`65af520`, `5e771c8`)
- **Summary:** Implemented server-side Google OAuth 2.0 (`S256` PKCE), TiDB Cloud Starter `v8.5.3` connectivity (`mysql2/promise`), version-controlled schema migration & verifier, Upstash Redis single-use OAuth state store, `jose` JWKS verification, opaque revocable SHA-256 sessions, minimal `/auth` page, `.env.example`, and a hard Edge `src/middleware.ts` gate blocking household routes until Stage 3.4. **Mobile registration (Stage 3.3), OTP (future), and local account isolation (Stage 3.4) are NOT implemented.**
- **Added:**
  - `db/migrations/001_stage_3_2_identity_registry.sql` & `scripts/migrate-identity.mjs` — Exact `accounts` + `auth_sessions` DDL (no household data, no `INSERT IGNORE` / `ON DUPLICATE KEY UPDATE`) and safe runner/verifier (`npm run db:migrate:identity`, `npm run db:verify:identity`).
  - `src/lib/auth/` — `env.ts`, `crypto.ts`, `db.ts`, `schema.ts`, `oauthRedis.ts`, `googleOidc.ts`, `accounts.ts`, `sessions.ts`, `accessGate.ts`.
  - `src/app/api/auth/` — `google/start/route.ts`, `google/callback/route.ts`, `me/route.ts`, `logout/route.ts`.
  - `src/middleware.ts` & `src/app/auth/page.tsx` — Minimal Google Sign-In / pending-registration / Stage 3.4 gate UI and Edge middleware redirecting authenticated session cookies away from household routes.
  - `.env.example` (placeholders only) & `src/__tests__/stage-3-2-auth.test.ts` (16 tests covering DB schema/errors/`1062` race, PKCE S256 RFC 7636 vector, Redis atomic consume/replay/expiry, cryptographic ID token verification via local JWKS, sessions/revocation/throttling/CSRF, and hard release gate).
- **Modified:** `package.json` / `package-lock.json` (added `mysql2`, `jose`; scripts `test:auth`, `db:migrate:identity`, `db:verify:identity`) and `docs/`.
- **Verification:** `npm run test` (17 files, 136/136 passed), `npm run test:migration` (23/23), `npm run test:security` (14/14), clean `npm run build` (23/23 static build entries + Edge `Middleware` `34.5 kB`, exit `0`). *(Historical Stage 3.2 note: live TiDB migration was subsequently executed and verified in Stage 3.2.3.2 on `dfd31de`, and Stage 3.3 mobile registration was implemented in `b47a73a`.)*

## Stage 3.1.1 — TiDB Architecture Correction & Security Finalisation — 2026-12-25 (`559b8bd`)
- **Summary:** Updated Stage 3.1 architecture from Neon/PostgreSQL to the owner-selected **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)** identity database (`sangini-identity` / `sangini_identity`, Singapore `ap-southeast-1`), finalised Upstash Redis PKCE/state/nonce security, and recorded that Google OAuth 2.0 credentials have been obtained (not configured). Zero application code, tables, dependencies, or credentials changed.
- **Updated (`docs/` only):**
  - `docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md` — Rewrote schema in verified TiDB v8.5.3 MySQL syntax (`VARCHAR`/`CHAR`, `DATETIME(3)` UTC, `UNIQUE` allowing multiple `NULL`s, GA foreign keys with `ON DELETE CASCADE`, standard composite index instead of partial index, explicit `tidb_enable_check_constraint = OFF` caveat requiring server-side validation, lookup by `google_sub` + normal `INSERT` + explicit error `1062` handling instead of blanket `INSERT IGNORE`/`ON DUPLICATE KEY UPDATE`, conditional atomic mobile `UPDATE`); kept PKCE `code_verifier`/`state`/`nonce` strictly server-side in Upstash Redis (10-min TTL, atomic single-use consume); restricted `pending_mobile` sessions; enforced state-aware registration (`disabled` never reactivated); enforced Stage 3.2 → Stage 3.4 release gate covering all 7 unscoped personal keys; recorded Google OAuth creds obtained (outside Git).
  - `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, `docs/SANGINI_PRODUCT_DESIGN_AND_TECHNICAL_REPORT.md` — Replaced Neon/PostgreSQL with TiDB Cloud Starter `v8.5.3` and aligned OAuth/security status.
  - `docs/DECISION_LOG.md` — Marked `ADR-025` superseded and appended `ADR-027` (`Selected (Impl Pending)`).
- **Scope:** Documentation only. Does **not** start Stage 3.2 or modify any code, DB, or Vercel env vars.

## Stage 3.1 — Identity Registry & Authentication Architecture — 2026-12-24 (`a634c98`)
- **Summary:** Completed Stage 3.1 architecture specification (no code, DB, OAuth, or session implementation). Evaluated managed database providers, defined the minimal identity registry schema, registration/session lifecycle, and local account-isolation architecture.
- **Added:**
  - `docs/STAGE_3_1_IDENTITY_ARCHITECTURE.md` — Verified current repo findings, minimal `accounts` + `auth_sessions` schema, provider comparison table recommending **Neon Serverless PostgreSQL** (pending owner approval; Upstash Redis retained strictly for rate limiting), 10-step OAuth + mobile registration lifecycle, server-managed session/security design, local `accountId` isolation design over `src/lib/persistence.ts`, and owner approval checklist.
- **Updated (`docs/` only):**
  - `docs/ARCHITECTURE.md` — Linked Stage 3.1 spec and updated the Approved Future Design summary.
  - `docs/ROADMAP.md` — Marked Stage 3.1 as *Architecture Documented — Pending Owner Approval (Not Implemented)*; Stage 3.2 remains blocked pending approval & Google OAuth credentials.
  - `docs/DECISION_LOG.md` — Appended `ADR-024` (identity registry & session architecture) and `ADR-025` (Neon Serverless Postgres recommendation; reject Upstash Redis as identity DB), both marked `Pending Approval`.
  - `docs/SANGINI_PRODUCT_DESIGN_AND_TECHNICAL_REPORT.md` — Updated Stage 3.1 references and provider recommendation status.
- **Scope:** Strictly documentation only; zero application source code changed. Does **not** authorise Stage 3.2.

## Documentation — Official Phase 3 Roadmap Revision — 2026-12-24 (`1b59be3`)
- **Summary:** Documentation-only update revising the official Phase 3–5 roadmap to place authentication-ready onboarding and local account isolation ahead of Phase 4 engineering improvements, clearly separating approved product requirements from unimplemented work.
- **Updated (`docs/` only — no application source code changed):**
  - `docs/ROADMAP.md` — Moved authentication-ready onboarding and local account isolation into **Phase 3** (Stages 3.1–3.4: *Approved Product Direction — Not Implemented*; detailed technical design & identity DB provider pending), shifted engineering/UX work to **Phase 4**, **Sangini Earning** maturity to **Phase 5**, and optional encrypted backup/sync/cloud media to **Future**.
  - `docs/DECISION_LOG.md` — Appended `ADR-018` through `ADR-023` covering:
    - Google OAuth as the intended authentication method (pending OAuth 2.0 Web Client ID & Client Secret; no fake/simulated login).
    - Mandatory Indian mobile number with global database-level uniqueness (safe conflict errors, retry-safe registration).
    - Minimal central identity registry storing identity/registration metadata only (database provider undecided; Upstash Redis rate-limiter not assumed to be an identity database).
    - OTP verification explicitly deferred (mobile numbers remain unverified until OTP exists).
    - Authentication preceding existing Hybrid Onboarding (Option 3) without mandatory family/vendor/expense/food forms.
    - Local-first, account-scoped household data architecture (no cloud household-data sync in Phase 3; logout locks workspace without deleting local data).
  - `docs/ARCHITECTURE.md` — Added explicit **Current Implementation** vs. **Approved Future Design** section documenting zero implemented OAuth/identity-registry/account-wiring today alongside the approved Phase 3 target design.
  - `docs/SANGINI_PRODUCT_DESIGN_AND_TECHNICAL_REPORT.md` — Updated authentication/registration status, Option 3 onboarding integration, local-first account isolation, and revised Phase 3–5 roadmap references while preserving verified Stage 2.3 implementation and test history.
- **Scope:** Documentation only; zero code, auth, persistence, database, PWA, or UI changes. Phase 3 implementation has **not** started.

## Stage 2.3 — 2026-12-24 (`0580387`)
- **Summary:** Restored the prominent **Home Staff (`ઘરનો સ્ટાફ`)** Attendance card on the `/home` dashboard while keeping Home Staff separate from Ghar Hisab vendor ledgers and reusing all existing attendance store/summary logic.
- **Added:**
  - `src/components/home/HomeStaffDashboardCard.tsx` — Gujarati-first, mobile-first (`min-h-[48px]` touch targets) Home Dashboard card displaying Today's Attendance Summary (Present / Absent / Half Day / Not Marked), active staff-wise quick attendance with duplicate protection and intentional overwrite confirmation, inline Quick Add Staff form, link to `/staff`, compact monthly attendance summary (no invented salary figures), loading skeleton, friendly empty state, and feedback banners.
- **Modified:**
  - `src/lib/homeStaff.ts` — Added `getTodayStaffAttendanceStatus()` and `computeHomeStaffDashboardSummary()` (reusing `calculateStaffAttendanceSummary()` and `normalizeText()`, strictly excluding inactive and soft-deleted staff).
  - `src/app/home/page.tsx` — Rendered `<HomeStaffDashboardCard />` prominently inside the main dashboard content (right after `<HouseholdQuickActions />`).
  - `src/__tests__/home-staff.test.ts` — Added 3 tests (empty state, active summary/inactive exclusion/monthly totals, quick mark/duplicate prevention/intentional overwrite/history preservation).
- **Protected files untouched:** `src/lib/store.tsx`, `src/lib/persistence.ts`, `src/lib/startupGate.ts`, `src/app/hisab/page.tsx`, `src/app/staff/page.tsx`, `src/components/hisab/HomeStaffSection.tsx`, `src/components/chat/StaffAttendanceChatCard.tsx`.
- **Verification:** `npx tsc --noEmit` (exit `0`), `npm run test` (16 files, 120/120 passed), `npm run test:migration` (2 files, 23/23 passed), `npm run test:security` (3 files, 14/14 passed), clean `npm run build` (22/22 routes, exit `0`), `git diff --check` (exit `0`).

## Stage 2.2 — 2026-12-24 (`f4ebe31`)
- **Summary:** Eliminated the stale `expensesRef` window across `updateExpense()`, `deleteExpense()`, `splitExpense()`, and vendor renames by introducing a synchronous `ExpenseStoreController` with zero side effects inside React state updaters and removing the stale-overwriting `useEffect`.
- **Modified:**
  - `src/lib/expenseConfirmFlow.ts` — Added pure reducers (`applyUpdateExpense`, `applyDeleteExpense`, `applySplitExpense`, `applyVendorRenameToExpenses`) and `createExpenseStoreController()`.
  - `src/lib/store.tsx` — Removed the `useEffect` syncing older committed `state.expenses` back into `expensesRef`; routed all expense mutations (`hydrateFromStorage`, `addExpense`, `updateExpense`, `deleteExpense`, `splitExpense`, `updateVendor`, `resetDemoData`, `enterDemoMode`, `exitDemoMode`) through `expenseController` and kept `vendorsRef` synchronized.
  - `src/__tests__/expense-confirm-flow.test.ts` — Added end-to-end test driving real `createExpenseStoreController()` with queued React-style updaters and Strict Mode double-invocation verification (add, retry, update, delete, reuse request ID, split, rename).
- **Verification:** `npx tsc --noEmit` (exit `0`), `npm run test` (16 files, 117/117 passed), `npm run test:migration` (23/23), `npm run test:security` (14/14), clean `npm run build` (22/22 routes, exit `0`), `git diff --check` (exit `0`).

## Stage 2.1 — 2026-12-24 (`625b983`)
- **Summary:** Fixed ambiguous conversational transaction resolution order, same-tick `addExpense()` idempotency, and archived vendor exclusion in legacy `vendor_pick`.
- **Added:**
  - `src/lib/expenseConfirmFlow.ts` — Pure confirmation workflow state machine (`createInitialExpenseConfirm`, `resolveExpenseVendorChoice`, `resolveExpenseTypeChoice`, `cancelExpenseConfirm`, `completeExpenseConfirm`), `filterActiveVendorsForLegacyPick`, and pure `applyAddExpenseIdempotent`.
  - `src/__tests__/expense-confirm-flow.test.ts` — 8 regression tests for ambiguous transactions, idempotency, and archived vendor exclusion.
- **Modified:**
  - `src/types/sangini.ts` — Added `ambiguousType?: boolean` to `ExpenseConfirmPayload`.
  - `src/components/chat/ExpenseConfirmCard.tsx` — Enforced vendor resolution → `clarify_type` (never skipping type clarification when selecting/adding a vendor) → final `confirm` preview; added `Cancel` on `choose_vendor`.
  - `src/app/chat/page.tsx` — Switched expense initiation to `createInitialExpenseConfirm()`; filtered legacy `vendor_pick` to active vendors only; guarded `assignPendingExpense()` against archived vendors and attached `clientRequestId`.
  - `src/lib/store.tsx` — Added synchronous `expensesRef` pre-check via `applyAddExpenseIdempotent()` returning the actual saved entry ID with zero side effects inside `setState`.
- **Verification:** `npx tsc --noEmit` (exit `0`), `npm run test` (16 files, 116/116 passed), `npm run test:migration` (23/23), `npm run test:security` (14/14), clean `npm run build` (22/22 routes, exit `0`), `git diff --check` (exit `0`).

## Stage 2 — 2026-12-24 (`7b7927f`)
- **Summary:** Restructured **Ghar Hisab** into a pure Gujarati-first household expense diary with integer-paise vendor ledgers, removed obsolete **Trusted Household Contacts** and `vendorGroups`, separated **Home Staff** onto its own `/staff` route, and added conversational Gujarati/Gujlish/English expense confirmation.
- **Added:**
  - `src/lib/ledger.ts` — Central integer-paise ledger engine (`calculateVendorLedger`, `calculateMonthlySpendingSummary`, `findPossibleDuplicateVendors`, `matchVendorsByQuery`, `vendorHasFinancialHistory`, `normalizeLegacyVendor`, `normalizeLegacyExpense`, `buildVendorLedgerWhatsAppText`, `buildWhatsAppLedgerShareUrl`).
  - `src/lib/expenseIntent.ts` — Multilingual conversational parser (Gujarati `૦-૯` & Devanagari `०-९` digits, today/yesterday, vendor matching, ambiguous payment/charge detection).
  - `src/components/chat/ExpenseConfirmCard.tsx` — Mandatory Confirm/Cancel preview card with disambiguation and duplicate-save protection.
  - `src/app/staff/page.tsx` — Dedicated `/staff` route hosting `<HomeStaffSection />`.
  - `src/__tests__/ledger.test.ts` (10 tests) and `src/__tests__/expense-intent.test.ts` (9 tests).
- **Modified:**
  - `src/types/sangini.ts`, `src/lib/seed.ts`, `src/lib/store.tsx` — Simplified `VendorContact` (removed `category`, `role`, `statusNote`, `quickMessage`, `emoji`); removed `VendorGroup` / `vendorGroups` (stripped on load without touching financial records); added `type`, `amountPaise`, `vendorId`, `adjustmentDirection`, `adjustmentReason`, `clientRequestId` on `ExpenseEntry`; added `archiveVendor()` and history-protected `deleteVendor()`; excluded `vendor_payment` from monthly spending summary to prevent double-counting.
  - `src/lib/homeStaff.ts`, `src/components/chat/StaffAttendanceChatCard.tsx` — Fixed `resolveStaffMatch()` to return `inactive_single` / `inactive_multiple` requiring explicit reactivation confirmation.
  - `src/app/hisab/page.tsx`, `src/app/chat/page.tsx`, `src/app/home/page.tsx`, `src/components/home/SanginiAIEntryCard.tsx` — Rebuilt `/hisab` around pure vendor ledgers with WhatsApp preview modal; wired conversational confirmation in `/chat` and per-draft `clientRequestId` in Home AI card; added `/staff` shortcut.
  - `src/__tests__/home-staff.test.ts` — Added inactive staff & soft-delete precedence tests.
- **Removed:**
  - `src/components/hisab/HouseholdContactsDirectory.tsx`, `src/lib/householdContacts.ts`, `src/__tests__/household-contacts.test.ts`.
- **Verification:** `npx tsc --noEmit` (exit `0`), `npm run test` (15 files, 108/108 passed), `npm run test:migration` (23/23), `npm run test:security` (14/14), clean `npm run build` (22/22 routes, exit `0`), `git diff --check` (exit `0`). Caught and fixed `/^91?.../` dummy-phone regex bug in `normalizeLegacyVendor()`.

## Stage 1.2 — 2026-12-24 (`4de4003`)
- **Summary:** Replaced the non-atomic `localStorage` cross-tab lease with the browser **Web Locks API** (`navigator.locks.request("sangini-clean-start-v1", { mode: "exclusive" })`) and strict UTC ISO-8601 timestamp validation. Refactored `runOneTimeCleanStart()` and `runSafeStartupGate()` to async lock-protected execution blocking hydration/persistence until verified.

## Stage 1.1 — 2026-12-24 (`d60d6ba`)
- **Summary:** Hardened clean-start metadata (`readCleanStartMetaStrict()`) and account namespace scoping (`resolveStorageKeyResult()`) to fail closed on malformed metadata or explicitly supplied invalid account IDs without erasing personal data or falling back to shared storage.

## Stage 1 — 2026-12-24 (`133bf1b`)
- **Summary:** Added versioned one-time clean-start mechanism (`runOneTimeCleanStart()`) over an explicit Sangini-owned key allowlist (never calling `localStorage.clear()`) plus optional pre-auth `accountId` namespace scoping preparation while preserving Demo Mode isolation and Stage 0/Phase 2.1.3 safety guarantees.

## Product Corrections & Offline Readiness — 2026-12-24 (`5aeff55`)
- **Summary:** Added `HomeStaffSection` (renamed from Maid Attendance, zero hardcoded Sunita Didi in normal mode), Home Grocery preview synced with Aaj Ki Rasoi (`HomeGroceryPreview.tsx`), offline PWA support (`public/sw.js`, `/offline`, `PwaManager.tsx`), and initial Trusted Household Contacts directory (later removed in Stage 2 `7b7927f`).

## Phase 2.1.3 — 2026-12-24 (`1f2556c`)
- **Summary:** Hardened migration failure safety with read-back equality verification, startup hydration gating with recovery UI, comprehensive failure-injection & `/api/organize` route security tests, isolated non-skipping `npm run test:redis` suite, and GitHub Actions CI with a disposable `redis:7-alpine` service.
- **Added:**
  - `src/lib/startupGate.ts` — Strict `runSafeStartupGate()` preventing hydration and persistence if migration fails, stays `in_progress`, or stored state is unreadable/corrupted.
  - `src/__tests__/migration-failure-recovery.test.ts` — 16 fault-injected tests covering backup/quarantine/destination/source-removal/metadata failures, `QuotaExceededError`, read failures, interrupted restarts, retry safety, and Demo/Normal separation.
  - `src/__tests__/organize-route-security.test.ts` — 5 route-level tests against real `POST /api/organize` covering spoofed `Content-Length`, malformed/non-object JSON, MIME/signature/base64 rejection, production `503` fail-closed, and slot rollback.
  - `src/__tests__/redis-integration.test.ts`, `vitest.redis.config.ts`, `scripts/redis-rest-proxy.mjs`, and `.github/workflows/ci.yml` — Dedicated non-skipping real-Redis Lua integration suite (`npm run test:redis`) requiring `TEST_UPSTASH_REDIS_REST_URL` / `TEST_UPSTASH_REDIS_REST_TOKEN` (never falling back to production Redis).
- **Modified:**
  - `src/lib/persistence.ts` — Explicit `not_started | in_progress | completed | failed` migration states; `writeAndVerifyItem()` & `removeAndVerifyItem()` asserting exact content equality on read-back; non-swallowing `writeMigrationMeta()` aborting before legacy edits if initial marker fails; strict backup/quarantine/destination checks before source deletion; safe `resolveQuarantinedKey()` ordering; read-back verification in `clearDemoNamespaceOnly()`.
  - `src/lib/store.tsx` — Gated initial hydration and persistence effect on `runSafeStartupGate()`; added controlled **Storage Safety Pause** recovery screen with **Retry Safe Migration**; guarded `exitDemoMode()`.
  - `src/components/LegacyQuarantineBanner.tsx` — Updated to display exact skip reasons from `resolveAllQuarantinedEntries()`.
  - `src/app/api/organize/route.ts` — Added non-object JSON body guard (`null`, arrays, primitives return `400`).
  - `src/__tests__/vip-rate-limit.test.ts`, `vitest.config.ts`, `package.json` — Removed silent `it.skipIf()` from real-Redis tests and added `test:migration`, `test:security`, and `test:redis` scripts.
- **Verification note:** `npx tsc --noEmit` (exit `0`), `npm run test` (9 files, 56 passed, exit `0`), `npm run build` (20/20 routes, exit `0`), `git diff --check` (exit `0`), `node --check scripts/redis-rest-proxy.mjs` (exit `0`). `npm run test:redis` exited `1` (`BLOCKED`) locally because `TEST_UPSTASH_REDIS_REST_URL` / `TEST_UPSTASH_REDIS_REST_TOKEN` are not set (no Docker daemon running locally). GitHub Actions CI runs `redis-integration` against an isolated `redis:7-alpine` container on push.

## Phase 2.1.2 — 2026-12-24 (`83c069f`)
- **Summary:** Final integrity corrections for legacy migration/quarantine, atomic single-Lua VIP rate limiting, fictional onboarding default removal, PIN cooldown expiry reset, zero direct storage bypasses, and expanded Vitest suites.
- **Added:**
  - `src/lib/onboarding.ts` — Pure `applyOnboardingProfile()` helper preserving blank name/city and Gujarati (`gu`) default without fictional values.
  - `src/lib/pinLock.ts` — Pure PIN cooldown state normalizer and transition helper (`normalizePinLockState`, `recordFailedPinAttempt`, `computeRemainingCooldownSeconds`) resetting both `failedAttempts` and `cooldownUntil` on expiry and recovering safely from corrupted records.
  - `src/components/LegacyQuarantineBanner.tsx` — Discreet retain-or-discard review banner rendered only when ambiguous/corrupted pre-isolation legacy data is quarantined.
  - `src/__tests__/legacy-migration.test.ts`, `src/__tests__/vip-rate-limit.test.ts`, `src/__tests__/onboarding-integrity.test.ts`, `src/__tests__/pin-cooldown.test.ts`.
- **Modified:**
  - `src/lib/persistence.ts` — Added schema-v2 versioned idempotent migration (`runLegacyStorageMigration`), per-key validation, backup-before-delete, ambiguous/corrupt quarantine (`sangini_legacy_quarantine_v2`), interrupted-run (`in_progress`) recovery, explicit retain/discard helpers, and `readAppItem`/`writeAppItem`/`removeAppItem` wrappers.
  - `src/lib/store.tsx`, `src/components/DelayedFeedbackBanner.tsx` — Routed all app-wide feedback keys through `persistence.ts` (zero direct `localStorage`/`sessionStorage` calls remain outside `persistence.ts`); ran legacy migration on startup; replaced `"Meera Patel"` / `"Jetpur"` onboarding fallbacks with `applyOnboardingProfile()`.
  - `src/app/layout.tsx` — Mounted `<LegacyQuarantineBanner />` under `<DemoModeBanner />`.
  - `src/app/profile/page.tsx`, `src/app/chat/page.tsx` — Removed remaining `"Meera"` voice/greeting fallbacks.
  - `src/components/PinLockOverlay.tsx` — Wired `src/lib/pinLock.ts` with resume (`visibilitychange`/`focus`) and timer sync resetting both counters on expiry.
  - `src/lib/redisAtomic.ts`, `src/app/api/vip/verify/route.ts` — Replaced separate read → check → verify → increment flow with single atomic Lua `EVAL` (`ATOMIC_VIP_ATTEMPT_LUA` returning `{ allowed, count, locked }`), production fail-closed `503`, and post-success counter clearing.
  - `src/__tests__/persistence-isolation.test.ts` — Extended with full Normal→Demo, Demo→Normal, PIN isolation, and Reset Demo Data rejection checks.
- **Unverified in local environment:** Real-Redis 20-concurrent Lua execution and real-Redis TTL expiry integration tests are gated via `it.skipIf(!hasRealRedis)` and were skipped because Docker daemon is not running and no Redis/Upstash test credentials are present locally.

## Phase 2.1.1 — 2026-12-24 (`b10adc0`)
- **Summary:** Completed all outstanding Phase 2.1 integrity, isolation, onboarding, guided-tour, API security, PIN cooldown, and automated regression test requirements.
- **Added:**
  - `src/lib/persistence.ts` — Central mode-aware storage namespace resolver (`STORAGE_KEYS`, `clearDemoNamespaceOnly` strictly blocking execution outside Demo Mode, `MODE_CHANGE_EVENT`).
  - `src/lib/redisAtomic.ts` — Atomic Upstash Redis Lua `EVAL` scripts (`atomicReserveSlot`, `atomicIncrWithTtl`, `atomicDecrementFloorZero`) and trusted proxy IP helper (`getTrustedClientIp`).
  - `src/lib/imageValidation.ts` — Bounded streaming request-body reader (`readBoundedRequestText`), strict MIME allowlist, base64 syntax/size cap, and binary signature verification (including strict ISO-BMFF AVIF brand checking and MIME/signature cross-check).
  - `vitest.config.ts` and `src/__tests__/` (`persistence-isolation.test.ts`, `financial-dates.test.ts`, `security-validation.test.ts`).
- **Modified:**
  - `src/lib/groceryList.ts`, `src/lib/organizerLimit.ts`, `src/lib/store.tsx`, `src/app/rasoi/page.tsx`, `src/app/organizer/page.tsx` — Migrated ALL user-specific storage modules to `persistence.ts` so zero personal data crosses into Demo Mode; locked `resetDemoData()` so it returns `false` outside Demo Mode and clears only demo keys.
  - `src/app/profile/page.tsx` — Hid `Reset Demo Data` button outside Demo Mode.
  - `src/app/page.tsx` — Removed fictional `"Meera"` / `"Jetpur"` placeholders and deferred food preferences out of onboarding to Rasoi; Step 2 AI intro honestly runs `parseMultilingualInput` clearly labelled as an offline example preview (not saved to permanent chat history).
  - `src/components/guidance/InteractiveMiniTour.tsx` — Upgraded to a real DOM `getBoundingClientRect()` spotlight cutout overlay with dynamic positioning, scroll/resize sync, missing-target retry/skip, and Gujarati/Hindi/English copy.
  - `src/components/guidance/SectionGuidanceTip.tsx` — Added language-aware (`gu`/`hi`/`en`) tip support.
  - `src/components/PinLockOverlay.tsx` — Persisted `failedAttempts` + `cooldownUntil` timestamp via `persistence.ts` so 30s cooldown survives page reload (never storing the PIN in a new key).
  - `src/app/api/vip/verify/route.ts` — Replaced pipeline/Map fallback with atomic Lua `EVAL` and **production fail-closed (HTTP 503)** when Redis is unconfigured/unavailable.
  - `src/app/api/organize/route.ts` — Bounded streaming body size check before `JSON.parse()`, strict binary image/AVIF validation, atomic Lua `EVAL` reservation & expiry, and **production fail-closed (HTTP 503)** when Redis is unconfigured/unavailable.

## Phase 2.1 — 2026-12-24 (`a25b1d6`)
- **Summary:** Data integrity (clean new-user initial state + isolated demo mode), Hybrid Onboarding (Option 3) with interactive mini-tour & contextual guidance, financial accuracy, PIN privacy, and API security hardening.
- **Added:**
  - `src/lib/dateFinance.ts` — Centralised local calendar date helpers (`getLocalDateKey`, `getLocalDateKeyFromIso`, `getLocalMonthKey`, `isIsoInLocalMonth`, `computeMonthlyExpenseSummary`, `isValidUpiId`).
  - `src/components/DemoModeBanner.tsx` — Explicit orange banner shown only in isolated Demo Mode with 1-tap Exit.
  - `src/components/guidance/InteractiveMiniTour.tsx` — Live 3-step interactive tour over real `/home` UI (`Next`, `Back`, `Skip`, persisted progress).
  - `src/components/guidance/SectionGuidanceTip.tsx` — Brief dismissible contextual tips for Home, Rasoi, Hisab, Earning, and Profile.
- **Modified:**
  - `src/lib/seed.ts`, `src/lib/store.tsx` — Added `createCleanInitialState()` for ordinary new users (zero fictional family members, expenses, vendors, attendance, Hunar posts/orders, fake coins/streak/reminders). Isolated Demo Mode into `sangini_demo_state_v1` via `sessionStorage` flag `sangini_active_mode`. Existing `localStorage` data is preserved untouched. Scoped `monthlyTotal`, `todayTotal`, and `categoryTotals` strictly to the current local calendar month.
  - `src/app/page.tsx` — Hybrid onboarding: Step 1 Welcome + Language + Name + optional City; Step 2 Meet Sangini AI (real try/skip prompt); Step 3 enters `/home` with live `InteractiveMiniTour`.
  - `src/app/profile/page.tsx` — Masked PIN input (`type="password"`), removed PIN values from all toasts, added **Replay Interactive Tour** button, added contextual tip.
  - `src/components/PinLockOverlay.tsx` — Removed PIN disclosure from error text; added neutral error copy, 30s cooldown after 5 failed attempts, recovery reset hint, and casual-privacy disclaimer.
  - `src/app/hisab/page.tsx` — Removed hardcoded `patel.kirana@upi` payment button (disabled when no verified UPI ID), switched voice/chip entries to explicit Review & Confirm card with double-tap guard, added empty state & contextual tip.
  - `src/app/hunar/page.tsx` — Removed hardcoded `meera.khakhra@upi` fallback.
  - `src/components/home/SanginiAIEntryCard.tsx` — Protected unconfirmed expense drafts from silent overwrite when a new prompt is submitted.
  - `src/app/rasoi/page.tsx` — Respects enabled `mealReminders` first when picking next upcoming meal slot, with sensible defaults across all 6 slots (`breakfast`, `tiffin`, `lunch`, `snacks`, `dinner`, `dessert`); added contextual tip.
  - `src/lib/groceryList.ts` — Changed `addIngredientsToGroceryList` to strictly immutable updates.
  - `src/app/api/vip/verify/route.ts` — Added brute-force rate limiting (5 failed attempts / 15 min) using atomic Upstash Redis `pipeline` (`INCR` + `EXPIRE`) and trusted proxy header order.
  - `src/app/api/organize/route.ts` — Added strict MIME allowlist, base64 syntax/size cap (~5 MB), magic-byte validation, atomic Redis `pipeline` (`INCR` + `EXPIRE NX`), and trusted proxy header order.

## Phase 2 — 2026-12-24 (`30e72b3`)
- **Summary:** Rasoi & Hisab daily-use upgrades, critical VIP/rate-limit security hardening, verified unused asset cleanup, and complete `docs/` suite.
- **Added:**
  - `src/lib/vipAuth.ts` — HMAC-SHA256 signed `HttpOnly` VIP session tokens with `crypto.timingSafeEqual` and no hardcoded fallback passcode.
  - `src/lib/groceryList.ts` — Local `localStorage` persistence for consolidated Grocery List (`sangini_grocery_list_v1`) and Saved Meal Plan (`sangini_meal_plan_v1`) using local calendar dates.
  - `docs/SANGINI_PRODUCT_DESIGN_AND_TECHNICAL_REPORT.md`, `docs/CHANGELOG.md`, `docs/ARCHITECTURE.md`, `docs/DECISION_LOG.md`, `docs/ROADMAP.md`.
- **Modified:**
  - `src/app/rasoi/page.tsx` — Defaults to next upcoming meal slot, adds `પ્લાનમાં સેવ કરો` toggle, `+ કરિયાણામાં ઉમેરો`, collapsible Grocery List (manual add, quantity edit, mark purchased, remove, clear purchased), back link to `/home`.
  - `src/app/hisab/page.tsx` — Replaced UTC `toISOString().slice(0, 10)` with `getTodayIsoDate()`, added real **`આજનો ખર્ચ (Today)`** stat alongside Monthly Total, removed hardcoded `"Under Budget"` badge, back link to `/home`.
  - `src/app/api/vip/verify/route.ts` — Added `GET` (session check) and `DELETE` (logout), enforced `FOUNDER_VIP_CODE` env var with HTTP 503 safe failure.
  - `src/app/api/organize/route.ts` — Atomic `INCR`/`DECR` slot reservation before AI processing; fails safely in production if shared Redis is unconfigured; trusts only server-verified `HttpOnly` VIP cookie.
  - `src/lib/organizerLimit.ts`, `src/lib/store.tsx`, `src/app/profile/page.tsx`, `src/app/organizer/page.tsx` — Removed client-side VIP passcode storage and client-editable `sangini_vip=1` cookie.
- **Removed (unused assets, 0 refs):**
  - `public/images/sangani-avatar.png` (~952 KB), `public/images/sangini-avatar.svg`, `public/images/welcome-hero.svg`.

## Phase 1 Stabilisation — 2026-12-24 (`7135c32`)
- Explicit Home AI expense Preview / Edit / Confirm flow with double-tap guard (`SanginiAIEntryCard.tsx`).
- Local calendar date handling (`HouseholdReminders.tsx`, `chat/page.tsx`).
- Earning Track B updated to `તમારું હુનર રજૂ કરો` with clear non-guarantee and marketplace separation copy.
- Dynamic `document.documentElement.lang` sync post-hydration (`store.tsx`).
- Keyboard-safe `PersistentAIButton.tsx` hiding on editable focus; actionable-only notification bell dot (`HomeHeader.tsx`).

## Phase 1 — 2026-12-24 (`f31e117`)
- Added `/home` dashboard with 5 modular components (`src/components/home/*`).
- Added `/earning` Phase 1 entry screen with two separated tracks.
- Replaced bottom nav with Gujarati-first 5 tabs: `ઘર | રસોઈ | હિસાબ | કમાણી | પ્રોફાઇલ` (`BottomNav.tsx`).
- Added `Noto Sans Gujarati` via Google Fonts `<link>`, `viewportFit: "cover"`, safe-area padding, and `PersistentAIButton.tsx`.
- Returning onboarded users redirect from `/` to `/home`.

## Pre-Phase-1 Prototype Iterations — 2026-12-21
- `0b87c98` — Localized Organizer spotted items, steps, product reasons, headings, and voice read-aloud.
- `216df0f` — Multi-model Gemini fallback fixing `api_404`; added Save, WhatsApp, Delete controls to Organizer history cards.
- `16b186f` — Added `maxDuration = 60`, `runtime = "nodejs"`, per-stage timeouts, fast `512x512` Pollinations Flux fallback.
- `c0343c7` — Non-blocking Organizer background runner, history gallery, clean WhatsApp-style `/chat` header, About Sangini sheet, Memory Question pronoun/auto-mic/benefit speech fixes, `/chats` hub, `ChatRedirectListener`.
- `4fbca40` — 6-accordion `/profile`, expanded Family Taste Vault, +15 coin progressive profiling with confirmation receipt, +30 min post-meal check-in loop.
- `f42d8de` — Switched hero/avatars/OG preview to `public/images/welcome-hero.png`.
- `a9406c0` — Removed fake vendor/buyer phone numbers; added Before/Split/After toggles, Download After Photo, auto-post makeover card to `/chat`.
- `4361b02` — Added warm credit-limit card and two-step Gemini image generation pipeline.
- `59c7068` — Added VIP passcode flow, server rate limiter, custom meal reminders, vendor groups & CRUD, bill splitting.
- `d5ee8fb` — Vendor assignment card for unmatched expenses and clickable `Others` ledger.
- `47a615b` — Emoji-free `/guide` and global `cleanTextForSpeech` sanitizer.
- `85700e3` — Indian female voice priority, speed controls, Gujlish/Hinglish tones.
- `3483714` — Delayed feedback prompt, install helper, bilingual welcome, OG preview, `/guide`.
- `db73876` — 7-day seasonal Rasoi, strict dietary filters, timely alerts, graceful learning-stage fallback.

## Initial Prototype — 2026-12-20
- `3754b61` — Moved Give Feedback button to Profile page only.
- `03af2f3` — Sangini v2.1 PWA prototype ready for planned 50-user Gujarat test.
