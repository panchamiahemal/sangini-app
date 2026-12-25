"use client";

import React from "react";
import Link from "next/link";
import { Award, BookOpen, MessageSquare, Users } from "lucide-react";
import { HomeHeader } from "@/components/home/HomeHeader";
import { SanginiAIEntryCard } from "@/components/home/SanginiAIEntryCard";
import { HouseholdQuickActions } from "@/components/home/HouseholdQuickActions";
import { HomeStaffDashboardCard } from "@/components/home/HomeStaffDashboardCard";
import { EarningJourneyCard } from "@/components/home/EarningJourneyCard";
import { HouseholdReminders } from "@/components/home/HouseholdReminders";
import { HomeGroceryPreview } from "@/components/home/HomeGroceryPreview";
import { BottomNav } from "@/components/BottomNav";
import { InteractiveMiniTour } from "@/components/guidance/InteractiveMiniTour";
import { SectionGuidanceTip } from "@/components/guidance/SectionGuidanceTip";

const MORE_SHORTCUTS = [
  { href: "/staff", label: "સ્ટાફ", icon: Users },
  { href: "/chats", label: "બધી ચેટ", icon: MessageSquare },
  { href: "/rewards", label: "ઈનામ", icon: Award },
  { href: "/guide", label: "માર્ગદર્શિકા", icon: BookOpen },
];

export default function HomePage() {
  return (
    <div className="flex min-h-svh flex-col bg-[#EFEAE2]">
      <HomeHeader />

      <main className="sangini-page-enter gu-leading flex-1 space-y-5 px-4 pb-28 pt-4">
        <SectionGuidanceTip
          tipId="home-welcome-tip"
          section="home"
          title="સંગિનીમાં તમારું સ્વાગત છે"
          body="બોલીને કે લખીને શરૂ કરો. કોઈ પણ માહિતી ફરજિયાત નથી — તમને જરૂર પડે ત્યારે ઉમેરી શકો છો."
        />

        <div id="tour-ai-card">
          <SanginiAIEntryCard />
        </div>

        <div id="tour-home-actions">
          <HouseholdQuickActions />
        </div>

        <HomeStaffDashboardCard />

        <EarningJourneyCard />

        <HouseholdReminders />

        <HomeGroceryPreview />

        {/* Subtle access to preserved secondary sections */}
        <section aria-label="વધુ સુવિધાઓ" className="space-y-2">
          <h2 className="px-0.5 text-xs font-semibold text-on-surface-variant">
            વધુ સુવિધાઓ
          </h2>
          <div className="grid grid-cols-4 gap-2">
            {MORE_SHORTCUTS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-[16px] border border-outline-variant/60 bg-white px-1 py-2.5 text-center shadow-card transition active:scale-95"
                >
                  <Icon className="h-4 w-4 text-[#075E54]" strokeWidth={2.1} />
                  <span className="truncate text-[11px] font-medium text-on-surface">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </main>

      <InteractiveMiniTour />
      <BottomNav />
    </div>
  );
}
