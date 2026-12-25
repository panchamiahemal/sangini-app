"use client";

import React, { useEffect, useState, useCallback } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useSangini } from "@/lib/store";
import type { LanguageCode } from "@/types/sangini";

interface TourStepCopy {
  id: string;
  targetId: string;
  title: Record<"gu" | "hi" | "en", string>;
  body: Record<"gu" | "hi" | "en", string>;
}

const TOUR_STEPS: TourStepCopy[] = [
  {
    id: "home",
    targetId: "tour-home-actions",
    title: {
      gu: "તમારું ઘર (Home Actions)",
      hi: "आपका घर (Quick Actions)",
      en: "Your Home Actions",
    },
    body: {
      gu: "અહીંથી તમે આજની રસોઈ, ઘરનો હિસાબ, રૂમ ગોઠવો અને મારું હુનર એક જ ટૅપમાં ખોલી શકો છો.",
      hi: "यहाँ से आप आज की रसोई, घर का हिसाब, रूम ऑर्गनाइज़र और मेरा हुनर एक टैप में खोल सकती हैं।",
      en: "Open Aaj Ki Rasoi, Ghar Hisab, Room Organizer, and Mera Hunar with a single tap.",
    },
  },
  {
    id: "ai",
    targetId: "tour-ai-card",
    title: {
      gu: "સંગિની AI સહાયક",
      hi: "संगीनी AI सहायक",
      en: "Sangini AI Assistant",
    },
    body: {
      gu: "બોલીને કે લખીને ખર્ચ લખો અથવા રસોઈ વિશે પૂછો. ખર્ચ સેવ કરતા પહેલા હંમેશા તમારી મંજૂરી લેવાશે.",
      hi: "बोलकर या लिखकर खर्च जोड़ें या रसोई पूछें। खर्च सेव करने से पहले हमेशा आपकी पुष्टि ली जाएगी।",
      en: "Speak or type to log expenses or ask about meals. Expenses always ask for confirmation before saving.",
    },
  },
  {
    id: "nav",
    targetId: "primary-bottom-nav",
    title: {
      gu: "મુખ્ય મેનૂ (Navigation)",
      hi: "मुख्य मेन्यू (Navigation)",
      en: "Primary Navigation",
    },
    body: {
      gu: "ઘર, રસોઈ, હિસાબ, કમાણી અને પ્રોફાઇલ વચ્ચે ગમે ત્યારે સરળતાથી બદલી શકો છો.",
      hi: "घर, रसोई, हिसाब, कमाई और प्रोफ़ाइल के बीच कभी भी आसानी से जाएँ।",
      en: "Switch effortlessly between Home, Rasoi, Hisab, Earning, and Profile anytime.",
    },
  },
];

function resolveLangBucket(lang: LanguageCode): "gu" | "hi" | "en" {
  if (lang === "hi" || lang === "hinglish" || lang === "mr") return "hi";
  if (lang === "en" || lang === "ta") return "en";
  return "gu";
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function InteractiveMiniTour() {
  const { state, hydrated, updateGuidance } = useSangini();
  const guidance = state.guidance;
  const lang = resolveLangBucket(state.profile.language);

  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewportH, setViewportH] = useState(720);

  const shouldRender = Boolean(
    hydrated &&
      state.profile.onboarded &&
      guidance &&
      !guidance.tourCompleted &&
      !guidance.tourSkipped
  );

  const stepIndex = Math.max(
    0,
    Math.min(TOUR_STEPS.length - 1, guidance?.tourStep || 0)
  );
  const step = TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const measureTarget = useCallback(() => {
    if (!shouldRender || typeof window === "undefined") return;
    setViewportH(window.innerHeight);
    const el = document.getElementById(step.targetId);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = 6;
    setRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.min(window.innerWidth - 8, r.width + pad * 2),
      height: r.height + pad * 2,
    });
  }, [shouldRender, step.targetId]);

  useEffect(() => {
    if (!shouldRender) return;
    let retries = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const locate = () => {
      const el = document.getElementById(step.targetId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(measureTarget, 220);
        return;
      }
      if (retries < 4) {
        retries += 1;
        retryTimer = setTimeout(locate, 250);
      } else {
        // Missing target: skip step gracefully instead of crashing or showing broken overlay
        if (isLast) {
          updateGuidance({ tourCompleted: true, tourStep: TOUR_STEPS.length });
        } else {
          updateGuidance({ tourStep: stepIndex + 1 });
        }
      }
    };

    locate();
    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      if (retryTimer) clearTimeout(retryTimer);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [shouldRender, step.targetId, stepIndex, isLast, measureTarget, updateGuidance]);

  if (!shouldRender) return null;

  // Dynamic card placement: place above target if target is in bottom half of viewport
  const targetIsLow = rect ? rect.top + rect.height / 2 > viewportH * 0.52 : true;
  const cardTop = rect
    ? targetIsLow
      ? Math.max(16, rect.top - 196)
      : Math.min(viewportH - 220, rect.top + rect.height + 12)
    : undefined;

  const labels = {
    step: lang === "hi" ? "परिचय" : lang === "en" ? "Tour" : "પરિચય",
    skip: lang === "hi" ? "छोड़ें" : lang === "en" ? "Skip" : "છોડો",
    back: lang === "hi" ? "पीछे" : lang === "en" ? "Back" : "પાછળ",
    next: lang === "hi" ? "आगे" : lang === "en" ? "Next" : "આગળ",
    finish: lang === "hi" ? "शुरू करें" : lang === "en" ? "Finish" : "શરૂ કરો",
  };

  return (
    <div
      role="dialog"
      aria-label="Sangini Interactive Tour"
      className="fixed inset-0 z-40"
    >
      {/* Dimmed backdrop with real spotlight cutout around target */}
      {rect ? (
        <div
          aria-hidden="true"
          className="sangini-fade-enter pointer-events-none fixed rounded-2xl border-2 border-[#25D366] transition-[opacity,border-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: "0 0 0 9999px rgba(7, 25, 22, 0.58)",
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-black/50"
        />
      )}

      {/* Positioned callout card */}
      <div
        className="fixed left-1/2 z-50 w-[calc(100%-24px)] max-w-[392px] -translate-x-1/2"
        style={
          cardTop !== undefined
            ? { top: cardTop }
            : { bottom: "calc(86px + env(safe-area-inset-bottom))" }
        }
      >
        <div className="sangini-modal-enter rounded-2xl border-2 border-[#075E54] bg-white p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-block rounded-full bg-[#D9FDD3] px-2.5 py-0.5 text-[10px] font-bold text-[#075E54]">
              {labels.step} {stepIndex + 1} / {TOUR_STEPS.length}
            </span>
            <h3 className="mt-1 font-heading text-base text-[#075E54]">
              {step.title[lang]}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => updateGuidance({ tourSkipped: true })}
            aria-label={labels.skip}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFEAE2] text-on-surface-variant"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed text-on-surface-variant">
          {step.body[lang]}
        </p>

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => updateGuidance({ tourSkipped: true })}
            className="min-h-[40px] rounded-full px-3 text-xs font-semibold text-on-surface-variant"
          >
            {labels.skip}
          </button>
          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => updateGuidance({ tourStep: stepIndex - 1 })}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-outline-variant bg-white px-3 text-xs font-semibold text-on-surface"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {labels.back}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                isLast
                  ? updateGuidance({
                      tourCompleted: true,
                      tourStep: TOUR_STEPS.length,
                    })
                  : updateGuidance({ tourStep: stepIndex + 1 })
              }
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-[#075E54] px-4 text-xs font-semibold text-white"
            >
              <span>{isLast ? labels.finish : labels.next}</span>
              {!isLast && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
