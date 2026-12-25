# Sangini — Roadmap

> Items are only marked **Completed** once implemented and validated with passing type-check and production build. **Phase 3** product direction and core requirements have been approved by the product owner, but implementation has not started and detailed technical design and identity database provider selection remain pending. Later phases (**Phase 4**, **Phase 5**, and **Future**) remain proposed and subject to further approval.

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
**Status: Approved Product Direction — Not Implemented (Detailed Technical Design & Identity DB Provider Pending)**

#### Stage 3.1 — Identity Registry & Authentication Architecture
**Status: Stage 3.1.1 TiDB Architecture Corrected — Pending Final Owner Approval (Not Implemented)**
- Technical specification finalised for **TiDB Cloud Starter — MySQL Compatible (`v8.5.3`)** in [STAGE_3_1_IDENTITY_ARCHITECTURE.md](./STAGE_3_1_IDENTITY_ARCHITECTURE.md) (instance `sangini-identity`, existing DB `sangini_identity`, Singapore `ap-southeast-1`; Neon/PostgreSQL recommendation superseded).
- Defines minimal MySQL-compatible schema (`accounts` + `auth_sessions`, zero household data, CSPRNG IDs, `DATETIME(3)` UTC, `ER_DUP_ENTRY` conflict handling, standard composite index, server-enforced `CHECK` invariants since TiDB v8.5 defaults `tidb_enable_check_constraint = OFF`), Upstash Redis server-side PKCE/state/nonce (10-min TTL, atomic single-use consume), restricted `pending_mobile` sessions, state-aware mobile registration (`disabled` never reactivated), and Stage 3.2 → Stage 3.4 release gate covering all 7 personal `STORAGE_KEYS`.
- **Google OAuth 2.0 credentials:** Obtained by project owner (**not configured** in code/Vercel; values remain outside Git).
- **Stage 3.2 remains blocked** until Stage 3.1.1 is explicitly reviewed and approved. **Do not expose authenticated household workspace before Stage 3.4 isolation is complete.**

#### Stage 3.2 — Authentication & Registration
- Intended authentication: **Google OAuth sign-in** (Google OAuth 2.0 credentials **obtained by owner**, not yet configured in source code or Vercel; actual values remain outside Git).
- Do **not** implement fake Google login or simulate successful authentication; if credentials are unavailable, retain only a clearly labelled non-production placeholder or disabled authentication entry point without creating insecure substitute accounts.
- After successful Google authentication, check whether the identity already has a Sangini account.
- For new or incomplete registrations, require a mobile number immediately (Google supplies the email identity — do not ask for email separately).
- Normalize Indian mobile numbers consistently and enforce global uniqueness at the database level.
- On conflict (number already linked to another account), show a safe conflict message without disclosing that account's information.
- Make registration retry-safe and resumable.
- **OTP verification is explicitly deferred** to a future phase; never label the mobile number as verified until OTP exists.
- Avoid insecure self-service mobile number changes until a verified change flow exists.

#### Stage 3.3 — Preserve and Integrate Hybrid Onboarding (Option 3)
Authentication must precede the existing first-time user onboarding. After successful account activation, retain the approved Option 3 flow (matching `src/lib/onboarding.ts` and `src/app/page.tsx`):
1. **Welcome screen:** Gujarati default, Name and optional City (prefill editable Name from Google profile where possible once real OAuth is live).
2. **Meet Sangini AI:** Show a real sample prompt; allow **Skip**.
3. Redirect to `/home`.
4. Show the existing live 3-step `InteractiveMiniTour` (`Next`, `Back`, `Skip`).
5. Keep contextual `SectionGuidanceTip` cards.
6. Preserve **Replay Interactive Tour** in Profile.
- Do **not** reintroduce mandatory family, vendor, expense, or food-preference setup during registration (food preferences remain progressively collected through Rasoi).
- Returning users must not be forced through first-time onboarding again.

#### Stage 3.4 — Account-Scoped Local Data Isolation
- Wire the existing optional `accountId` persistence scope (`src/lib/persistence.ts`) to the authenticated Sangini account ID.
- All personal household and application data remains **local-first** (no household-data cloud database or automatic sync in Phase 3).
- Account switching and logout must lock the previous workspace and prevent cross-account exposure.
- Logout must **not** delete local data; returning to the same account on the same device restores its existing local workspace.
- A new device starts with an empty local workspace (no cross-device sync).
- Offline functionality must **not** bypass authentication; preserve PWA offline functionality without exposing another account's data.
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
