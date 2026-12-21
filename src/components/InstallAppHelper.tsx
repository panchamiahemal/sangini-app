"use client";

import React, { useEffect, useState } from "react";
import { Download, Smartphone, X } from "lucide-react";
import type { LanguageCode } from "@/types/sangini";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const INSTALL_COPY: Record<
  LanguageCode,
  {
    nativeBtn: string;
    guideBtn: string;
    modalTitle: string;
    steps: string[];
    doneBtn: string;
  }
> = {
  gu: {
    nativeBtn: "📲 Install Sangini App",
    guideBtn: "📲 એપ તરીકે સેવ કરો (Save as App)",
    modalTitle: "સંગીનીને હોમ સ્ક્રીન પર સેવ કરો",
    steps: [
      "બ્રાઉઝરની ઉપર જમણી બાજુએ 3 ટપકાં (⋮) પર ટેપ કરો.",
      "જો WhatsApp ની અંદર હોય, તો \"Open in Chrome\" પર ટેપ કરો.",
      "\"Add to Home Screen\" (હોમ સ્ક્રીન પર ઉમેરો) પર ટેપ કરો — સંગીની એક એપ આઈકન તરીકે દેખાશે!",
    ],
    doneBtn: "સમજાઈ ગયું",
  },
  gujlish: {
    nativeBtn: "📲 Install Sangini App",
    guideBtn: "📲 Save as App (Home Screen)",
    modalTitle: "Sangini ne Home Screen par Save karo",
    steps: [
      "Browser na top-right corner par 3 dots (⋮) tap karo.",
      "Jo WhatsApp ma khulyu hoy, to \"Open in Chrome\" tap karo.",
      "\"Add to Home Screen\" tap karo — Sangini real app icon bani jashe!",
    ],
    doneBtn: "Samjai Gayu",
  },
  hi: {
    nativeBtn: "📲 Install Sangini App",
    guideBtn: "📲 ऐप के रूप में सेव करें (Save as App)",
    modalTitle: "संगीनी को होम स्क्रीन पर सेव करें",
    steps: [
      "ब्राउज़र के ऊपर दाईं ओर 3 डॉट्स (⋮) पर टैप करें।",
      "अगर WhatsApp में खुले, तो \"Open in Chrome\" चुनें।",
      "\"Add to Home Screen\" (होम स्क्रीन पर जोड़ें) पर टैप करें — संगीनी ऐप आइकन की तरह दिखने लगेगा!",
    ],
    doneBtn: "समझ गया",
  },
  mr: {
    nativeBtn: "📲 Install Sangini App",
    guideBtn: "📲 अ‍ॅप म्हणून सेव्ह करा (Save as App)",
    modalTitle: "संगीनी होम स्क्रीनवर सेव्ह करा",
    steps: [
      "ब्राउझरच्या वर उजवीकडे 3 डॉट्स (⋮) वर टॅप करा.",
      "WhatsApp मध्ये असल्यास \"Open in Chrome\" निवडा.",
      "\"Add to Home Screen\" वर टॅप करा!",
    ],
    doneBtn: "समजले",
  },
  ta: {
    nativeBtn: "📲 Install Sangini App",
    guideBtn: "📲 செயலியாக சேமிக்கவும் (Save as App)",
    modalTitle: "சங்கீனியை முகப்புத் திரையில் சேர்க்கவும்",
    steps: [
      "உலாவியின் மேல் வலதுபுறத்தில் உள்ள 3 புள்ளிகள் (⋮) ஐத் தட்டவும்.",
      "WhatsApp-இல் இருந்தால் \"Open in Chrome\" என்பதைத் தட்டவும்.",
      "\"Add to Home Screen\" என்பதைத் தட்டவும்!",
    ],
    doneBtn: "புரிந்தது",
  },
  hinglish: {
    nativeBtn: "📲 Install Sangini App",
    guideBtn: "📲 Save as App (Home Screen)",
    modalTitle: "Sangini ko Home Screen par Save karein",
    steps: [
      "Browser ke top-right corner par 3 dots (⋮) tap karein.",
      "Agar WhatsApp ke andar khula ho, to \"Open in Chrome\" tap karein.",
      "\"Add to Home Screen\" tap karein — Sangini real app icon ban jayega!",
    ],
    doneBtn: "Got It",
  },
  en: {
    nativeBtn: "📲 Install Sangini App",
    guideBtn: "📲 Save as App (Add to Home Screen)",
    modalTitle: "Save Sangini to Your Home Screen",
    steps: [
      "Tap the 3 dots (⋮) at the top-right corner of your browser.",
      "If you opened inside WhatsApp, tap \"Open in Chrome\".",
      "Tap \"Add to Home Screen\" so Sangini appears like a real app icon!",
    ],
    doneBtn: "Got It",
  },
};

export function InstallAppHelper({ language }: { language: LanguageCode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const [showGuide, setShowGuide] = useState(false);
  const [installed, setInstalled] = useState(false);

  const copy = INSTALL_COPY[language] || INSTALL_COPY.en;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia?.("(display-mode: standalone)").matches) {
      setInstalled(true);
      return;
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  if (installed) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setInstalled(true);
        }
        setDeferredPrompt(null);
      } catch {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-primary/25 bg-mint-soft px-4 text-xs font-semibold text-primary transition active:scale-[0.98]"
      >
        {deferredPrompt ? (
          <>
            <Download className="h-4 w-4" />
            {copy.nativeBtn}
          </>
        ) : (
          <>
            <Smartphone className="h-4 w-4" />
            {copy.guideBtn}
          </>
        )}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-[400px] rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-heading text-lg text-primary">{copy.modalTitle}</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-low"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ol className="space-y-2.5">
              {copy.steps.map((step, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 rounded-xl bg-surface-container-low p-3 text-xs leading-relaxed text-on-surface"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="touch-target mt-4 w-full rounded-full bg-primary text-sm font-semibold text-white"
            >
              {copy.doneBtn}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
