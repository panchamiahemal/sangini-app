"use client";

import React from "react";
import { Info, X } from "lucide-react";
import { useSangini } from "@/lib/store";
import type { LanguageCode } from "@/types/sangini";

interface SectionGuidanceTipProps {
  tipId: string;
  section?: "home" | "rasoi" | "hisab" | "earning" | "profile";
  title: string;
  body: string;
  localizedTitle?: Partial<Record<"gu" | "hi" | "en", string>>;
  localizedBody?: Partial<Record<"gu" | "hi" | "en", string>>;
}

function pickBucket(lang: LanguageCode): "gu" | "hi" | "en" {
  if (lang === "hi" || lang === "hinglish" || lang === "mr") return "hi";
  if (lang === "en" || lang === "ta") return "en";
  return "gu";
}

export function SectionGuidanceTip({
  tipId,
  section,
  title,
  body,
  localizedTitle,
  localizedBody,
}: SectionGuidanceTipProps) {
  const { state, hydrated, updateGuidance } = useSangini();
  const dismissed = state.guidance?.dismissedTips || [];

  if (!hydrated || dismissed.includes(tipId)) {
    return null;
  }

  const bucket = pickBucket(state.profile.language);
  const displayTitle = localizedTitle?.[bucket] || title;
  const displayBody = localizedBody?.[bucket] || body;

  const handleDismiss = () => {
    const nextDismissed = Array.from(new Set([...dismissed, tipId]));
    updateGuidance({
      dismissedTips: nextDismissed,
      seenSections: section ? { [section]: true } : undefined,
    });
  };

  return (
    <aside className="flex items-start gap-2.5 rounded-2xl border border-[#075E54]/20 bg-[#D9FDD3]/60 px-3.5 py-2.5 text-xs text-on-surface">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#075E54]" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-[#075E54]">{displayTitle}</p>
        <p className="mt-0.5 leading-relaxed text-on-surface-variant">
          {displayBody}
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label={bucket === "hi" ? "बंद करें" : bucket === "en" ? "Dismiss tip" : "સૂચના બંધ કરો"}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/80 text-on-surface-variant"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </aside>
  );
}
