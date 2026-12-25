"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  ChevronRight,
  Mic,
  Search,
  UtensilsCrossed,
  Wallet,
  Wand2,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { STITCH_MEDIA } from "@/lib/media";
import { BottomNav } from "@/components/BottomNav";

export default function AllChatsPage() {
  const { state, monthlyTotal } = useSangini();
  const [search, setSearch] = useState("");

  const lastChat = state.chat[state.chat.length - 1];
  const lastPreview = lastChat?.text || "Tap to talk with Sangini";

  const items = [
    {
      href: "/chat",
      title: "Sangini (AI Saheli)",
      subtitle: lastPreview,
      badge: state.profile.autoSpeak ? "Voice On" : "Online",
      isAvatar: true,
      icon: null as React.ReactNode,
      iconBg: "bg-primary text-white",
    },
    {
      href: "/rasoi",
      title: "Aaj Ki Rasoi",
      subtitle: "7-day seasonal menu, Tithi & Family Poll",
      badge: "Kitchen",
      isAvatar: false,
      icon: <UtensilsCrossed className="h-5 w-5" />,
      iconBg: "bg-saffron-soft text-secondary",
    },
    {
      href: "/hisab",
      title: "Ghar Hisab & Vendors",
      subtitle: `This month: ₹${monthlyTotal.toLocaleString("en-IN")}`,
      badge: "Ledger",
      isAvatar: false,
      icon: <Wallet className="h-5 w-5" />,
      iconBg: "bg-mint-soft text-primary",
    },
    {
      href: "/organizer",
      title: "Room Organizer",
      subtitle: "Photo makeover with Before/After slider",
      badge: "AI Vision",
      isAvatar: false,
      icon: <Wand2 className="h-5 w-5" />,
      iconBg: "bg-saffron-soft text-secondary",
    },
    {
      href: "/rewards",
      title: "Inam & Rewards",
      subtitle: `${state.rewards.coins} Coins • ${state.rewards.streakDays}-day streak`,
      badge: "Awards",
      isAvatar: false,
      icon: <Award className="h-5 w-5" />,
      iconBg: "bg-mint-soft text-primary",
    },
    {
      href: "/guide",
      title: "App Guide",
      subtitle: "Simple step-by-step instructions with voice",
      badge: "Help",
      isAvatar: false,
      icon: <BookOpen className="h-5 w-5" />,
      iconBg: "bg-background text-primary",
    },
  ];

  const q = search.trim().toLowerCase();
  const filtered = q
    ? items.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          i.subtitle.toLowerCase().includes(q)
      )
    : items;

  return (
    <div className="flex min-h-svh flex-col bg-surface-container-lowest">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-primary px-4 py-3 text-on-primary shadow-sm">
        <div>
          <h1 className="font-heading text-xl leading-tight">All Chats</h1>
          <p className="text-[11px] text-on-primary-container">
            Pinned Sangini Spaces &amp; Daily Tools
          </p>
        </div>
        <Link
          href="/chat"
          aria-label="Open Sangini Chat"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-voice-mic text-on-surface shadow-sm transition active:scale-95"
        >
          <Mic className="h-5 w-5" />
        </Link>
      </header>

      <div className="border-b border-outline-variant/60 bg-surface-container-lowest px-3 py-2.5">
        <div className="flex min-h-[42px] items-center gap-2 rounded-full bg-background px-3.5">
          <Search className="h-4 w-4 shrink-0 text-on-surface-variant" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Sangini, Rasoi, Hisab..."
            className="flex-1 bg-transparent text-xs text-on-surface outline-none"
          />
        </div>
      </div>

      <main className="sangini-page-enter flex-1 divide-y divide-outline-variant/50 pb-24">
        {filtered.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-background active:bg-surface-container"
          >
            {item.isAvatar ? (
              <div className="relative shrink-0">
                <div className="h-12 w-12 overflow-hidden rounded-full border border-primary bg-white">
                  <img
                    src={STITCH_MEDIA.sanginiAvatar}
                    alt={item.title}
                    className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
                  />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-voice-mic" />
              </div>
            ) : (
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${item.iconBg}`}
              >
                {item.icon}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[15px] font-semibold text-on-surface">
                  {item.title}
                </span>
                <span className="shrink-0 rounded-full bg-background px-2 py-0.5 text-[10px] font-medium text-on-surface-variant">
                  {item.badge}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-on-surface-variant">
                {item.subtitle}
              </p>
            </div>

            <ChevronRight className="h-4 w-4 shrink-0 text-on-surface-variant/70" />
          </Link>
        ))}

        {filtered.length === 0 && (
          <p className="px-4 py-10 text-center text-xs text-on-surface-variant">
            No matching chat found.
          </p>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
