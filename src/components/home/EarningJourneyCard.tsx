"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";

export function EarningJourneyCard() {
  return (
    <section
      aria-label="મારી કમાણીની સફર"
      className="rounded-[20px] border border-[#FE932C]/35 bg-[#FFEDE3] p-4 shadow-card"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FE932C]/25 text-[#904D00]">
          <Compass className="h-5 w-5" strokeWidth={2.2} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-lg leading-snug text-[#663500]">
            મારી કમાણીની સફર
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#663500]/90">
            તમારી આવડતને ઓળખો, નવું શીખો અને કમાણીની તકો શોધો.
          </p>
        </div>
      </div>

      <Link
        href="/earning"
        className="mt-3.5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#075E54] px-5 text-sm font-semibold text-white transition active:scale-[0.98]"
      >
        <span>મારી સફર શરૂ કરો</span>
        <ArrowRight className="h-4 w-4" />
      </Link>
    </section>
  );
}
