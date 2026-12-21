"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Volume2 } from "lucide-react";
import { useSangini } from "@/lib/store";
import { LANGUAGE_OPTIONS } from "@/lib/seed";
import { GUIDE_CONTENT } from "@/lib/guideData";
import { speakText } from "@/lib/speech";
import { BottomNav } from "@/components/BottomNav";

export default function HowToUseGuidePage() {
  const { state, updateProfile } = useSangini();
  const lang = state.profile.language;
  const pack = GUIDE_CONTENT[lang] || GUIDE_CONTENT.en;

  return (
    <div className="flex min-h-screen flex-col bg-background">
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

      <main className="flex-1 space-y-3.5 px-4 pb-28 pt-3">
        {/* Language Switcher Pills */}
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

        {/* 5 Visual Guide Cards */}
        {pack.cards.map((card, index) => (
          <article
            key={card.id}
            className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm"
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl ${card.accentClass}`}
              >
                {card.emoji}
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                  Step {index + 1} of 5
                </span>
                <h2 className="font-heading text-base leading-snug text-on-surface">
                  {card.title}
                </h2>
              </div>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-on-surface-variant">
              {card.description}
            </p>

            <p className="mt-2 rounded-xl bg-surface-container-low px-3 py-2 text-[11px] font-medium text-primary">
              {card.example}
            </p>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => speakText(`${card.title}. ${card.description}`, lang)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-3.5 text-xs font-semibold text-on-surface transition active:scale-95"
              >
                <Volume2 className="h-4 w-4 text-primary" />
                {pack.listenLabel}
              </button>

              <Link
                href={card.href}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-full bg-primary px-4 text-xs font-semibold text-white transition active:scale-95"
              >
                {card.ctaLabel}
              </Link>
            </div>
          </article>
        ))}
      </main>

      <BottomNav />
    </div>
  );
}
