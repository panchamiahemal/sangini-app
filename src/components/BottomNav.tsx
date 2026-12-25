"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  UtensilsCrossed,
  Wallet,
  Sparkles,
  User,
} from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/home",
    label: "ઘર",
    ariaLabel: "Home",
    icon: Home,
    match: ["/home", "/chat", "/chats", "/organizer", "/guide"],
  },
  {
    href: "/rasoi",
    label: "રસોઈ",
    ariaLabel: "Rasoi",
    icon: UtensilsCrossed,
    match: ["/rasoi"],
  },
  {
    href: "/hisab",
    label: "હિસાબ",
    ariaLabel: "Hisab",
    icon: Wallet,
    match: ["/hisab"],
  },
  {
    href: "/earning",
    label: "કમાણી",
    ariaLabel: "Earning",
    icon: Sparkles,
    match: ["/earning", "/hunar", "/updates", "/story", "/communities"],
  },
  {
    href: "/profile",
    label: "પ્રોફાઇલ",
    ariaLabel: "Profile",
    icon: User,
    match: ["/profile", "/rewards"],
  },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      id="primary-bottom-nav"
      aria-label="Primary navigation"
      className="pb-safe-nav fixed bottom-0 left-1/2 z-30 grid w-full max-w-[420px] -translate-x-1/2 grid-cols-5 gap-0.5 border-t border-outline-variant bg-white/95 px-1.5 pt-1.5 shadow-[0_-2px_10px_rgba(7,94,84,0.08)] backdrop-blur-sm"
    >
      {NAV_ITEMS.map((item) => {
        const active = item.match.some(
          (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
        );
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-label={item.ariaLabel}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold leading-tight transition-[transform,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.96] ${
              active
                ? "text-[#075E54]"
                : "text-on-surface-variant hover:text-[#075E54]"
            }`}
          >
            <span
              className={`inline-flex items-center justify-center rounded-full px-3 py-1 transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                active ? "bg-[#D9FDD3] text-[#075E54]" : "bg-transparent"
              }`}
            >
              <Icon
                className="h-[19px] w-[19px]"
                strokeWidth={active ? 2.4 : 1.9}
              />
            </span>
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
