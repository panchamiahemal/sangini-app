# Sangini — Technical Architecture

Describes the **current implemented architecture** in `G:\Projects\Sangini App\Prototype`.

## High-Level System Diagram

```mermaid
flowchart TD
    User["Homemaker (Android / PWA / Desktop)"] --> NextApp["Next.js 15 App Router"]
    NextApp --> Pages["UI Routes (/home, /chat, /rasoi, /hisab, /earning, /hunar, /organizer, /profile, ...)"]
    Pages --> Store["SanginiProvider (src/lib/store.tsx)"]
    Store --> LS["Browser localStorage (sangini_pwa_state_v1 / isolated sangini_demo_state_v1)"]
    Pages --> DF["dateFinance.ts (local calendar month/day aggregation & UPI validation)"]
    Pages --> GL["groceryList.ts (immutable sangini_grocery_list_v1 & sangini_meal_plan_v1)"]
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

- `src/app/` — App Router pages (`home`, `chat`, `chats`, `rasoi`, `hisab`, `earning`, `hunar`, `updates`, `story/[id]`, `organizer`, `communities`, `rewards`, `guide`, `profile`) and API routes (`api/organize`, `api/vip/verify`).
- `src/components/` — Shell & shared UI (`BottomNav`, `PersistentAIButton`, `PinLockOverlay`, `ChatRedirectListener`, `DelayedFeedbackBanner`, `FeedbackFab`, `InstallAppHelper`, `LanguagePickerSheet`, `MealReminderChatCard`).
- `src/components/home/` — Home dashboard sections (`HomeHeader`, `SanginiAIEntryCard`, `HouseholdQuickActions`, `EarningJourneyCard`, `HouseholdReminders`).
- `src/lib/` — Shared state (`store.tsx`), auth (`vipAuth.ts`), seed data (`seed.ts`), parsing/i18n (`i18n.ts`), speech (`speech.ts`), meal data (`rasoiData.ts`), grocery/plan (`groceryList.ts`), memory profiling (`memoryProfiler.ts`), organizer limits/history (`organizerLimit.ts`), guide (`guideData.ts`), media (`media.ts`), WhatsApp (`whatsapp.ts`).
- `src/types/sangini.ts` — Shared TypeScript interfaces.
- `public/images/` — Active local offline-ready assets (`welcome-hero.png`, `bandhani-hunar.svg`, `kitchen-after.svg`, `kitchen-before.svg`, `moong-chilla.svg`, `sabudana-khichdi.svg`).

## Security Boundaries

1. **Complete Demo/Personal Data Separation & Fail-Safe Migration (`src/lib/persistence.ts`, `src/lib/startupGate.ts`):** Every user-specific key (`mainState`, `groceryList`, `mealPlan`, `organizerDailyUsage`, `organizerTodayScans`, `organizerHistory`, `pinLockState`) resolves to distinct `normal` vs `demo` keys based on `sessionStorage["sangini_active_mode"]`. `clearDemoNamespaceOnly()` refuses execution outside Demo Mode and verifies deletion. Legacy migration tracks explicit `not_started | in_progress | completed | failed` states, verifies exact content equality on read-back for every backup/destination/quarantine/metadata write, deletes legacy source keys only after preservation is verified, and blocks app hydration/persistence via `runSafeStartupGate()` with a controlled retry UI if migration fails.
2. **Real Redis Testing & CI (`.github/workflows/ci.yml`):** Unit/migration/security tests run via `npm run test` (excluding real-Redis tests). Mandatory real-Redis Lua integration tests run via `npm run test:redis` strictly requiring `TEST_UPSTASH_REDIS_REST_URL` and `TEST_UPSTASH_REDIS_REST_TOKEN` (never falling back to production Redis). CI runs both jobs, executing `npm run test:redis` against an isolated disposable `redis:7-alpine` service via `scripts/redis-rest-proxy.mjs`.
2. **Client-side storage is untrusted:** Never used for VIP authorization or hard API quotas. Casual 4-digit PIN lock (`PinLockOverlay`) persists cooldown timestamps across reloads, but remains **casual shared-device privacy only** — not encryption, authentication, or strong cross-tab enforcement.
3. **VIP authentication:** Validated strictly server-side via `src/lib/vipAuth.ts` against `process.env.FOUNDER_VIP_CODE` (min 6 chars, timing-safe compare), brute-force throttled (5 attempts / 15 min via **atomic Lua `EVAL`** in `src/lib/redisAtomic.ts`), **failing closed (HTTP 503) in production** when Redis is unconfigured/unavailable. Stored only in an `HttpOnly`, `SameSite=Lax`, `Secure` (production) HMAC-SHA256 cookie.
4. **Organizer validation & atomic limits:** Enforces bounded streaming request-body size (`readBoundedRequestText`) **before** `JSON.parse()`, validates JPEG/PNG/WebP/strict ISO-BMFF AVIF binary signatures and MIME match (`imageValidation.ts`), and reserves slots via **atomic Lua `EVAL`** (`atomicReserveSlot` checks limit + increments + sets TTL on new key in one indivisible script execution). Fails closed in production if Redis is unconfigured/unavailable.
5. **Proxy IP note:** Prefers Vercel's `x-vercel-forwarded-for` → `x-real-ip` → first `x-forwarded-for`. IP-based abuse protection relies on the hosting platform's trusted proxy headers.
