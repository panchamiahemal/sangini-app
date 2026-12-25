"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Camera,
  Heart,
  Lock,
  Mic,
  ReceiptText,
  Sparkles,
  UtensilsCrossed,
  Volume2,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { LANGUAGE_OPTIONS } from "@/lib/seed";
import { GUIDE_CONTENT, type GuideIconKey } from "@/lib/guideData";
import { getDefaultRateForLang, speakText } from "@/lib/speech";
import { BottomNav } from "@/components/BottomNav";

function GuideIcon({ icon }: { icon: GuideIconKey }) {
  switch (icon) {
    case "mic":
      return <Mic className="h-5 w-5" />;
    case "utensils":
      return <UtensilsCrossed className="h-5 w-5" />;
    case "receipt":
      return <ReceiptText className="h-5 w-5" />;
    case "camera":
      return <Camera className="h-5 w-5" />;
    case "heart":
      return <Heart className="h-5 w-5" />;
    case "sparkles":
      return <Sparkles className="h-5 w-5" />;
    case "award":
      return <Award className="h-5 w-5" />;
    case "lock":
    default:
      return <Lock className="h-5 w-5" />;
  }
}

export default function HowToUseGuidePage() {
  const { state, updateProfile } = useSangini();
  const lang = state.profile.language;
  const pack = GUIDE_CONTENT[lang] || GUIDE_CONTENT.gu;
  const rate = state.profile.voiceRate ?? getDefaultRateForLang(lang);

  const handleListen = (script: string) => {
    speakText(script, lang, {
      rate,
      voiceName: state.profile.preferredVoiceName,
    });
  };

  return (
    <div className="flex min-h-svh flex-col bg-background">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center gap-2.5 bg-primary px-4 py-3 text-on-primary shadow-sm">
        <Link
          href="/chat"
          aria-label="Back to Chat"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary-container text-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-heading text-lg leading-tight">{pack.pageTitle}</h1>
          <p className="text-[11px] text-on-primary-container">{pack.pageSubtitle}</p>
        </div>
      </header>

      <main className="sangini-page-enter flex-1 space-y-4 px-4 pb-28 pt-3">
        {/* 7-Language Switcher Pills */}
        <section className="flex gap-1.5 overflow-x-auto pb-1">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = lang === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => updateProfile({ language: opt.code })}
                className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition active:scale-95 ${
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-outline-variant bg-surface-container-lowest text-on-surface"
                }`}
              >
                {opt.native}
              </button>
            );
          })}
        </section>

        {/* Simple Keywords Guide Box */}
        <section className="rounded-2xl border border-secondary/25 bg-saffron-soft/75 p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2 text-secondary">
            <BookOpen className="h-4 w-4 shrink-0" />
            <h2 className="font-heading text-base">{pack.keywordsTitle}</h2>
          </div>
          <div className="space-y-2.5">
            {pack.keywords.map((kw) => (
              <div
                key={kw.term}
                className="rounded-xl border border-secondary/15 bg-white/90 px-3 py-2.5"
              >
                <p className="text-xs font-bold text-primary">{kw.term}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">
                  {kw.meaning}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 8 Practical Step-by-Step Cards */}
        {pack.cards.map((card, index) => {
          const spokenScript = `${card.title}. ${pack.tapLabel}: ${card.tap} ${pack.doLabel}: ${card.doAction} ${pack.resultLabel}: ${card.result}`;
          return (
            <article
              key={card.id}
              className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${card.accentClass}`}
                >
                  <GuideIcon icon={card.icon} />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                    Card {index + 1} of 8
                  </span>
                  <h2 className="font-heading text-base leading-snug text-on-surface">
                    {card.title}
                  </h2>
                </div>
              </div>

              <div className="mt-3 space-y-2 text-xs leading-relaxed">
                <div className="rounded-xl bg-surface-container-low px-3 py-2">
                  <span className="block font-semibold text-primary">
                    {pack.tapLabel}
                  </span>
                  <span className="text-on-surface">{card.tap}</span>
                </div>
                <div className="rounded-xl bg-mint-soft/70 px-3 py-2">
                  <span className="block font-semibold text-primary">
                    {pack.doLabel}
                  </span>
                  <span className="text-on-surface">{card.doAction}</span>
                </div>
                <div className="rounded-xl bg-saffron-soft/65 px-3 py-2">
                  <span className="block font-semibold text-secondary">
                    {pack.resultLabel}
                  </span>
                  <span className="text-on-surface">{card.result}</span>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleListen(spokenScript)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-4 text-xs font-semibold text-on-surface transition active:scale-95"
                >
                  <Volume2 className="h-4 w-4 text-primary" />
                  {pack.listenLabel}
                </button>

                <Link
                  href={card.href}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-white transition active:scale-95"
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          );
        })}
      </main>

      <BottomNav />
    </div>
  );
}
