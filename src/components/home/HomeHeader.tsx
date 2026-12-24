"use client";

import React from "react";
import Link from "next/link";
import { Bell, Settings } from "lucide-react";
import { useSangini } from "@/lib/store";
import { STITCH_MEDIA } from "@/lib/media";

export function HomeHeader() {
  const { state, hydrated, organizerProcessing } = useSangini();
  const rawName = hydrated ? state.profile.name?.trim() : "";
  const firstName = rawName ? rawName.split(/\s+/)[0] : "";

  // Show indicator only for genuinely pending/actionable alerts (not merely enabled settings)
  const hasActionableAlerts =
    hydrated &&
    ((state.pendingMealCheckIns?.length || 0) > 0 || organizerProcessing);

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-2 bg-[#075E54] px-4 py-3 text-white shadow-sm">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-[#D9FDD3]/70 bg-white">
          <img
            src={STITCH_MEDIA.sanginiAvatar}
            alt="સંગિની"
            className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
          />
        </div>
        <div className="min-w-0">
          <h1 className="truncate font-heading text-lg leading-snug">
            {firstName ? `નમસ્તે, ${firstName}!` : "નમસ્તે!"}
          </h1>
          <p className="truncate text-[11px] text-[#D9FDD3]">
            તમારા ઘરની સાચી સહેલી
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <Link
          href="/chat"
          aria-label="સંગિની ચેટ અને બાકી યાદ અપાવનારા સંદેશાઓ (Open Sangini Chat & Pending Alerts)"
          title="સંગિની ચેટ અને સંદેશાઓ"
          className="relative inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition active:scale-95"
        >
          <Bell className="h-5 w-5" />
          {hasActionableAlerts && (
            <span
              aria-label="બાકી સંદેશાઓ ઉપલબ્ધ છે"
              className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#25D366]"
            />
          )}
        </Link>
        <Link
          href="/profile"
          aria-label="પ્રોફાઇલ અને સેટિંગ્સ (Profile and Settings)"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition active:scale-95"
        >
          <Settings className="h-5 w-5" />
        </Link>
      </div>
    </header>
  );
}
