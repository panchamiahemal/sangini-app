"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Eye, X } from "lucide-react";
import { useSangini } from "@/lib/store";

export function DemoModeBanner() {
  const router = useRouter();
  const { isDemoMode, exitDemoMode } = useSangini();

  if (!isDemoMode) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-between gap-2 bg-[#FE932C] px-3 py-1.5 text-[11px] font-semibold text-[#161D1B]"
    >
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <Eye className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">
          ડેમો મોડ (Sample Data Only — not saved to personal account)
        </span>
      </span>
      <button
        type="button"
        onClick={() => {
          exitDemoMode();
          router.push("/");
        }}
        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold text-[#663500]"
      >
        <X className="h-3 w-3" />
        Exit
      </button>
    </div>
  );
}
