"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MessageCircle,
  MessageSquare,
  CircleDot,
  Users,
  User,
} from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/chat",
    label: "Sangini",
    icon: MessageCircle,
    match: ["/chat"],
  },
  {
    href: "/chats",
    label: "All Chats",
    icon: MessageSquare,
    match: ["/chats", "/rasoi", "/hisab", "/organizer", "/rewards"],
  },
  {
    href: "/updates",
    label: "Updates",
    icon: CircleDot,
    match: ["/updates", "/hunar", "/story"],
  },
  {
    href: "/communities",
    label: "Communities",
    icon: Users,
    match: ["/communities"],
  },
  {
    href: "/profile",
    label: "Profile",
    icon: User,
    match: ["/profile", "/guide"],
  },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className="fixed bottom-0 left-1/2 z-30 grid w-full max-w-[420px] -translate-x-1/2 grid-cols-5 gap-0.5 border-t border-outline-variant bg-surface-container-lowest/95 px-1.5 py-1.5 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] backdrop-blur-sm"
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
            className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-medium transition active:scale-95 ${
              active
                ? "text-primary"
                : "text-on-surface-variant hover:text-primary"
            }`}
          >
            <span
              className={`inline-flex items-center justify-center rounded-full px-3 py-1 transition ${
                active ? "bg-mint-soft text-primary" : ""
              }`}
            >
              <Icon
                className="h-[18px] w-[18px]"
                strokeWidth={active ? 2.4 : 1.8}
              />
            </span>
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
