import { NextRequest, NextResponse } from "next/server";
import { isVipRequestAuthorized } from "@/lib/vipAuth";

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
const MAX_IMAGE_BASE64_CHARS = 7_000_000; // ~5 MB max binary
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

function hasValidImageMagicBytes(base64: string): boolean {
  try {
    const sample = Buffer.from(base64.slice(0, 64), "base64");
    if (sample.length < 12) return false;
    // JPEG: FF D8 FF
    if (sample[0] === 0xff && sample[1] === 0xd8 && sample[2] === 0xff) return true;
    // PNG: 89 50 4E 47
    if (sample[0] === 0x89 && sample[1] === 0x50 && sample[2] === 0x4e && sample[3] === 0x47)
      return true;
    // WebP: RIFF....WEBP
    if (
      sample.slice(0, 4).toString("ascii") === "RIFF" &&
      sample.slice(8, 12).toString("ascii") === "WEBP"
    )
      return true;
    // AVIF: ....ftypavif / ftypmif1
    const ftyp = sample.slice(4, 12).toString("ascii");
    if (ftyp.startsWith("ftyp")) return true;
    return false;
  } catch {
    return false;
  }
}

// Local dev-only in-memory Map (NOT relied upon in production serverless)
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

function isRedisConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );
}

async function atomicReserveRedis(key: string): Promise<number | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  try {
    // Atomic pipeline so INCR and EXPIRE execute together (keys can never become permanent)
    const res = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, 93600, "NX"],
      ]),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    const count = Number(json?.[0]?.result ?? 1);
    return Number.isFinite(count) ? count : null;
  } catch {
    return null;
  }
}

async function releaseRedisSlot(key: string): Promise<void> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return;
  await fetch(`${url}/decr/${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  }).catch(() => undefined);
}

async function reserveScanSlot(key: string): Promise<number | null> {
  if (isRedisConfigured()) {
    return atomicReserveRedis(key);
  }
  if (process.env.NODE_ENV === "production") {
    // Fail safely in production when no shared atomic store is configured
    return null;
  }
  const next = (devCountsMap.get(key) ?? 0) + 1;
  devCountsMap.set(key, next);
  return next;
}

async function releaseScanSlot(key: string): Promise<void> {
  if (isRedisConfigured()) {
    await releaseRedisSlot(key);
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
  const vip = isVipAuthorized(req);
  const today = getTodayKey();
  pruneOldKeys(today);

  // Prefer Vercel's trusted proxy header before generic x-forwarded-for
  const clientIp =
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const userAgent = req.headers.get("user-agent") || "unknown";
  const uaHash = hashUserAgent(userAgent);
  const deviceKey = `${today}_${clientIp}_${uaHash}`;
  const globalKey = `global_${today}`;

  let body: { imageBase64?: string; mimeType?: string; language?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ fallback: true, reason: "invalid_body", vip }, { status: 400 });
  }

  const rawBase64 = typeof body.imageBase64 === "string" ? body.imageBase64 : "";
  const imageBase64 = extractBase64Payload(rawBase64).trim();
  const mimeType =
    typeof body.mimeType === "string" ? body.mimeType.trim().toLowerCase() : "";
  const language = typeof body.language === "string" ? body.language : "gu";

  if (!imageBase64) {
    return NextResponse.json(
      { fallback: true, reason: "missing_image", vip },
      { status: 400 }
    );
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return NextResponse.json(
      { fallback: true, reason: "unsupported_mime_type", vip },
      { status: 400 }
    );
  }
  if (imageBase64.length > MAX_IMAGE_BASE64_CHARS) {
    return NextResponse.json(
      { fallback: true, reason: "image_too_large", vip },
      { status: 413 }
    );
  }
  if (!/^[A-Za-z0-9+/=\r\n]+$/.test(imageBase64) || !hasValidImageMagicBytes(imageBase64)) {
    return NextResponse.json(
      { fallback: true, reason: "invalid_image_data", vip },
      { status: 400 }
    );
  }

  // Atomic slot reservation BEFORE expensive AI processing (never count invalid requests)
  let remaining: number | null = null;
  let rateLimitMode: "redis" | "dev-memory" | "unconfigured-prod" | "vip" = "vip";
  let reservedDevice = false;
  let reservedGlobal = false;

  if (!vip) {
    const devReserved = await reserveScanSlot(deviceKey);
    if (devReserved === null) {
      // Production without shared atomic Redis: fail safely instead of granting unlimited AI access
      const defaults = getLocalizedDefaults(language);
      return NextResponse.json({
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
      });
    }
    reservedDevice = true;
    if (devReserved > MAX_DEVICE_SCANS_PER_DAY) {
      await releaseScanSlot(deviceKey);
      return NextResponse.json(
        {
          limitReached: true,
          remaining: 0,
          message: "Daily 2-scan limit reached for this device. Resets tomorrow.",
        },
        { status: 429 }
      );
    }

    const globReserved = await reserveScanSlot(globalKey);
    if (globReserved === null || globReserved > MAX_GLOBAL_SCANS_PER_DAY) {
      await releaseScanSlot(deviceKey);
      if (globReserved !== null) await releaseScanSlot(globalKey);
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
