"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  Sparkles,
  Users,
} from "lucide-react";
import { BottomNav } from "@/components/BottomNav";
import { SectionGuidanceTip } from "@/components/guidance/SectionGuidanceTip";

export default function EarningPage() {
  return (
    <div className="flex min-h-svh flex-col bg-[#EFEAE2]">
      <header className="sticky top-0 z-20 flex items-center gap-2.5 bg-[#075E54] px-4 py-3 text-white shadow-sm">
        <Link
          href="/home"
          aria-label="ઘર પર પાછા જાઓ (Back to Home)"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-heading text-lg leading-snug">
            મારી કમાણીની સફર
          </h1>
          <p className="text-[11px] text-[#D9FDD3]">
            તમારી આવડતને ઓળખો અને આગળ વધો
          </p>
        </div>
      </header>

      <main className="sangini-page-enter gu-leading flex-1 space-y-4 px-4 pb-32 pt-4">
        <SectionGuidanceTip
          tipId="earning-intro-tip"
          section="earning"
          title="તમારી ગતિએ આગળ વધો"
          body="અહીંથી નવી આવડત શીખો અથવા મેરા હુનરમાં તમારી કલા રજૂ કરો."
        />

        <section className="rounded-[20px] border border-[#075E54]/15 bg-white p-4 shadow-card">
          <h2 className="font-heading text-xl text-[#075E54]">
            તમારી આવડત, તમારી ઓળખ
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-on-surface-variant">
            તમારી અનુકૂળતા મુજબ નવી કુશળતા શીખો અને યોગ્ય તકો વિશે માહિતી મેળવો.
          </p>
        </section>

        {/* Track 1: Guided Learning */}
        <section className="rounded-[20px] border border-outline-variant/60 bg-white p-4 shadow-card">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#D9FDD3] text-[#075E54]">
              <BookOpen className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-heading text-lg leading-snug text-on-surface">
                શીખો અને આગળ વધો
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
                ઘરકામની સાથે સરળ પગલાંઓમાં નવી આવડત અને ડિજિટલ જાણકારી શીખો.
              </p>
            </div>
          </div>

          <div className="mt-3.5 space-y-2">
            <Link
              href="/communities"
              className="flex min-h-[48px] w-full items-center justify-between rounded-2xl bg-[#ECF2EE] px-4 text-sm font-semibold text-[#075E54] transition active:scale-[0.98]"
            >
              <span className="inline-flex items-center gap-2">
                <Users className="h-4 w-4" />
                જ્ઞાન અને સેવા સમુદાય
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/guide"
              className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-outline-variant bg-white px-4 text-sm font-semibold text-on-surface transition active:scale-[0.98]"
            >
              <span>એપ શીખવાની માર્ગદર્શિકા</span>
              <ArrowRight className="h-4 w-4 text-on-surface-variant" />
            </Link>
          </div>
        </section>

        {/* Track 2: Skill Showcase */}
        <section className="rounded-[20px] border border-[#FE932C]/35 bg-[#FFEDE3] p-4 shadow-card">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FE932C]/25 text-[#904D00]">
              <Compass className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-heading text-lg leading-snug text-[#663500]">
                તમારું હુનર રજૂ કરો
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#663500]/90">
                તમારી આવડત, ઘરે બનાવેલી વસ્તુઓ કે સેવાઓ મેરા હુનરમાં રજૂ કરો અને અન્ય બહેનો સાથે શેર કરો.
              </p>
            </div>
          </div>

          <div className="mt-3.5 space-y-2">
            <Link
              href="/hunar"
              className="flex min-h-[48px] w-full items-center justify-between rounded-2xl bg-[#075E54] px-4 text-sm font-semibold text-white transition active:scale-[0.98]"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="h-4 w-4" />
                મારું હુનર (૨૪ કલાકની સ્ટોરી)
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/updates"
              className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-[#904D00]/20 bg-white px-4 text-sm font-semibold text-[#663500] transition active:scale-[0.98]"
            >
              <span>અન્ય બહેનોના હુનર જુઓ</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>

        <p className="px-1 text-center text-xs leading-relaxed text-on-surface-variant">
          નોંધ: આ વિભાગ શીખવા અને આવડત રજૂ કરવા માટે છે. અહીં કોઈ નિશ્ચિત ગ્રાહક, ઓર્ડર, કામ કે આવકની ખાતરી આપવામાં આવતી નથી. Sangini Marketplace એક અલગ સેવા છે, આ એપની અંદરનું માર્કેટપ્લેસ નથી.
        </p>
      </main>

      <BottomNav />
    </div>
  );
}
