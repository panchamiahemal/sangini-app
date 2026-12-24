"use client";

import React from "react";
import Link from "next/link";
import { WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#EFEAE2] px-5 py-8 text-center">
      <div className="w-full max-w-[360px] rounded-2xl border border-outline-variant bg-white p-6 shadow-md">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-saffron-soft text-secondary">
          <WifiOff className="h-6 w-6" />
        </div>
        <h1 className="font-heading text-xl text-primary">
          તમે અત્યારે ઑફલાઇન છો
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
          જો તમે સંગીની પહેલી વાર ખોલી રહ્યા હોવ તો પ્રથમ વખત ઇન્ટરનેટ જરૂરી છે.
          પહેલાંથી સેવ થયેલા ઘર હિસાબ, રસોઈ અને કરિયાણાની યાદી નીચેથી ખોલી શકો છો.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <Link
            href="/home"
            className="flex min-h-[40px] items-center justify-center rounded-xl bg-primary px-2 text-xs font-semibold text-white"
          >
            ઘર
          </Link>
          <Link
            href="/rasoi"
            className="flex min-h-[40px] items-center justify-center rounded-xl bg-mint-soft px-2 text-xs font-semibold text-primary"
          >
            રસોઈ
          </Link>
          <Link
            href="/hisab"
            className="flex min-h-[40px] items-center justify-center rounded-xl bg-saffron-soft px-2 text-xs font-semibold text-secondary"
          >
            હિસાબ
          </Link>
        </div>
      </div>
    </div>
  );
}
