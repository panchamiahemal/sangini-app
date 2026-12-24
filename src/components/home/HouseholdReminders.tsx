"use client";

import React from "react";
import Link from "next/link";
import { Bell, CalendarClock, ReceiptText, Wand2 } from "lucide-react";
import { useSangini } from "@/lib/store";
import { getTodayIsoDate } from "@/lib/memoryProfiler";
import type { MealSlotKey } from "@/types/sangini";

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const SLOT_LABELS_GU: Record<MealSlotKey, string> = {
  breakfast: "સવારનો નાસ્તો",
  tiffin: "ટિફિન બોક્સ",
  lunch: "બપોરની થાળી",
  snacks: "સાંજની ચા-નાસ્તો",
  dinner: "રાતનું ભોજન",
  dessert: "મીઠું મોઢું",
};

function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export function HouseholdReminders() {
  const { state, hydrated, organizerProcessing } = useSangini();
  if (!hydrated) return null;

  const reminders: {
    id: string;
    href: string;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }[] = [];

  // 1. Live background organizer task
  if (organizerProcessing) {
    reminders.push({
      id: "org-active",
      href: "/organizer",
      title: "રૂમ ઓર્ગેનાઇઝર ચાલુ છે",
      subtitle: "તમારો After ફોટો તૈયાર થતાં જ જાણ કરવામાં આવશે.",
      icon: <Wand2 className="h-4 w-4 text-[#075E54]" />,
    });
  }

  // 2. Pending +30 min meal check-in from real store
  const pendingCheckIn = state.pendingMealCheckIns?.[0];
  if (pendingCheckIn) {
    reminders.push({
      id: `chk-${pendingCheckIn.id}`,
      href: "/chat",
      title: "રસોઈ ચેક-ઇન બાકી છે",
      subtitle: `${SLOT_LABELS_GU[pendingCheckIn.mealTime]} માટે શું બનાવ્યું તે જણાવો.`,
      icon: <Bell className="h-4 w-4 text-[#904D00]" />,
    });
  }

  // 3. Next upcoming enabled meal reminder today
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const enabledSlots = (
    Object.entries(state.mealReminders || {}) as [
      MealSlotKey,
      { enabled: boolean; time: string }
    ][]
  )
    .filter(([, cfg]) => cfg?.enabled && cfg?.time)
    .map(([slot, cfg]) => {
      const [hh, mm] = cfg.time.split(":").map(Number);
      const mins = (Number.isFinite(hh) ? hh : 0) * 60 + (Number.isFinite(mm) ? mm : 0);
      return { slot, time: cfg.time, mins };
    })
    .sort((a, b) => a.mins - b.mins);

  const nextMeal =
    enabledSlots.find((s) => s.mins >= nowMinutes) || enabledSlots[0];
  if (nextMeal) {
    const isTomorrow = nextMeal.mins < nowMinutes;
    reminders.push({
      id: `meal-${nextMeal.slot}`,
      href: `/rasoi?meal=${nextMeal.slot}`,
      title: `${SLOT_LABELS_GU[nextMeal.slot]} રિમાઇન્ડર`,
      subtitle: `${isTomorrow ? "આવતીકાલે" : "આજે"} ${formatTime12h(nextMeal.time)} વાગ્યે`,
      icon: <CalendarClock className="h-4 w-4 text-[#075E54]" />,
    });
  }

  // 4. Real expense tracking status from today's local calendar date
  const todayStr = getTodayIsoDate();
  const todayExpenses = (state.expenses || []).filter(
    (e) => e.date && toLocalDateKey(e.date) === todayStr
  );
  if (todayExpenses.length > 0) {
    const todaySum = todayExpenses.reduce((sum, e) => sum + e.amount, 0);
    reminders.push({
      id: "today-hisab",
      href: "/hisab",
      title: "આજનો હિસાબ નોંધાયો છે",
      subtitle: `${todayExpenses.length} નોંધ • કુલ ₹${todaySum.toLocaleString("en-IN")}`,
      icon: <ReceiptText className="h-4 w-4 text-[#075E54]" />,
    });
  } else if ((state.expenses || []).length > 0) {
    reminders.push({
      id: "add-today-hisab",
      href: "/hisab",
      title: "આજનો ખર્ચ નોંધવો છે?",
      subtitle: "દૂધ, શાકભાજી કે કરિયાણાનો ખર્ચ તરત લખો.",
      icon: <ReceiptText className="h-4 w-4 text-[#904D00]" />,
    });
  }

  if (reminders.length === 0) return null;

  return (
    <section aria-label="યાદ અને સૂચનાઓ" className="space-y-2.5">
      <h2 className="px-0.5 font-heading text-lg leading-snug text-on-surface">
        યાદ રાખવા જેવું
      </h2>
      <div className="space-y-2">
        {reminders.slice(0, 3).map((item) => (
          <Link
            key={item.id}
            href={item.href}
            className="flex min-h-[60px] items-center gap-3 rounded-[16px] border border-outline-variant/60 bg-white px-3.5 py-2.5 shadow-card transition active:scale-[0.99]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFEAE2]">
              {item.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold leading-snug text-on-surface">
                {item.title}
              </p>
              <p className="truncate text-xs text-on-surface-variant">
                {item.subtitle}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
