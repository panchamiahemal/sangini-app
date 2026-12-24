"use client";

import React from "react";
import Link from "next/link";
import {
  UtensilsCrossed,
  Wallet,
  Wand2,
  Sparkles,
} from "lucide-react";

const HOUSEHOLD_ACTIONS = [
  {
    href: "/rasoi",
    title: "આજની રસોઈ",
    icon: UtensilsCrossed,
    iconBg: "bg-[#FFEDE3] text-[#904D00]",
  },
  {
    href: "/hisab",
    title: "ઘરનો હિસાબ",
    icon: Wallet,
    iconBg: "bg-[#D9FDD3] text-[#075E54]",
  },
  {
    href: "/organizer",
    title: "રૂમ ગોઠવો",
    icon: Wand2,
    iconBg: "bg-[#ECF2EE] text-[#075E54]",
  },
  {
    href: "/hunar",
    title: "મારું હુનર",
    icon: Sparkles,
    iconBg: "bg-[#FFEDE3] text-[#904D00]",
  },
];

export function HouseholdQuickActions() {
  return (
    <section aria-label="આજનું ઘર" className="space-y-2.5">
      <h2 className="px-0.5 font-heading text-lg leading-snug text-on-surface">
        આજનું ઘર
      </h2>
      <div className="grid grid-cols-2 gap-3">
        {HOUSEHOLD_ACTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex min-h-[104px] flex-col items-start justify-between rounded-[18px] border border-outline-variant/60 bg-white p-4 shadow-card transition active:scale-[0.98]"
            >
              <span
                className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl ${item.iconBg}`}
              >
                <Icon className="h-5 w-5" strokeWidth={2.1} />
              </span>
              <span className="mt-2.5 text-[15px] font-semibold leading-snug text-on-surface">
                {item.title}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
