# Sangini — Changelog

All dates and commit references below are verified from `git log` in `G:\Projects\Sangini App\Prototype`.

---

## Phase 2.1.3 — 2026-12-24 *(working tree on top of `9aa1a3a`)*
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
