# Sangini — Product Design & Technical Report (PDR)

> **Status:** Working prototype — Stage 2.3 complete (`0580387`; 16 Vitest files / 120 tests passing; awaiting live Vercel/Redis & real-device field testing)
> **Repository path:** `G:\Projects\Sangini App\Prototype`  
> **Primary audience:** Homemakers in Gujarat, India  
> **Default language:** Gujarati script (`gu`)  
> **Last updated:** 2026-12-24  
> **Verification rule:** Repository facts reflect the inspected codebase and `git log`. Earlier product context without a git commit is labeled as historical context supplied by the project owner. Planned validation targets (e.g., 50 Jetpur homemakers) are **not** claimed as completed user counts.

---

## 1. Executive Summary

**Sangini (સંગીની / संगीनी)** is a Gujarati-first, mobile-first Progressive Web App (PWA) prototype designed to help Indian homemakers manage daily household routines with WhatsApp-like simplicity.

- **Problem solved:** Daily kitchen decision fatigue, untracked cash/vendor household expenses, cluttered spaces, discreet wellness tracking on shared phones, and limited visibility for homemakers' personal skills.
- **Who it serves:** Initially homemakers in Gujarat, India (planned initial validation target: approximately 50 homemakers in Jetpur/Gujarat — **planned target, not yet completed**).
- **Current maturity:** Working client-side Next.js 15 PWA prototype with offline service worker (`public/sw.js` + `/offline`) and two server-side API routes (`/api/organize`, `/api/vip/verify`). Phase 1, Phase 2, Phase 2.1.x, Stage 1–1.2 (Web Locks clean-start & fail-closed scoping), and Stage 2–2.3 (integer-paise Ghar Hisab vendor ledgers, separate `/staff` route, conversational expense confirmation with `ExpenseStoreController`, and restored `/home` Home Staff Attendance card) are implemented.

---

## 2. Original Concept and Idea *(Historical Context)*

Supplied by the project owner prior to the inspected git commits:
- Originated as a **₹0-cost**, WhatsApp-style voice-and-visual companion for Indian homemakers, playable directly via a Vercel link without paid OpenAI/Gemini keys, SMS OTP, or credit-card-gated cloud databases.
- Early prototype relied on browser `localStorage`, native Web Speech API (`webkitSpeechRecognition` / `SpeechRecognition` and `window.speechSynthesis`), and real `https://wa.me/` deep links.
- Evolved through user-review iterations from a chat-only prototype into a structured 5-tab Gujarati-first household companion with a dedicated **Home Dashboard**, **Aaj Ki Rasoi**, **Ghar Hisab**, **Sangini Earning**, and **Profile**.

---

## 3. Target Users and Geography

- **Primary audience:** Gujarati homemakers in Gujarat, India.
- **Expected digital familiarity:** Comfortable with WhatsApp (voice notes, status, polls, sharing); not assumed to be comfortable with complex forms, accounting terminology, or nested menus.
- **Device posture:** Budget Android smartphones (390px–420px width), Chrome browser or installed PWA, intermittent mobile data, shared family phones requiring optional PIN lock and discreet wellness copy.
- **Validation target:** Approximately 50 homemakers in Jetpur, Gujarat (**planned validation target** — no verified completion count exists in the repository).

---

## 4. Product Pillars and Modules

| Module / Pillar | Route(s) | Purpose | Current Status | Known Limitations |
| --- | --- | --- | --- | --- |
| **Home Dashboard** | `/home` | Gujarati-first landing hub with greeting, Sangini AI card, 4 household quick actions, prominent **Home Staff (`ઘરનો સ્ટાફ`)** attendance card, Earning intro, real reminders, Grocery List preview, and secondary shortcuts | Complete for prototype | Needs real Android device testing |
| **Sangini AI** | `/chat`, `/chats`, `SanginiAIEntryCard`, `PersistentAIButton` | Voice/text household assistant, Gujarati/Gujlish/English expense parsing with strict `vendor → clarify_type → confirm` card (`ExpenseConfirmCard`), meal reminders, progressive profiling, learning-stage fallback | Complete for prototype | `src/app/chat/page.tsx` is large (needs incremental split in a future pass); Web Speech depends on browser support |
| **Aaj Ki Rasoi** | `/rasoi` | Upcoming-meal-first planning, 6 meal slots, 7-day rotating seasonal/Tithi menus, strict food filters (`Veg`/`Jain`/`Swaminarayan`/`Non-Veg`), meal-plan saving, grocery list, WhatsApp Family Poll, recipe links | Complete for prototype | Grocery unit consolidation is case-insensitive name match only (no unit arithmetic) |
| **Ghar Hisab** | `/hisab` | Simple Gujarati-first household expense diary with integer-paise vendor ledgers (`ledger.ts`), standalone expenses, charges/payments/adjustments (no payment double-counting), WhatsApp ledger preview modal, archive & safe delete (no Trusted Household Contacts or vendor groups) | Complete for prototype (Stage 2) | Historical multi-month comparison charts not yet built |
| **Home Staff** | `/staff`, `/home` card | Separate household staff management (attendance + transparent salary without invented deductions), inactive reactivation confirmation, prominent `/home` daily attendance card with overwrite confirmation | Complete for prototype (Stage 2.3) | Separate from Ghar Hisab vendor ledgers; no automatic financial entries |
| **Sangini Earning** | `/earning` | Two-track entry: `શીખો અને આગળ વધો` (guided learning links) and `તમારું હુનર રજૂ કરો` (skill showcase via Mera Hunar) | Entry screen complete (Phase 1) | No full academy/course engine; marketplace is explicitly separate |
| **Mera Hunar** | `/hunar`, `/updates`, `/story/[id]` | 24-hour stories (`Meri Kala`, `Gyan & Seva`, `Kamai`), privacy controls, Reels-style feed, local album, Kamai order tracker | Complete for prototype | Media stored in `localStorage` (size limits apply; no cloud CDN) |
| **Room Organizer** | `/organizer`, `/api/organize` | Photo upload (compressed to 800px JPEG 0.7), Gemini multi-model Vision analysis + Gemini Image / Pollinations Flux After-image generation, non-blocking background runner, history gallery with Save/WhatsApp/Delete | Complete for prototype | Production hard rate limiting requires Upstash Redis env vars |
| **Family Taste Vault** | `/profile` + `/chat` | Member profiles (Basic, Food, Lifestyle & Skills), +15 Memory Coins progressive profiling with mandatory confirmation receipt | Complete for prototype | Device-local only |
| **Communities** | `/communities` | Local Hunar & Gyan/Seva group directory | Prototype complete | Static/local demo directory |
| **Rewards & Pride Certificates** | `/rewards` | Coin balance, streak, Rest Day Shields, badges, printable/shareable certificate | Prototype complete | Local-only redemption simulation |
| **App Guide & Feedback** | `/guide`, `FeedbackFab`, `DelayedFeedbackBanner` | Emoji-free multilingual guide (7 languages), voice read-aloud, delayed 5-min + 5-action feedback prompt to founder WhatsApp | Complete for prototype | Founder WhatsApp number configured in `src/lib/whatsapp.ts` |

**Marketplace separation boundary:** Sangini Marketplace is a separate, parallel product. It is **not** built as an internal marketplace inside the Sangini app, and Sangini never guarantees orders, customers, employment, or income.

---

## 5. Complete UI/UX Evolution

1. **Initial prototype (`03af2f3`, 2026-12-20):** Chat-centric 4-tab layout (`Chats`, `Updates`, `Communities`, `Profile`) inspired by WhatsApp.
2. **Pre-Phase-1 iterations (`2026-12-20` to `2026-12-21`):** Added 7-day seasonal Rasoi, `/guide`, Indian female voice priority & speed controls, clean `/chat` header, About Sangini sheet, 5-tab bar (`Sangini | All Chats | Updates | Communities | Profile`), 6-accordion `/profile`, and Room Organizer AI pipeline.
3. **Phase 1 restructuring (`f31e117`, 2026-12-24):** Introduced `/home` dashboard as default landing for onboarded users, Gujarati-first bottom navigation (`ઘર | રસોઈ | હિસાબ | કમાણી | પ્રોફાઇલ`), `/earning` entry screen, `PersistentAIButton`, and `Noto Sans Gujarati` font loading.
4. **Phase 1 stabilisation (`7135c32`, 2026-12-24):** Added explicit Home AI expense preview/confirm/edit flow, local calendar date comparisons, accurate Earning Track B copy, dynamic `<html lang="...">` sync, keyboard-safe `PersistentAIButton`, and actionable-only notification bell dot.
5. **Phase 2 (2026-12-24):** Upcoming-meal-first Rasoi with saved meal plan & persistent grocery list; Hisab Today's Total + local date fix; HMAC-SHA256 `HttpOnly` VIP sessions; atomic Redis rate limiting with safe production fallback; removed 3 unused image assets (~957 KB); added full `docs/` suite.

### Current Design Tokens
- Deep teal: `#075E54` (primary nav/headers) & `#00453D` (deep container)
- Fresh green: `#25D366` (voice mic action)
- Warm parchment: `#EFEAE2` (app/chat canvas)
- Mint: `#D9FDD3` (active nav pill, outgoing bubble)
- Saffron: `#FE932C` / `#FFEDE3` (Rasoi, Earning, gentle reminders)
- Fonts: `Noto Sans Gujarati` (Google Fonts `<link>`), `Alata`, `Instrument Sans`, `Source Code Pro` (tabular numbers via `next/font/google`)
- Minimum touch target: `48px` (`.touch-target`), viewport target: `390–420px`, safe-area padding via `viewportFit: "cover"` and `.pb-safe-nav`.

---

## 6. Technical Specification (Verified Current Implementation)

- **Framework:** Next.js `^15.1.6` (build output shows `15.5.31`), React `^19.0.0`, TypeScript `^5.7.2`, Tailwind CSS `^3.4.17`, `lucide-react` `^0.468.0`.
- **Architecture:** Next.js App Router, primarily client-side components hydrated from `SanginiProvider` (`src/lib/store.tsx`).
- **API Routes:**
  - `POST /api/organize` (`runtime = "nodejs"`, `maxDuration = 60`) — Vision analysis across Gemini model fallbacks (`gemini-2.5-flash`, `gemini-2.0-flash`, `gemini-flash-latest`, `gemini-1.5-flash-latest`) + Gemini image edit / Pollinations Flux (`512x512`) fallback. Atomic Redis reservation (`INCR`/`DECR`) with safe production failure mode if Redis is unconfigured.
  - `GET/POST/DELETE /api/vip/verify` — Server-side passcode verification against `process.env.FOUNDER_VIP_CODE` (no hardcoded fallback) using `crypto.timingSafeEqual`, issuing an HMAC-SHA256 signed `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookie (`sangini_vip_session`).
- **Persistence Keys (`localStorage`):**
  - `sangini_pwa_state_v1` — main store state
  - `sangini_first_visit_ts`, `sangini_action_count` — delayed feedback trigger
  - `sangini_organizer_daily_usage`, `sangini_organizer_today_scans`, `sangini_organizer_history` — organizer usage & latest 10 makeovers
  - `sangini_grocery_list_v1`, `sangini_meal_plan_v1` — Phase 2 Rasoi grocery list & saved meal plan
- **Speech:** Native Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`, `window.speechSynthesis`) with emoji-free `cleanTextForSpeech` sanitizer and Indian female voice preference.
- **WhatsApp:** `https://wa.me/` deep links (`src/lib/whatsapp.ts`) and Web Share API file sharing where supported.
- **PWA:** `public/manifest.json`, `viewportFit: "cover"`, `InstallAppHelper` for browsers without `beforeinstallprompt`.
- **Environment Variables:**
  - `GEMINI_API_KEY` (optional; enables Gemini vision & image generation)
  - `FOUNDER_VIP_CODE` (optional, min 6 chars; enables VIP auth; fails safely with HTTP 503 if unset)
  - `VIP_SESSION_SECRET` (optional, min 16 chars; overrides derived signing secret)
  - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (recommended in production for atomic cross-instance organizer scan limiting)

---

## 7. Data Architecture, Authentication & Privacy

- **Authentication & registration status:**
  - **Current implementation:** No Google OAuth, no normal-user authentication, and no identity registry exist. Optional `accountId` namespace validation exists in `src/lib/persistence.ts` but is not yet wired to authenticated users. Only founder VIP passcode verification (`/api/vip/verify`) exists for `/api/organize`.
  - **Approved future design (Phase 3 — Approved Direction, Not Implemented):** Full architecture in [STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md) (**Stage 3.1.1 TiDB correction complete; pending final owner review**). Google OAuth 2.0 credentials **have been obtained by the owner** (not yet configured in source/Vercel; values remain outside Git). Sign-in uses PKCE `S256` with `state`, `nonce`, and `code_verifier` stored server-side in Upstash Redis (10-min TTL, single-use atomic consume — never in a readable signed cookie) plus server-side JWKS ID token verification. Backed by the selected minimal central identity registry: **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)**, instance `sangini-identity`, existing database `sangini_identity`, Singapore (`ap-southeast-1`) *(supersedes Neon/PostgreSQL)*. Only `accounts` (CSPRNG ID, Google `sub`, Google email, normalized globally unique Indian mobile — **explicitly unverified until OTP exists**, registration status, `DATETIME(3)` UTC timestamps) and hashed `auth_sessions` (throttled `last_seen_at`, `ON DELETE CASCADE`). `pending_mobile` sessions are restricted strictly to mobile registration/status/logout, `disabled` accounts can never reactivate via mobile registration, and **Stage 3.2 cannot expose the household workspace until Stage 3.4 account isolation covers all 7 personal `STORAGE_KEYS`**. Zero household data enters TiDB.
- **Data separation (Phase 2.1 + Stage 1–1.2):**
  - **Category A (Personal user data):** Starts empty via `createCleanInitialState()` in `localStorage`. Protected by versioned Web Locks clean-start (`sangini-clean-start-v1`) and fail-closed `runSafeStartupGate()`.
  - **Category B (App content):** General recipes, meal ideas, and guides are available immediately without pretending they were created by the user.
  - **Category C (Demonstration content):** Strictly isolated in the `demo` namespace via `enterDemoMode()`, clearly labelled with `DemoModeBanner`, and never copied into a normal user's account.
- **Approved Account-Scoped Local Isolation (Phase 3 — Not Implemented):**
  - Wire existing `accountId` persistence scope to the authenticated Sangini account ID while keeping all household data strictly local-first (no cloud database or cross-device sync in Phase 3).
  - Account switching/logout locks the previous workspace without deleting local data; returning to the same account on the same device restores its local workspace; new devices start empty.
  - Offline PWA functionality must not bypass authentication or expose another account's workspace.
- **Hybrid Onboarding (Option 3):**
  - **Current implementation (`src/lib/onboarding.ts`, `src/app/page.tsx`):** Step 1 Welcome (Gujarati default, Hindi/English selector, Name, optional City — no fictional defaults) → Step 2 Meet Sangini AI (real sample prompt or Skip) → `/home` with live 3-step `InteractiveMiniTour` (`Next`, `Back`, `Skip`, replayable from Profile) and dismissible `SectionGuidanceTip` cards.
  - **Approved Phase 3 integration (Not Implemented):** Authentication and unique mobile registration precede Option 3; Name is prefilled (and editable) from the Google profile where available; no mandatory family/vendor/expense/food-preference forms during registration; returning users skip first-time onboarding.
- **Financial & Privacy rules (Phase 2.1):**
  - `monthlyTotal`, `todayTotal`, and `categoryTotals` are computed strictly for the **current local calendar month** via `src/lib/dateFinance.ts`.
  - Hardcoded UPI IDs (`patel.kirana@upi`, `meera.khakhra@upi`) removed; UPI button disabled until a verified vendor UPI ID exists.
  - PIN lock is explicitly a **casual shared-device privacy lock** (never exposed in UI/error messages; 30s cooldown after 5 failed attempts; not encrypted authentication).
- **Transmitted externally:**
  - Compressed photo (`<= 800px`, JPEG 0.7) sent to `/api/organize` → Google Gemini API (when `GEMINI_API_KEY` set). Generated prompts are sent to Pollinations (`image.pollinations.ai`) if Gemini image generation fails.
  - Messages/tallies/polls opened via `https://wa.me/` leave the app only after user taps WhatsApp.
- **Important privacy limitations:** `localStorage` data is **not** encrypted, **not** backed up to a cloud database, and **not** synced across devices. Clearing browser storage deletes local records. Do not claim cloud backup or end-to-end encryption.

---

## 8. Complete Route and Feature Inventory

**App Pages / Assets (19):** `/`, `/home`, `/chat`, `/chats`, `/rasoi`, `/hisab`, `/staff`, `/earning`, `/hunar`, `/updates`, `/story/[id]`, `/organizer`, `/communities`, `/rewards`, `/guide`, `/profile`, `/offline`, `/icon.svg`, `/_not-found`.

**API Routes (2):** `/api/organize`, `/api/vip/verify`.

**Total routes in `next build` output:** 21 listed routes (`22/22` static build entries).
**Core Libs (`src/lib/`):** `store.tsx`, `persistence.ts`, `startupGate.ts`, `ledger.ts`, `expenseIntent.ts`, `expenseConfirmFlow.ts`, `homeStaff.ts`, `dateFinance.ts`, `onboarding.ts`, `pinLock.ts`, `redisAtomic.ts`, `imageValidation.ts`, `seed.ts`, `i18n.ts`, `speech.ts`, `rasoiData.ts`, `groceryList.ts`, `memoryProfiler.ts`, `organizerLimit.ts`, `vipAuth.ts`, `guideData.ts`, `media.ts`, `whatsapp.ts`.

---

## 9. Prototype Development History & 10. Phase-by-Phase Change History

Verified commit timeline lives in [CHANGELOG.md](./CHANGELOG.md). Summary:
- `2026-12-20` (`03af2f3`, `3754b61`): Initial v2.1 PWA prototype and Feedback placement cleanup.
- `2026-12-21` (`db73876` → `0b87c98`): Seasonal 7-day Rasoi, voice upgrades, clean `/guide`, vendor ledger & split bills, meal reminders, Family Taste Vault, clean `/chat` header, and AI Organizer pipeline.
- `2026-12-24` (`f31e117`, `7135c32`, `30e72b3`, `a25b1d6`, `b10adc0`, `83c069f`, `1f2556c`, `5aeff55`): Phase 1 Home dashboard + 5-tab Gujarati nav + Earning entry; Phase 2 Rasoi/Hisab & security hardening; Phase 2.1–2.1.3 isolation, atomic Redis Lua, migration failure safety; offline PWA & Home Staff.
- `2026-12-24` (`133bf1b`, `d60d6ba`, `4de4003`): Stage 1–1.2 versioned clean-start allowlist, fail-closed account scoping/metadata, Web Locks API concurrency lock, strict UTC ISO-8601 validation.
- `2026-12-24` (`7b7927f`, `625b983`, `f4ebe31`, `0580387`): Stage 2–2.3 integer-paise Ghar Hisab vendor ledgers, removed Trusted Household Contacts & `vendorGroups`, separate `/staff` route, strict conversational expense flow, synchronous `ExpenseStoreController`, and restored `/home` Home Staff Attendance card.

---

## 11. Current Development Status

| Area | Status | Notes |
| --- | --- | --- |
| Home Dashboard & 5-Tab Nav | Complete for prototype | Verified build + local browser visual check |
| Sangini AI Chat & Voice | Needs refactoring | Working, but `src/app/chat/page.tsx` (~2,492 lines) should be modularised incrementally |
| Aaj Ki Rasoi | Complete for prototype | Upcoming meal default, meal plan save, grocery list added in Phase 2 |
| Ghar Hisab | Complete for prototype (Stage 2–2.2) | Integer-paise vendor ledgers, WhatsApp preview modal, strict conversational confirmation & idempotency |
| Home Staff | Complete for prototype (Stage 2.3) | Separate `/staff` page + prominent `/home` daily attendance card |
| Sangini Earning | Entry screen complete | Full learning journey is future scope |
| Security (VIP & Rate Limit) | Hardened in Phase 2 | Requires env vars (`FOUNDER_VIP_CODE`, Upstash Redis) in Vercel production |
| Backend / Auth / Cloud Sync | Not implemented (Stage 3.1.1 Pending Final Review) | Selected identity DB: **TiDB Cloud Starter (`v8.5.3`, MySQL Compatible)** (`sangini_identity`, already created); Google OAuth creds obtained (not configured); local account isolation required before workspace access — **no cloud household-data sync** |
| 50-User Field Testing | Planned (Not completed) | Target group in Jetpur, Gujarat |

---

## 12. Known Issues and Technical Debt

| Issue | Impact | Severity | Affected Files | Recommended Resolution |
| --- | --- | --- | --- | --- |
| Monolithic `chat/page.tsx` | Harder maintenance | Medium | `src/app/chat/page.tsx` | Extract message cards & input bar incrementally |
| No cloud database / backup | Risk of data loss if browser cleared | High (pre-public launch) | `src/lib/store.tsx` | Evaluate Supabase/Postgres + auth in future phase |
| Production rate-limit requires Redis env vars | Non-VIP real AI scans fail safely to sample without Redis | Medium | `src/app/api/organize/route.ts` | Add free Upstash Redis credentials on Vercel |
| `localStorage` media limits | Large/many Hunar videos or After images can hit quota | Medium | `src/app/hunar`, `src/lib/organizerLimit.ts` | Use object storage (R2/Supabase Storage) in future phase |
| Offline Gujarati font | Google Fonts `<link>` requires online fetch on first visit | Low | `src/app/layout.tsx` | Bundle self-hosted `.woff2` when upgrading Next.js font loader |

---

## 13. Roadmap

See [ROADMAP.md](./ROADMAP.md) for completed stages and the official revised proposed sequence:
- **Phase 3 (Approved Product Direction — Not Implemented):** Authentication-Ready Onboarding & Local Account Isolation — **Stage 3.1.1 TiDB architecture documented** ([STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md), pending final owner review; TiDB `sangini_identity` created & Google OAuth creds obtained, not configured); Stages 3.2–3.4 not started.
- **Phase 4 (Proposed — Not Implemented):** Product Engineering & UX Improvements (`chat/page.tsx` modularisation, multi-month Hisab charts, unit-aware grocery consolidation, self-hosted Gujarati `.woff2` fonts).
- **Phase 5 (Proposed — Not Implemented):** Mature Sangini Earning (guided learning, skill showcasing, separate Sangini Marketplace boundary).
- **Future (Separate Decision):** Optional encrypted household-data backup/sync and cloud media storage.

---

## 14. Testing and Validation

- **Executed & Passed:** `npx tsc --noEmit` (exit `0`), `npm run test` (16 files, 120/120 passed), `npm run test:migration` (2 files, 23/23 passed), `npm run test:security` (3 files, 14/14 passed), clean `npm run build` (22/22 routes, exit `0`), `git diff --check` (exit `0`).
- **Not yet executed locally:** `npm run test:redis` (runs in GitHub Actions CI against `redis:7-alpine`), browser DOM/E2E tests (`@testing-library/react` / Playwright not installed), real Android hardware testing (keyboard insets, mic permissions across browsers, midnight IST boundary on device), and formal security penetration test.

---

## 15. Deployment and Operations

- **Hosting:** Vercel (`https://sangini-app.vercel.app`), auto-deployed from GitHub `panchamiahemal/sangini-app` (`main`).
- **Commands:** `npm run dev` (development), `npx tsc --noEmit` (type check), `npm run build` (production build), `npm run start` (production server).
- **Important:** Stop any running `npm run dev` before running `npm run build` locally to avoid `.next` lock errors.

---

## 16. Risks and Future Considerations

Local-only storage loss, cross-device sync absence, Gemini/Pollinations availability & cost, API abuse if Redis isn't provisioned, browser-specific Web Speech API variability (especially WhatsApp in-app browser), Gujarati font cold-load caching, and privacy consent before moving user data to any cloud backend.

---

## 17. Product Decisions and Rationale

Full append-only record lives in [DECISION_LOG.md](./DECISION_LOG.md).
