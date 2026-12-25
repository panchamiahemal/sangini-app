"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { HomeStaffSection } from "@/components/hisab/HomeStaffSection";
import { BottomNav } from "@/components/BottomNav";

/**
 * Dedicated Home Staff route — strictly separate from Ghar Hisab vendor ledgers.
 */
export default function HomeStaffPage() {
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-20 flex items-center gap-2.5 bg-primary px-4 py-3 text-on-primary shadow-md">
        <Link
          href="/home"
          aria-label="Back to Home"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-container"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-heading text-lg leading-tight">
            Home Staff (ઘરનો સ્ટાફ)
          </h1>
          <p className="text-[11px] text-on-primary-container">
            Attendance + Salary — Separate from Ghar Hisab
          </p>
        </div>
      </header>

      <main className="sangini-page-enter flex-1 space-y-3 p-4 pb-28">
        {toast && (
          <div className="rounded-xl bg-primary px-3.5 py-2.5 text-center text-xs font-semibold text-white shadow-md">
            {toast}
          </div>
        )}
        <HomeStaffSection onToast={showToast} />
      </main>

      <BottomNav />
    </div>
  );
}
