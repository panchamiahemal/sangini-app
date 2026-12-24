"use client";

import React from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useSangini } from "@/lib/store";

const TOUR_STEPS = [
  {
    id: "home",
    title: "તમારું ઘર (Home Dashboard)",
    body: "અહીંથી તમે આજની રસોઈ, ઘરનો હિસાબ, રૂમ ગોઠવો અને મારું હુનર એક જ ટૅપમાં ખોલી શકો છો.",
    targetId: "tour-home-actions",
    position: "bottom" as const,
  },
  {
    id: "ai",
    title: "સંગિની AI સહાયક",
    body: "બોલીને કે લખીને ખર્ચ લખો અથવા રસોઈ વિશે પૂછો. ખર્ચ સેવ કરતા પહેલા હંમેશા તમારી મંજૂરી લેવાશે.",
    targetId: "tour-ai-card",
    position: "bottom" as const,
  },
  {
    id: "nav",
    title: "મુખ્ય મેનૂ (Bottom Navigation)",
    body: "ઘર, રસોઈ, હિસાબ, કમાણી અને પ્રોફાઇલ વચ્ચે ગમે ત્યારે સરળતાથી બદલી શકો છો.",
    targetId: "primary-bottom-nav",
    position: "top" as const,
  },
];

export function InteractiveMiniTour() {
  const { state, hydrated, updateGuidance } = useSangini();
  const guidance = state.guidance;

  if (
    !hydrated ||
    !state.profile.onboarded ||
    !guidance ||
    guidance.tourCompleted ||
    guidance.tourSkipped
  ) {
    return null;
  }

  const stepIndex = Math.max(0, Math.min(TOUR_STEPS.length - 1, guidance.tourStep || 0));
  const step = TOUR_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const scrollToTarget = (nextIdx: number) => {
    const nextStep = TOUR_STEPS[nextIdx];
    if (nextStep && typeof document !== "undefined") {
      const el = document.getElementById(nextStep.targetId);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const handleNext = () => {
    if (isLast) {
      updateGuidance({ tourCompleted: true, tourStep: TOUR_STEPS.length });
      return;
    }
    const nextIdx = stepIndex + 1;
    updateGuidance({ tourStep: nextIdx });
    scrollToTarget(nextIdx);
  };

  const handleBack = () => {
    if (isFirst) return;
    const prevIdx = stepIndex - 1;
    updateGuidance({ tourStep: prevIdx });
    scrollToTarget(prevIdx);
  };

  const handleSkip = () => {
    updateGuidance({ tourSkipped: true });
  };

  return (
    <div
      role="dialog"
      aria-label="Sangini Interactive Tour"
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3"
      style={{
        bottom:
          step.position === "top"
            ? "calc(82px + env(safe-area-inset-bottom))"
            : "calc(82px + env(safe-area-inset-bottom))",
      }}
    >
      <div className="pointer-events-auto w-full max-w-[396px] rounded-2xl border-2 border-[#075E54] bg-white p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-block rounded-full bg-[#D9FDD3] px-2.5 py-0.5 text-[10px] font-bold text-[#075E54]">
              પરિચય {stepIndex + 1} / {TOUR_STEPS.length}
            </span>
            <h3 className="mt-1 font-heading text-base text-[#075E54]">
              {step.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            aria-label="ટૂર છોડો (Skip tour)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EFEAE2] text-on-surface-variant"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed text-on-surface-variant">
          {step.body}
        </p>

        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleSkip}
            className="min-h-[38px] rounded-full px-3 text-xs font-semibold text-on-surface-variant"
          >
            છોડો (Skip)
          </button>
          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-outline-variant bg-white px-3 text-xs font-semibold text-on-surface"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                પાછળ
              </button>
            )}
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-[#075E54] px-4 text-xs font-semibold text-white"
            >
              <span>{isLast ? "શરૂ કરો" : "આગળ"}</span>
              {!isLast && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
