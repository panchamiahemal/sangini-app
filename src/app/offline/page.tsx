"use client";

import React from "react";
import { RefreshCw, WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#EFEAE2] px-5 py-8 text-center">
      <div className="w-full max-w-[360px] rounded-2xl border border-outline-variant bg-white p-6 shadow-md">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-saffron-soft text-secondary">
          <WifiOff className="h-6 w-6" />
        </div>
        <h1 className="font-heading text-xl text-primary">
          તમે અત્યારે ઑફલાઇન છો
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
          તમારું ખાતું ચકાસવા અને સંગીની ખોલવા માટે ઇન્ટરનેટ કનેક્શન જરૂરી છે.
          ચિંતા કરશો નહીં — આ ફોનમાં સેવ થયેલો તમારો ડેટા સુરક્ષિત છે.
        </p>
        <p className="mt-2 text-[11px] leading-relaxed text-on-surface-variant">
          ઇન્ટરનેટ ફરી ચાલુ થાય એટલે નીચેના બટનથી ફરી પ્રયાસ કરો.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-white transition active:scale-95"
        >
          <RefreshCw className="h-4 w-4" />
          <span>ફરી પ્રયાસ કરો</span>
        </button>
      </div>
    </main>
  );
}
