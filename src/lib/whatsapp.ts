import type { LanguageCode } from "@/types/sangini";

/** Founder WhatsApp number for 50-user Jetpur pilot reviews */
export const FOUNDER_WHATSAPP = "919898633773";

/** Build a real WhatsApp deep link (opens WhatsApp app or web) */
export function buildWhatsAppUrl(text: string, phone?: string): string {
  const encoded = encodeURIComponent(text);
  const cleanPhone = phone ? phone.replace(/[^\d]/g, "") : "";
  if (cleanPhone) {
    return `https://wa.me/${cleanPhone}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function openWhatsApp(text: string, phone?: string): void {
  const url = buildWhatsAppUrl(text, phone);
  if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export function buildFamilyPollText(
  dish1: string,
  dish2: string,
  language: LanguageCode,
  tithi = "Shravana Ekadashi"
): string {
  if (language === "gu") {
    return `જય શ્રી કૃષ્ણ! આજે ${tithi} છે. રાત્રે જમવામાં શું બનાવવું?\n1️⃣ ${dish1}\n2️⃣ ${dish2}\n\nજલ્દી વોટ આપજો! — Sangini દ્વારા મોકલ્યું`;
  }
  if (language === "hi") {
    return `नमस्ते! आज ${tithi} है। खाने में क्या बनाएं?\n1️⃣ ${dish1}\n2️⃣ ${dish2}\n\nअपनी पसंद बताइए! — Sangini`;
  }
  return `Namaste family! Today is ${tithi}. What should we make today?\n1️⃣ ${dish1}\n2️⃣ ${dish2}\n\nReply 1 or 2! — Sent via Sangini`;
}

export function buildHisabShareText(
  userName: string,
  monthLabel: string,
  total: number,
  breakdown: Record<string, number>
): string {
  const lines = Object.entries(breakdown)
    .filter(([, amt]) => amt > 0)
    .map(([cat, amt]) => `• ${cat}: ₹${amt.toLocaleString("en-IN")}`)
    .join("\n");

  return `📊 *${userName} — Ghar Hisab (${monthLabel})*\n${lines}\n\n*Total: ₹${total.toLocaleString("en-IN")}*\nTracked easily with Sangini (100% Free PWA)`;
}

export function buildFeedbackWhatsAppUrl(params: {
  rating: number;
  favoriteFeature: string;
  comment: string;
  testerName: string;
  city: string;
  language: string;
}): string {
  const stars = "⭐".repeat(Math.max(1, Math.min(5, params.rating)));
  const message = [
    `🌸 *Sangini 50-User Test Feedback*`,
    `Rating: ${stars} (${params.rating}/5)`,
    `Name: ${params.testerName || "Tester"} (${params.city || "Gujarat"})`,
    `Language: ${params.language}`,
    `Favorite Feature: ${params.favoriteFeature}`,
    params.comment ? `Review: ${params.comment}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return buildWhatsAppUrl(message, FOUNDER_WHATSAPP);
}
