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

1. **Data separation:** Normal accounts start completely empty (`createCleanInitialState`) in `sangini_pwa_state_v1`. Explicit Demo Mode is isolated in `sangini_demo_state_v1` (flagged via `sessionStorage["sangini_active_mode"]`). General recipes/tips are app content, never represented as user records.
2. **Client-side storage is untrusted:** Never used for VIP authorization or hard API quotas. Casual 4-digit PIN lock (`PinLockOverlay`) is explicitly framed as shared-device privacy only — **not** encryption or authentication.
3. **VIP authentication:** Validated strictly server-side via `src/lib/vipAuth.ts` against `process.env.FOUNDER_VIP_CODE` (minimum 6 chars, timing-safe comparison), brute-force throttled (5 attempts / 15 min via atomic Upstash Redis `pipeline`), stored only in an `HttpOnly`, `SameSite=Lax`, `Secure` (production) HMAC-SHA256 cookie.
4. **Organizer rate limiting & validation:** Validates JPEG/PNG/WebP/AVIF MIME allowlist, base64 syntax, max size (~5 MB), and decoded magic bytes. Uses atomic Redis `pipeline` (`INCR` + `EXPIRE NX`) **before** invoking Gemini/Pollinations; slot released (`DECR`) only if both AI vision and AI image generation fail. Fails safely in production if Upstash Redis is not configured.
5. **Proxy IP note:** Prefers Vercel's `x-vercel-forwarded-for` → `x-real-ip` → first `x-forwarded-for`. IP-based abuse protection relies on the hosting platform's trusted proxy headers.
