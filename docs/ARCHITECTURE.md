# Sangini — Technical Architecture

Describes the **current implemented architecture** in `G:\Projects\Sangini App\Prototype`.

## High-Level System Diagram

```mermaid
flowchart TD
    User["Homemaker (Android / PWA / Desktop)"] --> NextApp["Next.js 15 App Router"]
    NextApp --> Pages["UI Routes (/home, /chat, /rasoi, /hisab, /earning, /hunar, /organizer, /profile, ...)"]
    Pages --> Store["SanginiProvider (src/lib/store.tsx)"]
    Store --> LS["Browser localStorage (sangini_pwa_state_v1, ...)"]
    Pages --> GL["groceryList.ts (sangini_grocery_list_v1, sangini_meal_plan_v1)"]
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

1. **Client-side storage is untrusted:** Never used for VIP authorization or hard API quotas.
2. **VIP authentication:** Validated strictly server-side via `src/lib/vipAuth.ts` against `process.env.FOUNDER_VIP_CODE` (minimum 6 chars, timing-safe comparison), stored only in an `HttpOnly`, `SameSite=Lax`, `Secure` (production) HMAC-SHA256 cookie.
3. **Organizer rate limiting:** Atomic reservation (`INCR`) **before** invoking Gemini/Pollinations; slot released (`DECR`) only if both AI vision and AI image generation fail. Fails safely in production if Upstash Redis is not configured.
4. **External secrets:** `GEMINI_API_KEY`, `FOUNDER_VIP_CODE`, `VIP_SESSION_SECRET`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` never leave the server runtime.
