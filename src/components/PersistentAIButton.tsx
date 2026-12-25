"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Mic } from "lucide-react";

const VISIBLE_PATHS = ["/rasoi", "/hisab", "/earning", "/profile"];

export function PersistentAIButton() {
  const pathname = usePathname();
  const [inputFocused, setInputFocused] = useState(false);

  // Hide while mobile soft keyboard is active on form fields
  useEffect(() => {
    const isEditable = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        el.isContentEditable
      );
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isEditable(e.target)) setInputFocused(true);
    };
    const onFocusOut = () => {
      setTimeout(() => {
        if (!isEditable(document.activeElement)) {
          setInputFocused(false);
        }
      }, 120);
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  const shouldShow = VISIBLE_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  if (!shouldShow) return null;

  return (
    <div
      className="pointer-events-none fixed left-1/2 z-30 flex w-full max-w-[420px] -translate-x-1/2 justify-end px-4"
      style={{ bottom: "calc(78px + env(safe-area-inset-bottom))" }}
    >
      <Link
        href="/chat"
        aria-label="સંગિની AI સાથે વાત કરો (Open Sangini AI Chat)"
        aria-hidden={inputFocused}
        tabIndex={inputFocused ? -1 : undefined}
        className={`inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#075E54] px-4 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(7,94,84,0.28)] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.96] ${
          inputFocused
            ? "pointer-events-none translate-y-2 scale-95 opacity-0"
            : "pointer-events-auto translate-y-0 scale-100 opacity-100"
        }`}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#25D366] text-[#161D1B]">
          <Mic className="h-4 w-4" strokeWidth={2.3} />
        </span>
        <span>સંગિની</span>
      </Link>
    </div>
  );
}
