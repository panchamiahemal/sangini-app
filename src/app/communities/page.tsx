"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Check,
  Palette,
  PiggyBank,
  UserPlus,
  UtensilsCrossed,
} from "lucide-react";
import { BottomNav } from "@/components/BottomNav";

const CIRCLES = [
  {
    id: "rasoi-circle",
    name: "Jetpur & Ahmedabad Rasoi Circle",
    members: 142,
    desc: "Ekadashi farali thali & 15-min tiffin ideas shared",
    time: "10:15 AM",
    href: "/rasoi",
    bg: "bg-saffron-soft text-secondary",
    icon: UtensilsCrossed,
  },
  {
    id: "hunar-makers",
    name: "Mera Hunar Makers",
    members: 89,
    desc: "Bandhani, rangoli & homemade khakhra tips",
    time: "Yesterday",
    href: "/hunar",
    bg: "bg-mint-soft text-primary",
    icon: Palette,
  },
  {
    id: "ghar-cfos",
    name: "Ghar Ki CFOs",
    members: 215,
    desc: "Monthly kirana, dairy & electricity savings",
    time: "Yesterday",
    href: "/hisab",
    bg: "bg-mint-soft text-primary",
    icon: PiggyBank,
  },
];

export default function CommunitiesPage() {
  const [joined, setJoined] = useState<string[]>(["rasoi-circle"]);

  const toggleJoin = (id: string) => {
    setJoined((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="flex min-h-svh flex-col bg-surface-container-lowest">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-primary px-4 py-3 text-on-primary shadow-sm">
        <div>
          <h1 className="font-heading text-xl leading-tight">Communities</h1>
          <p className="text-[11px] text-on-primary-container">
            Trusted neighbourhood circles
          </p>
        </div>
      </header>

      <main className="sangini-page-enter flex flex-1 flex-col divide-y divide-outline-variant/50 pb-28">
        {/* New Community Banner (matches Stitch) */}
        <div className="flex items-center gap-3 bg-surface-container-low px-4 py-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-outline-variant bg-mint-soft text-primary">
            <UserPlus className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-on-surface">New Community</p>
            <p className="text-xs text-on-surface-variant">
              Connect with neighbourhood homemakers
            </p>
          </div>
        </div>

        {CIRCLES.map((c) => {
          const Icon = c.icon;
          const isJoined = joined.includes(c.id);
          return (
            <div
              key={c.id}
              className="flex items-center gap-3 px-4 py-4 transition hover:bg-surface-container-low"
            >
              <Link
                href={c.href}
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-outline-variant ${c.bg}`}
              >
                <Icon className="h-5 w-5" />
              </Link>

              <Link href={c.href} className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-on-surface">
                    {c.name}
                  </span>
                  <span className="shrink-0 text-[11px] text-on-surface-variant">
                    {c.time}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-on-surface-variant">
                  {c.members + (isJoined ? 1 : 0)} members • {c.desc}
                </p>
              </Link>

              <button
                type="button"
                onClick={() => toggleJoin(c.id)}
                className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full px-3 text-[11px] font-semibold transition active:scale-95 ${
                  isJoined
                    ? "bg-mint-soft text-success"
                    : "bg-primary text-white"
                }`}
              >
                {isJoined && <Check className="h-3.5 w-3.5" />}
                {isJoined ? "Joined" : "Join"}
              </button>
            </div>
          );
        })}
      </main>

      <BottomNav />
    </div>
  );
}
