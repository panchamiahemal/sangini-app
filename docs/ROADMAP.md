# Sangini — Roadmap

> Items are only marked **Completed** once implemented and validated with passing type-check and production build. Proposed future phases are **not** yet approved in detail.

## Completed
- **Pre-Phase-1 Working Prototype (2026-12-20 – 2026-12-21):** Chat, 7-day seasonal Rasoi, Ghar Hisab with vendor CRUD & bill split, Room Organizer with AI vision/After image & history, Mera Hunar 24h stories, Rewards, Guide, Family Taste Vault, 6-accordion Profile.
- **Phase 1 — New App Shell & Home Dashboard (2026-12-24, `f31e117`):** Gujarati 5-tab bottom navigation, `/home` dashboard, `/earning` entry screen, `PersistentAIButton`, `Noto Sans Gujarati`, safe-area viewport.
- **Phase 1 Stabilisation (2026-12-24, `7135c32`):** Home AI expense preview/confirm/edit flow, local calendar dates, accurate Earning Track B copy, dynamic `<html lang="...">`, keyboard-safe floating AI button, actionable-only notification bell dot.
- **Phase 2 — Rasoi/Hisab Improvements, Security Hardening, Cleanup & PDR (2026-12-24, `30e72b3`):** Upcoming-meal-first Rasoi, saved meal plan & grocery list, Hisab Today's Total + local date fix, HMAC `HttpOnly` VIP sessions, atomic Redis scan limiting, unused asset cleanup (~957 KB), complete `docs/` suite.
- **Phase 2.1 — Data Integrity, Hybrid Onboarding, Financial & Security Stabilisation (2026-12-24, `a25b1d6`):** Clean initial state, Option 3 onboarding foundation, `dateFinance.ts`, UPI removal, PIN privacy masking, security hardening.
- **Phase 2.1.1 — Completion & Integrity Fixes (2026-12-24, `b10adc0`):** Central `persistence.ts` isolating ALL user-specific storage modules across Demo/Normal modes, guarded `resetDemoData()` (Demo Mode only), zero fictional onboarding defaults & food preference deferred to Rasoi, honest offline AI preview, real DOM spotlight `InteractiveMiniTour`, language-aware `SectionGuidanceTip`, persistent PIN cooldown, atomic Redis Lua `EVAL` + production fail-closed for VIP & Organizer, bounded streaming request-body reader & strict ISO-BMFF AVIF validation, and `vitest` regression test suite.
- **Phase 2.1.2 — Final Integrity Corrections (2026-12-24, `83c069f`):** Versioned idempotent legacy migration & quarantine, zero direct storage bypasses outside `persistence.ts`, single atomic Lua `EVAL` reservation in `/api/vip/verify`, removed `"Meera Patel"`/`"Jetpur"`/`"Meera"` runtime defaults, fixed PIN cooldown expiry reset across reloads/resumes, and added 5 focused Vitest suites.
- **Phase 2.1.3 — Migration Failure Safety & Final Verification (2026-12-24, *uncommitted on `9aa1a3a` — PARTIALLY COMPLETE locally*):** Added explicit `not_started | in_progress | completed | failed` migration states, read-back equality checks on every critical write/delete, `runSafeStartupGate()` hydration blocking with retry UI, 16 fault-injection tests, 5 `/api/organize` route security tests, isolated non-skipping `npm run test:redis` suite, and `.github/workflows/ci.yml` with `redis:7-alpine`. Local verdict is `PARTIALLY COMPLETE` until `npm run test:redis` passes in CI or against a test Upstash DB.

## Immediate Next Priority (Validation)
- Configure `FOUNDER_VIP_CODE`, `UPSTASH_REDIS_REST_URL`, and `UPSTASH_REDIS_REST_TOKEN` in Vercel Environment Variables.
- Real Android Chrome & installed PWA field testing (soft keyboard, safe-area insets, voice mic permissions, midnight IST date rollover).
- Execute planned initial pilot validation with homemakers in Jetpur, Gujarat.

## Proposed Future Phases *(Not Yet Approved)*
- **Phase 3 (Proposal):** Incremental modularisation of `src/app/chat/page.tsx`, multi-month Hisab comparison charts, unit-aware grocery consolidation, self-hosted Gujarati `.woff2` fonts.
- **Phase 4 (Proposal):** Optional cloud backend (authentication, encrypted/backed-up household sync, cloud media storage for Hunar & Organizer).
- **Phase 5 (Proposal):** Mature Sangini Earning guided learning journey; integration/linking with separate **Sangini Marketplace** product when ready.
