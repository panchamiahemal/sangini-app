import { NextRequest, NextResponse } from "next/server";
import { isVipRequestAuthorized } from "@/lib/vipAuth";
import {
  canAccessHouseholdWorkspace,
  evaluateHouseholdApiGate,
  SESSION_COOKIE_DEV,
  SESSION_COOKIE_PROD,
} from "@/lib/auth/accessGate";
import { getIdentityDb } from "@/lib/auth/db";
import { getDatabaseUrl } from "@/lib/auth/env";
import {
  clearSessionCookie,
  getSessionTokenFromRequest,
  validateAuthSession,
} from "@/lib/auth/sessions";
import {
  atomicDecrementFloorZero,
  atomicReserveSlot,
  getTrustedClientIp,
  isRedisConfigured,
} from "@/lib/redisAtomic";
import {
  MAX_ORGANIZE_REQUEST_BYTES,
  readBoundedRequestText,
  validateImagePayload,
} from "@/lib/imageValidation";

export const runtime = "nodejs";
export const maxDuration = 60;

interface SuggestedProduct {
  title: string;
  price: number;
  reason?: string;
}

interface OrganizeResponseBody {
  detectedSpace: string;
  detectedItems: string[];
  steps: string[];
  suggestedProducts: SuggestedProduct[];
  afterImagePrompt?: string;
}

const MAX_DEVICE_SCANS_PER_DAY = 2;
const MAX_GLOBAL_SCANS_PER_DAY = 150;
const DAILY_TTL_SECONDS = 26 * 60 * 60;

// Local dev-only in-memory Map (NEVER used in production serverless)
const devCountsMap = new Map<string, number>();

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function hashUserAgent(ua: string): string {
  let hash = 0;
  for (let i = 0; i < ua.length; i += 1) {
    hash = (hash * 31 + ua.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}

function pruneOldKeys(today: string): void {
  if (devCountsMap.size < 500) return;
  for (const key of devCountsMap.keys()) {
    if (!key.startsWith(today) && !key.startsWith(`global_${today}`)) {
      devCountsMap.delete(key);
    }
  }
}

async function reserveScanSlot(
  key: string,
  limit: number
): Promise<number | null> {
  if (isRedisConfigured()) {
    // True atomic Lua EVAL: checks limit, increments, and sets TTL if new in 1 step
    return atomicReserveSlot(key, limit, DAILY_TTL_SECONDS);
  }
  if (process.env.NODE_ENV === "production") {
    // Fail safely in production when no shared atomic store is configured
    return null;
  }
  const current = devCountsMap.get(key) ?? 0;
  if (current >= limit) return -1;
  const next = current + 1;
  devCountsMap.set(key, next);
  return next;
}

async function releaseScanSlot(key: string): Promise<void> {
  if (isRedisConfigured()) {
    await atomicDecrementFloorZero(key);
    return;
  }
  if (process.env.NODE_ENV !== "production") {
    const curr = devCountsMap.get(key) ?? 0;
    devCountsMap.set(key, Math.max(0, curr - 1));
  }
}

function isVipAuthorized(req: NextRequest): boolean {
  return isVipRequestAuthorized(req);
}

function getLocalizedDefaults(lang: string): {
  detectedSpace: string;
  detectedItems: string[];
  steps: string[];
  suggestedProducts: SuggestedProduct[];
} {
  switch (lang) {
    case "gu":
      return {
        detectedSpace: "રસોડાની શેલ્ફ",
        detectedItems: ["સ્ટીલના ડબ્બા", "મસાલાની બરણી", "પ્લાસ્ટિકના ડબ્બા", "બોટલો"],
        steps: [
          "રોજ વપરાતા સ્ટીલના ડબ્બા રસોઈની નજીક એક બાજુ સીધી લાઈનમાં ગોઠવો.",
          "મસાલાની બરણી અને બોટલોને ઊંચાઈ મુજબ ગોઠવો જેથી શેલ્ફમાં વધુ જગ્યા ખુલે.",
          "નાના પેકેટ, ઢાંકણ અને છૂટી વસ્તુઓ એક ધોઈ શકાય તેવી બાસ્કેટમાં રાખો.",
        ],
        suggestedProducts: [
          {
            title: "2-Tier Steel Spice Rack",
            price: 349,
            reason: "મસાલાની બરણી અને ડબ્બા બે માળ પર સાફ અને દેખાય તેમ ગોઠવવા માટે.",
          },
          {
            title: "Transparent Storage Boxes",
            price: 249,
            reason: "નાના પેકેટ અને સૂકો સામાન એકસાથે અલગ રાખવા માટે.",
          },
        ],
      };
    case "gujlish":
      return {
        detectedSpace: "Rasoda ni shelf",
        detectedItems: ["Steel dabbas", "Masala jaro", "Plastic dabbas", "Bottles"],
        steps: [
          "Roz vaprata steel dabbas gas ni najik ek baju seedhi line ma gothvo.",
          "Masala jars ane bottles ne unchai mujab gothvo jethi shelf ma vadhu jagya khule.",
          "Nana packets, dhakan ane chhuti vastu ek basket ke tray ma rakho.",
        ],
        suggestedProducts: [
          {
            title: "2-Tier Steel Spice Rack",
            price: 349,
            reason: "Masala jars ane dabbas vertical jagya ma saaf rakhva mate.",
          },
          {
            title: "Transparent Storage Boxes",
            price: 249,
            reason: "Packets ane dry saman aasani thi shodhi shakay te mate.",
          },
        ],
      };
    case "hi":
      return {
        detectedSpace: "रसोई की शेल्फ",
        detectedItems: ["स्टील के डिब्बे", "मसाले के जार", "प्लास्टिक डिब्बे", "बोतलें"],
        steps: [
          "रोज़ इस्तेमाल होने वाले स्टील के डिब्बे चूल्हे के पास एक तरफ सीधी लाइन में रखें।",
          "मसाले के जार और बोतलों को ऊंचाई के हिसाब से सजाएं ताकि ज़्यादा जगह खाली हो।",
          "छोटे पैकेट, ढक्कन और बिखरा सामान एक बास्केट या ट्रे में इकट्ठा रखें।",
        ],
        suggestedProducts: [
          {
            title: "2-Tier Steel Spice Rack",
            price: 349,
            reason: "मसाले के जार और डिब्बे कम जगह में साफ और दिखने योग्य रखने के लिए।",
          },
          {
            title: "Transparent Storage Boxes",
            price: 249,
            reason: "छोटे पैकेट और सूखा सामान एक साथ व्यवस्थित रखने के लिए।",
          },
        ],
      };
    case "hinglish":
      return {
        detectedSpace: "Rasoi ki shelf",
        detectedItems: ["Steel dabbas", "Masala jars", "Plastic containers", "Bottles"],
        steps: [
          "Roz use hone wale steel dabbas gas ke paas ek side seedhi line mein rakhein.",
          "Masala jars aur bottles ko height ke hisaab se lagayein taaki zyada space khule.",
          "Chhote packets, dhakan aur loose saman ek washable basket mein rakhein.",
        ],
        suggestedProducts: [
          {
            title: "2-Tier Steel Spice Rack",
            price: 349,
            reason: "Vertical space use karke masala jars aur dabbas neat rakhne ke liye.",
          },
          {
            title: "Transparent Storage Boxes",
            price: 249,
            reason: "Packets aur dry items ek saath group karke aasani se mil jaayein.",
          },
        ],
      };
    case "mr":
      return {
        detectedSpace: "स्वयंपाकघरातील शेल्फ",
        detectedItems: ["स्टीलचे डबे", "मसाल्याच्या बरण्या", "प्लास्टिक डबे", "बाटल्या"],
        steps: [
          "दररोज लागणारे स्टीलचे डबे गॅसजवळ एका रांगेत व्यवस्थित ठेवा.",
          "मसाल्याच्या बरण्या आणि बाटल्या उंचीनुसार लावा म्हणजे शेल्फवर मोकळी जागा मिळेल.",
          "लहान पॅकेट्स आणि सुटे सामान एका बास्केट किंवा ट्रेमध्ये एकत्र ठेवा.",
        ],
        suggestedProducts: [
          {
            title: "2-Tier Steel Spice Rack",
            price: 349,
            reason: "बरण्या आणि डबे कमी जागेत नीटनेटके ठेवण्यासाठी.",
          },
          {
            title: "Transparent Storage Boxes",
            price: 249,
            reason: "सुके सामान आणि पॅकेट्स सहज सापडण्यासाठी.",
          },
        ],
      };
    case "ta":
      return {
        detectedSpace: "சமையலறை அலமாரி",
        detectedItems: ["எஃகு டப்பாக்கள்", "மசாலா ஜாடிகள்", "பிளாஸ்டிக் டப்பாக்கள்", "பாட்டில்கள்"],
        steps: [
          "தினமும் பயன்படுத்தும் டப்பாக்களை அடுப்பின் அருகே நேராக வரிசையில் வைக்கவும்.",
          "மசாலா ஜாடிகள் மற்றும் பாட்டில்களை உயரத்தின் அடிப்படையில் அடுக்கவும்.",
          "சிறிய பாக்கெட்டுகள் மற்றும் மூடிகளை ஒரு கூடையிலோ தட்டிலோ சேர்த்து வைக்கவும்.",
        ],
        suggestedProducts: [
          {
            title: "2-Tier Steel Spice Rack",
            price: 349,
            reason: "மசாலா ஜாடிகளை குறைந்த இடத்தில் நேர்த்தியாக அடுக்க.",
          },
          {
            title: "Transparent Storage Boxes",
            price: 249,
            reason: "பாக்கெட்டுகளையும் பொருட்களையும் எளிதாக கண்டுபிடிக்க.",
          },
        ],
      };
    case "en":
    default:
      return {
        detectedSpace: "Kitchen Shelf",
        detectedItems: ["Steel dabbas", "Spice jars", "Plastic containers", "Bottles"],
        steps: [
          "Group daily steel dabbas together on one side near your cooking area for easy reach.",
          "Arrange glass masala jars and bottles by height in straight rows to open up shelf space.",
          "Keep smaller packets, lids, and loose items inside one washable basket or tray.",
        ],
        suggestedProducts: [
          {
            title: "2-Tier Steel Spice Rack",
            price: 349,
            reason: "Uses vertical space so spice jars and dabbas stay neat and visible.",
          },
          {
            title: "Transparent Storage Boxes",
            price: 249,
            reason: "Keeps packets and dry items grouped and easy to find.",
          },
        ],
      };
  }
}

function getLanguageInstruction(lang: string): string {
  switch (lang) {
    case "gu":
      return "Gujarati (using simple everyday Gujarati script)";
    case "gujlish":
      return "Gujlish (conversational Gujarati written in English letters, keeping common words like rack, box, shelf, dabba, spice jar in simple English)";
    case "hi":
      return "Hindi (using simple everyday Devanagari script)";
    case "hinglish":
      return "Hinglish (conversational Hindi written in English letters, keeping common words like rack, box, shelf, dabba, spice jar in simple English)";
    case "mr":
      return "Marathi (using simple everyday Devanagari script)";
    case "ta":
      return "Tamil (using simple everyday Tamil script)";
    case "en":
    default:
      return "Simple Indian English";
  }
}

function extractBase64Payload(raw: string): string {
  const commaIdx = raw.indexOf(",");
  return commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw;
}

export async function POST(req: NextRequest) {
  // Defense-in-depth auth & release gate at API boundary (runs BEFORE Redis/body/AI):
  // - If kill-switch gate is false: reject any request carrying a session cookie with 403.
  // - If gate is true and a session cookie is present: validate online and allow ONLY `active`
  //   accounts (`pending_mobile`, `disabled`, invalid, expired, and revoked fail closed).
  // - Unauthenticated prototype / Demo Mode requests (no session cookie) remain allowed.
  const hasAuthSessionCookie = Boolean(
    req.cookies.get(SESSION_COOKIE_PROD)?.value ||
      req.cookies.get(SESSION_COOKIE_DEV)?.value
  );
  const apiGate = evaluateHouseholdApiGate({
    pathname: "/api/organize",
    hasAuthSessionCookie,
  });
  if (!apiGate.allow) {
    return NextResponse.json(
      {
        ok: false,
        error: apiGate.error,
        releaseGate: "stage_3_4_required",
      },
      { status: apiGate.status, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (hasAuthSessionCookie) {
    const rawToken = getSessionTokenFromRequest(req);
    if (!rawToken) {
      const res = NextResponse.json(
        { ok: false, error: "unauthenticated" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
      clearSessionCookie(res);
      return res;
    }
    if (!getDatabaseUrl()) {
      return NextResponse.json(
        { ok: false, error: "service_unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    try {
      const db = getIdentityDb();
      const validation = await validateAuthSession(db, rawToken);
      if (!validation.ok) {
        const res = NextResponse.json(
          {
            ok: false,
            error:
              validation.reason === "account_disabled"
                ? "account_disabled"
                : "unauthenticated",
          },
          {
            status: validation.reason === "account_disabled" ? 403 : 401,
            headers: { "Cache-Control": "no-store" },
          }
        );
        clearSessionCookie(res);
        return res;
      }
      if (!canAccessHouseholdWorkspace(validation.session.registrationStatus)) {
        return NextResponse.json(
          { ok: false, error: "mobile_registration_required" },
          { status: 403, headers: { "Cache-Control": "no-store" } }
        );
      }
    } catch {
      return NextResponse.json(
        { ok: false, error: "service_unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  const vip = isVipAuthorized(req);
  const today = getTodayKey();
  pruneOldKeys(today);

  const clientIp = getTrustedClientIp(req.headers);
  const userAgent = req.headers.get("user-agent") || "unknown";
  const uaHash = hashUserAgent(userAgent);
  const deviceKey = `${today}_${clientIp}_${uaHash}`;
  const globalKey = `global_${today}`;

  // Enforce bounded streaming body size BEFORE parsing JSON
  const bounded = await readBoundedRequestText(req, MAX_ORGANIZE_REQUEST_BYTES);
  if (!bounded.ok) {
    return NextResponse.json(
      { fallback: true, reason: bounded.error, vip },
      { status: bounded.status }
    );
  }

  let body: { imageBase64?: unknown; mimeType?: unknown; language?: unknown };
  try {
    const parsedJson = JSON.parse(bounded.text);
    if (!parsedJson || typeof parsedJson !== "object" || Array.isArray(parsedJson)) {
      return NextResponse.json(
        { fallback: true, reason: "invalid_json", vip },
        { status: 400 }
      );
    }
    body = parsedJson as {
      imageBase64?: unknown;
      mimeType?: unknown;
      language?: unknown;
    };
  } catch {
    return NextResponse.json(
      { fallback: true, reason: "invalid_json", vip },
      { status: 400 }
    );
  }

  const language = typeof body.language === "string" ? body.language : "gu";
  const rawBase64 = typeof body.imageBase64 === "string" ? body.imageBase64 : "";
  const declaredMime = typeof body.mimeType === "string" ? body.mimeType : "";

  const validated = validateImagePayload(rawBase64, declaredMime);
  if (!validated.ok) {
    return NextResponse.json(
      { fallback: true, reason: validated.error, vip },
      { status: validated.status }
    );
  }

  const { base64: imageBase64, mimeType } = validated;

  // Atomic Lua reservation BEFORE expensive AI processing
  let remaining: number | null = null;
  let rateLimitMode: "redis" | "dev-memory" | "unconfigured-prod" | "vip" = "vip";
  let reservedDevice = false;
  let reservedGlobal = false;

  if (!vip) {
    const devReserved = await reserveScanSlot(deviceKey, MAX_DEVICE_SCANS_PER_DAY);
    if (devReserved === null) {
      // Production without shared atomic Redis: fail safely
      const defaults = getLocalizedDefaults(language);
      return NextResponse.json(
        {
          ok: true,
          fallback: true,
          reason: "rate_limit_store_unconfigured",
          rateLimitMode: "unconfigured-prod",
          vip: false,
          remaining: 0,
          visionSource: "fallback-smart",
          detectedSpace: defaults.detectedSpace,
          detectedItems: defaults.detectedItems,
          steps: defaults.steps,
          suggestedProducts: defaults.suggestedProducts,
          organizedImageBase64: null,
          organizedImageMimeType: null,
          organizedImageDataUrl: null,
          imageSource: "none",
        },
        { status: 503 }
      );
    }
    if (devReserved === -1) {
      return NextResponse.json(
        {
          limitReached: true,
          remaining: 0,
          message: "Daily 2-scan limit reached for this device. Resets tomorrow.",
        },
        { status: 429 }
      );
    }
    reservedDevice = true;

    const globReserved = await reserveScanSlot(globalKey, MAX_GLOBAL_SCANS_PER_DAY);
    if (globReserved === null) {
      await releaseScanSlot(deviceKey);
      return NextResponse.json(
        {
          fallback: true,
          reason: "rate_limit_store_unconfigured",
          message: "AI scan service is temporarily unavailable.",
        },
        { status: 503 }
      );
    }
    if (globReserved === -1) {
      await releaseScanSlot(deviceKey);
      return NextResponse.json(
        {
          limitReached: true,
          remaining: 0,
          message: "Daily community AI scan cap reached. Please try again tomorrow.",
        },
        { status: 429 }
      );
    }
    reservedGlobal = true;
    remaining = Math.max(0, MAX_DEVICE_SCANS_PER_DAY - devReserved);
    rateLimitMode = isRedisConfigured() ? "redis" : "dev-memory";
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";

  const langInstruction = getLanguageInstruction(language);

  const prompt = `You are Sangini, a warm, practical Indian homemaker companion.
Carefully inspect this uploaded photo of a home, kitchen, fridge, cupboard, shelf, or room space.

Respond strictly in valid JSON matching this exact schema:
{
  "detectedSpace": "Short name of the space visible in the photo",
  "detectedItems": ["specific visible item 1", "specific visible item 2", "specific visible item 3"],
  "steps": [
    "Practical budget-friendly step 1 tailored to the exact items seen",
    "Practical budget-friendly step 2 tailored to the exact items seen",
    "Practical budget-friendly step 3 tailored to the exact items seen"
  ],
  "suggestedProducts": [
    { "title": "Short Indian product name (e.g. 2-Tier Steel Spice Rack)", "price": 349, "reason": "One short line on how it helps this photo" },
    { "title": "Short Indian product name (e.g. Transparent Fridge Storage Boxes)", "price": 249, "reason": "One short line on how it helps this photo" }
  ],
  "afterImagePrompt": "Detailed English visual prompt describing THIS exact Indian home space (same wall color, tiles, lighting, shelves, and containers) neatly decluttered and arranged in straight rows, labeled steel dabbas, and tidy baskets, realistic smartphone photography"
}

Rules:
1. Identify ONLY real items actually visible in the photo (e.g., steel dabbas, spice jars, plastic containers, folded clothes, toiletries, utensils, bottles). List 3 to 6 items.
2. CRITICAL LANGUAGE RULE: Write detectedSpace, detectedItems, steps, and suggestedProducts reasons STRICTLY in ${langInstruction}. Do NOT reply in English unless ${langInstruction} is English.
3. Keep ONLY afterImagePrompt in English (for image generation) and product titles short/searchable on Amazon India, with realistic budget prices in INR integers (between 149 and 799).
4. Strictly DO NOT use any emojis, icons, asterisks, or markdown symbols in any text field so text-to-speech reads cleanly.
5. Return ONLY the JSON object.`;

  const localizedDefaults = getLocalizedDefaults(language);
  let detectedSpace = localizedDefaults.detectedSpace;
  let detectedItems: string[] = localizedDefaults.detectedItems;
  let steps: string[] = localizedDefaults.steps;
  let suggestedProducts: SuggestedProduct[] = localizedDefaults.suggestedProducts;
  let afterImagePrompt =
    "Realistic smartphone photograph of a neatly organized, decluttered modern Indian kitchen shelf and counter, keeping warm home lighting, tiled backsplash, straight rows of clean steel dabbas, glass spice jars on a 2-tier rack, tidy storage baskets, no clutter, natural indoor lighting.";
  let visionSource = "fallback-smart";

  if (apiKey) {
    // Try multiple Gemini Vision model IDs so account/region availability never causes 404
    const visionModels = [
      "gemini-2.5-flash",
      "gemini-2.0-flash",
      "gemini-flash-latest",
      "gemini-1.5-flash-latest",
    ];
    for (const modelId of visionModels) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`;

        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  {
                    inline_data: {
                      mime_type: mimeType,
                      data: imageBase64,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.4,
              responseMimeType: "application/json",
            },
          }),
        });

        if (!res.ok) {
          continue;
        }

        const payload = await res.json();
        const rawText: string | undefined =
          payload?.candidates?.[0]?.content?.parts?.[0]?.text;

        if (!rawText) continue;

        const cleanedText = rawText
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/```$/i, "")
          .trim();

        const parsed = JSON.parse(cleanedText) as Partial<OrganizeResponseBody>;

        if (typeof parsed.detectedSpace === "string" && parsed.detectedSpace.trim()) {
          detectedSpace = parsed.detectedSpace.trim();
        }
        if (Array.isArray(parsed.detectedItems)) {
          const filteredItems = parsed.detectedItems
            .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
            .slice(0, 8);
          if (filteredItems.length > 0) detectedItems = filteredItems;
        }
        if (Array.isArray(parsed.steps)) {
          const filteredSteps = parsed.steps
            .filter((step): step is string => typeof step === "string" && step.trim().length > 0)
            .slice(0, 3);
          if (filteredSteps.length === 3) steps = filteredSteps;
        }
        if (Array.isArray(parsed.suggestedProducts)) {
          const filteredProducts = parsed.suggestedProducts
            .filter(
              (p): p is SuggestedProduct =>
                Boolean(p) &&
                typeof p.title === "string" &&
                p.title.trim().length > 0 &&
                typeof p.price === "number" &&
                Number.isFinite(p.price)
            )
            .slice(0, 2);
          if (filteredProducts.length > 0) suggestedProducts = filteredProducts;
        }
        if (
          typeof parsed.afterImagePrompt === "string" &&
          parsed.afterImagePrompt.trim().length > 20
        ) {
          afterImagePrompt = parsed.afterImagePrompt.trim();
        } else {
          afterImagePrompt = `Realistic smartphone photo of a neatly organized, decluttered Indian ${detectedSpace.toLowerCase()}, keeping the same wall color, tiles, lighting, shelves, and existing items (${detectedItems.join(", ")}), arranged cleanly in straight rows with tidy baskets and labeled steel dabbas, natural indoor lighting, no text overlay.`;
        }
        visionSource = modelId;
        break;
      } catch {
        continue;
      }
    }
  }

  // Stage 2A: Attempt Gemini Image-to-Image Makeover (only if API key exists)
  let organizedImageBase64: string | null = null;
  let organizedImageMimeType: string = "image/jpeg";
  let imageSource: "gemini-image" | "pollinations-flux" | "none" = "none";

  if (apiKey) {
    try {
      const imageEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;
      const editPrompt =
        "Edit this exact photo of an Indian home space to show a neatly organized, decluttered 'After' version. Keep the exact same room walls, tiles, lighting, shelves, and the user's existing containers/dabbas/items, but arrange everything cleanly in straight rows, fold loose items neatly, group spices/jars into tidy trays, and clear all clutter. Realistic mobile phone photography, natural indoor lighting.";

      const imgRes = await fetch(imageEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: editPrompt },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: imageBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ["IMAGE"],
          },
        }),
      });

      if (imgRes.ok) {
        const imgPayload = await imgRes.json();
        const parts: Array<{
          inlineData?: { mimeType?: string; data?: string };
          inline_data?: { mime_type?: string; data?: string };
        }> = imgPayload?.candidates?.[0]?.content?.parts || [];

        const imagePart = parts.find(
          (p) => (p.inlineData && p.inlineData.data) || (p.inline_data && p.inline_data.data)
        );
        const rawOut =
          imagePart?.inlineData?.data || imagePart?.inline_data?.data || "";
        const rawMime =
          imagePart?.inlineData?.mimeType ||
          imagePart?.inline_data?.mime_type ||
          "image/png";

        if (rawOut.trim().length > 0) {
          organizedImageBase64 = extractBase64Payload(rawOut).trim();
          organizedImageMimeType = rawMime.startsWith("image/")
            ? rawMime
            : "image/png";
          imageSource = "gemini-image";
        }
      }
    } catch {
      organizedImageBase64 = null;
    }
  }

  // Stage 2B: Guaranteed 100% Free No-Key Fallback (Pollinations Flux at fast 512x512)
  if (!organizedImageBase64) {
    try {
      const concisePrompt = afterImagePrompt.slice(0, 320);
      const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        concisePrompt
      )}?width=512&height=512&model=flux&nologo=true&seed=${Date.now() % 10000}`;
      const pollRes = await fetch(pollUrl, {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(22000),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; SanginiApp/1.0)",
        },
      });
      if (pollRes.ok) {
        const contentType = pollRes.headers.get("content-type") || "image/jpeg";
        if (contentType.startsWith("image/")) {
          const arrayBuf = await pollRes.arrayBuffer();
          const b64 = Buffer.from(arrayBuf).toString("base64");
          if (b64.length > 200) {
            organizedImageBase64 = b64;
            organizedImageMimeType = contentType.split(";")[0] || "image/jpeg";
            imageSource = "pollinations-flux";
          }
        }
      }
    } catch {
      // Keep null if offline
    }
  }

  const organizedImageDataUrl = organizedImageBase64
    ? `data:${organizedImageMimeType};base64,${organizedImageBase64}`
    : null;

  // Release reserved slot only if both AI vision and AI image failed completely
  if (!vip && visionSource === "fallback-smart" && !organizedImageBase64) {
    if (reservedDevice) await releaseScanSlot(deviceKey);
    if (reservedGlobal) await releaseScanSlot(globalKey);
    remaining =
      remaining !== null ? Math.min(MAX_DEVICE_SCANS_PER_DAY, remaining + 1) : null;
  }

  return NextResponse.json({
    ok: true,
    fallback: false,
    vip,
    rateLimitMode,
    remaining: vip ? null : remaining,
    visionSource,
    detectedSpace,
    detectedItems,
    steps,
    suggestedProducts,
    organizedImageBase64,
    organizedImageMimeType,
    organizedImageDataUrl,
    imageSource,
  });
}
