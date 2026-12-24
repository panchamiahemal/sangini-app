"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Play, Share2, UtensilsCrossed } from "lucide-react";
import { useSangini } from "@/lib/store";
import {
  MEAL_TIME_TABS,
  getCurrentSeason,
  getRasoiPicks,
  resolvePrimaryFoodType,
} from "@/lib/rasoiData";
import { openWhatsApp } from "@/lib/whatsapp";
import type { MealSlotKey } from "@/types/sangini";

export function MealReminderChatCard({
  mealTime,
  forTomorrow,
  dayIndex,
  timestampLabel,
}: {
  mealTime: MealSlotKey;
  forTomorrow: boolean;
  dayIndex: number;
  timestampLabel?: string;
}) {
  const { state } = useSangini();
  const [selectedIdx, setSelectedIdx] = useState(0);

  const foodType = resolvePrimaryFoodType(state.profile.dietary);
  const season = getCurrentSeason();
  const picks = getRasoiPicks({
    mealTime,
    dayIndex,
    foodType,
    dietaryMode: "regular",
  });
  const selected = picks[selectedIdx] || picks[0];
  const slotMeta = MEAL_TIME_TABS.find((t) => t.key === mealTime);

  const handlePoll = () => {
    const opts = picks.map((p, i) => `${i + 1}. ${p.name}`).join("\n");
    const when = forTomorrow ? "Tomorrow Morning" : "Today";
    openWhatsApp(
      `Aaj Ki Rasoi Poll (${when} - ${slotMeta?.label || mealTime}):\n${opts}\n\nReply 1, 2 or 3. Sent via Sangini.`
    );
  };

  return (
    <article className="max-w-[96%] self-start rounded-2xl rounded-tl-sm border border-primary/25 bg-bubble-incoming p-3.5 shadow-sm">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-semibold text-white">
          <UtensilsCrossed className="h-3 w-3" />
          {slotMeta?.label || mealTime}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            forTomorrow
              ? "bg-saffron-soft text-secondary"
              : "bg-mint-soft text-primary"
          }`}
        >
          {forTomorrow
            ? "For Tomorrow Morning / આવતીકાલ સવાર માટે"
            : `Today • ${season.label.split(" • ")[0]}`}
        </span>
      </div>

      {/* 3 Tappable Picks */}
      <div className="grid grid-cols-3 gap-1.5">
        {picks.map((pick, idx) => {
          const active = idx === selectedIdx;
          return (
            <button
              key={pick.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`flex flex-col items-center gap-1 rounded-xl p-1.5 text-center transition active:scale-95 ${
                active
                  ? "border-2 border-primary bg-mint-soft"
                  : "border border-outline-variant bg-surface-container-low"
              }`}
            >
              <img
                src={pick.image}
                alt={pick.shortName}
                className="h-12 w-full rounded-lg object-cover"
              />
              <span className="line-clamp-2 text-[10px] font-semibold leading-tight text-on-surface">
                {pick.items[0]?.name || pick.shortName}
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Dish Breakdown + Cost */}
      <div className="mt-2.5 rounded-xl border border-outline-variant/60 bg-background px-3 py-2">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-semibold text-on-surface">{selected.name}</p>
          <span className="shrink-0 font-mono text-[11px] font-bold text-success tabular-nums">
            Home ₹{selected.homeCost}{" "}
            <span className="font-normal text-outline line-through">
              ₹{selected.orderCost}
            </span>
          </span>
        </div>
        <p className="mt-1 text-[11px] text-on-surface-variant">
          {selected.items.map((it) => it.name).join(" • ")}
        </p>
      </div>

      {/* Direct Action Buttons inside Chat Card */}
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <a
          href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
            `${selected.name} ${foodType} recipe`
          )}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-full bg-primary px-2.5 text-[11px] font-semibold text-white transition active:scale-95"
        >
          <Play className="h-3.5 w-3.5" />
          YouTube Recipe
        </a>
        <button
          type="button"
          onClick={handlePoll}
          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-full bg-voice-mic px-2.5 text-[11px] font-semibold text-on-surface transition active:scale-95"
        >
          <Share2 className="h-3.5 w-3.5" />
          Send Family Poll
        </button>
      </div>

      <Link
        href={`/rasoi?meal=${mealTime}&day=${dayIndex}`}
        className="mt-1.5 inline-flex min-h-[36px] w-full items-center justify-center rounded-full border border-primary/25 bg-saffron-soft text-[11px] font-semibold text-secondary transition active:scale-95"
      >
        Open Full Thali Menu
      </Link>
      {timestampLabel && (
        <p className="mt-1.5 text-right text-[10px] text-on-surface-variant tabular-nums">
          {timestampLabel}
        </p>
      )}
    </article>
  );
}
