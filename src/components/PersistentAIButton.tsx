"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mic } from "lucide-react";

const VISIBLE_PATHS = ["/rasoi", "/hisab", "/earning", "/profile"];

export function PersistentAIButton() {
  const pathname = usePathname();
  const shouldShow = VISIBLE_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  if (!shouldShow) return null;

  return (
    <div
      className="pointer-events-none fixed left-1/2 z-30 flex w-full max-w-[420px] -translate-x-1/2 justify-end px-4"
      style={{ bottom: "calc(76px + env(safe-area-inset-bottom))" }}
    >
      <Link
        href="/chat"
        aria-label="સંગિની AI સાથે વાત કરો (Open Sangini AI Chat)"
        className="pointer-events-auto inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#075E54] px-4 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(7,94,84,0.28)] transition active:scale-95"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25D366] text-[#161D1B]">
          <Mic className="h-4 w-4" strokeWidth={2.3} />
        </span>
        <span>સંગિની</span>
      </Link>
    </div>
  );
}
