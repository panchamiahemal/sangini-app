"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart2,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Plus,
  Send,
  ShoppingBag,
  ShoppingBasket,
  Trash2,
  UtensilsCrossed,
  Youtube,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useSangini, incrementUserAction } from "@/lib/store";
import { getTodayIsoDate } from "@/lib/memoryProfiler";
import { MODE_CHANGE_EVENT } from "@/lib/persistence";
import {
  GROCERY_CHANGE_EVENT,
  addIngredientsToGroceryList,
  getLocalDateKeyForOffset,
  loadGroceryList,
  loadMealPlan,
  saveGroceryList,
  saveMealPlan,
  type GroceryItem,
  type PlannedMealEntry,
} from "@/lib/groceryList";
import {
  ENGLISH_DAYS,
  GUJARATI_DAYS,
  MEAL_TIME_TABS,
  MONTHS_SHORT,
  SEVEN_DAY_LABELS,
  getCurrentSeason,
  getRasoiPicks,
  getTithiLine,
  resolvePrimaryFoodType,
  type DietaryMenuMode,
  type FoodTypeFilter,
  type MealTimeKey,
} from "@/lib/rasoiData";
import { openWhatsApp } from "@/lib/whatsapp";
import { BottomNav } from "@/components/BottomNav";
import { SectionGuidanceTip } from "@/components/guidance/SectionGuidanceTip";

const FOOD_TYPES: FoodTypeFilter[] = ["Veg", "Jain", "Swaminarayan", "Non-Veg"];

export default function SmartRasoiPage() {
  const router = useRouter();
  const { state, storageContext, updateProfile, lockApp, postMealCheckInTest } = useSangini();
  const todayIso = getTodayIsoDate();
  const cookedTodayNames = useMemo(
    () =>
      (state.mealHistory || [])
        .filter((entry) => entry.date === todayIso)
        .map((entry) => entry.dishName),
    [state.mealHistory, todayIso]
  );

  const [dayOffset, setDayOffset] = useState<number>(0); // 0 = Today, 1..6 rotating week
  const [activeMealTime, setActiveMealTime] = useState<MealTimeKey>(() => {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const slots: MealTimeKey[] = [
      "breakfast",
      "tiffin",
      "lunch",
      "snacks",
      "dinner",
      "dessert",
    ];
    // Respect user's actually enabled meal reminders first
    const configuredUpcoming = slots
      .map((slot) => {
        const cfg = state.mealReminders?.[slot];
        if (!cfg?.enabled || !cfg.time) return null;
        const [hh, mm] = cfg.time.split(":").map(Number);
        if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
        const mins = hh * 60 + mm;
        return mins >= nowMins ? { slot, mins } : null;
      })
      .filter((x): x is { slot: MealTimeKey; mins: number } => Boolean(x))
      .sort((a, b) => a.mins - b.mins);
    if (configuredUpcoming.length > 0) {
      return configuredUpcoming[0].slot;
    }
    // Sensible general defaults across all 6 slots
    if (nowMins < 9 * 60) return "breakfast";
    if (nowMins < 11 * 60) return "tiffin";
    if (nowMins < 14 * 60 + 30) return "lunch";
    if (nowMins < 18 * 60) return "snacks";
    if (nowMins < 21 * 60) return "dinner";
    return "dessert";
  });
  const [groceryItems, setGroceryItems] = useState<GroceryItem[]>([]);
  const [newGroceryName, setNewGroceryName] = useState("");
  const [newGroceryQty, setNewGroceryQty] = useState("1");
  const [groceryOpen, setGroceryOpen] = useState(false);
  const [mealPlan, setMealPlan] = useState<Record<string, PlannedMealEntry>>({});

  useEffect(() => {
    const sync = () => {
      setGroceryItems(loadGroceryList(storageContext));
      setMealPlan(loadMealPlan(storageContext));
    };
    sync();
    if (typeof window !== "undefined" && window.location.hash === "#grocery-list") {
      setGroceryOpen(true);
    }
    window.addEventListener(MODE_CHANGE_EVENT, sync);
    window.addEventListener(GROCERY_CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener(MODE_CHANGE_EVENT, sync);
      window.removeEventListener(GROCERY_CHANGE_EVENT, sync);
    };
  }, [storageContext]);

  // Support deep linking from Chat Meal Reminder Card (/rasoi?meal=breakfast&day=1)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const mealParam = params.get("meal") as MealTimeKey | null;
    const dayParam = params.get("day");
    if (
      mealParam &&
      ["breakfast", "tiffin", "lunch", "snacks", "dinner", "dessert"].includes(
        mealParam
      )
    ) {
      setActiveMealTime(mealParam);
    }
    if (dayParam !== null && Number.isFinite(Number(dayParam))) {
      setDayOffset(Math.max(-1, Math.min(6, Number(dayParam))));
    }
  }, []);
  const [dietaryMode, setDietaryMode] = useState<DietaryMenuMode>("regular");
  const [selectedDishIdx, setSelectedDishIdx] = useState<number>(0);
  const [openPanel, setOpenPanel] = useState<"poll" | "order" | null>(null);
  const [showMore, setShowMore] = useState<boolean>(false);
  const [selectedRecipient, setSelectedRecipient] = useState<string>("Family Group");
  const [pollSuggestion, setPollSuggestion] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);

  const foodType = resolvePrimaryFoodType(state.profile.dietary);
  const season = getCurrentSeason();

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const formattedDateLine = useMemo(() => {
    const base = new Date();
    base.setDate(base.getDate() + dayOffset);
    const d = base.getDay();
    return `${GUJARATI_DAYS[d]}, ${base.getDate()} ${MONTHS_SHORT[base.getMonth()]} ${base.getFullYear()} • ${ENGLISH_DAYS[d]}`;
  }, [dayOffset]);

  const picks = useMemo(() => {
    return getRasoiPicks({
      mealTime: activeMealTime,
      dayIndex: dayOffset,
      foodType,
      dietaryMode,
    });
  }, [activeMealTime, dayOffset, foodType, dietaryMode]);

  const selectedDish = picks[selectedDishIdx] || picks[0];
  const activeTabMeta = MEAL_TIME_TABS.find((t) => t.key === activeMealTime);

  const isThaliSlot = activeMealTime === "lunch" || activeMealTime === "dinner";
  const isSingleBowl = activeMealTime === "dessert";

  const handleShiftDay = (delta: number) => {
    const next = Math.max(-1, Math.min(6, dayOffset + delta));
    setDayOffset(next);
    setSelectedDishIdx(0);
    setDietaryMode("regular");
  };

  const handleSelectDayIndex = (idx: number) => {
    setDayOffset(idx);
    setSelectedDishIdx(0);
  };

  const handleMealTab = (key: MealTimeKey) => {
    setActiveMealTime(key);
    setSelectedDishIdx(0);
    setShowMore(false);
  };

  const handleFoodTypeChange = (next: FoodTypeFilter) => {
    updateProfile({ dietary: [next] });
    setSelectedDishIdx(0);
    if (next !== "Veg" && dietaryMode === "fasting") {
      setDietaryMode("regular");
    }
    showToast(`Menu filtered strictly for ${next}`);
  };

  const currentDateKey = getLocalDateKeyForOffset(dayOffset);
  const planSlotKey = `${currentDateKey}_${activeMealTime}`;
  const plannedForSlot = mealPlan[planSlotKey];
  const isSelectedPlanned = plannedForSlot?.dishId === selectedDish.id;

  const handleTogglePlanDish = () => {
    const next = { ...mealPlan };
    if (isSelectedPlanned) {
      delete next[planSlotKey];
      showToast(`Removed from ${activeMealTime} plan`);
    } else {
      next[planSlotKey] = {
        dateKey: currentDateKey,
        mealTime: activeMealTime,
        dishId: selectedDish.id,
        dishName: selectedDish.name,
      };
      showToast(`Saved ${selectedDish.shortName} to meal plan`);
    }
    setMealPlan(next);
    saveMealPlan(storageContext, next);
    incrementUserAction();
  };

  const handleAddRecipeIngredients = () => {
    const parsedIngs = selectedDish.ingredients
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const { items, addedCount } = addIngredientsToGroceryList(
      storageContext,
      groceryItems,
      parsedIngs,
      selectedDish.shortName
    );
    setGroceryItems(items);
    setGroceryOpen(true);
    showToast(
      addedCount > 0
        ? `Added ${addedCount} ingredients to grocery list`
        : "Ingredients already in grocery list"
    );
  };

  const handleAddManualGrocery = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newGroceryName.trim();
    if (!cleaned) return;
    const existing = groceryItems.find(
      (i) => i.name.trim().toLowerCase() === cleaned.toLowerCase()
    );
    let next: GroceryItem[];
    if (existing) {
      next = groceryItems.map((i) =>
        i.id === existing.id
          ? { ...i, quantity: newGroceryQty.trim() || i.quantity, purchased: false }
          : i
      );
    } else {
      next = [
        {
          id: `groc-${Date.now()}`,
          name: cleaned,
          quantity: newGroceryQty.trim() || "1",
          purchased: false,
        },
        ...groceryItems,
      ];
    }
    setGroceryItems(next);
    saveGroceryList(storageContext, next);
    setNewGroceryName("");
    setNewGroceryQty("1");
  };

  const handleToggleGroceryPurchased = (id: string) => {
    const next = groceryItems.map((i) =>
      i.id === id ? { ...i, purchased: !i.purchased } : i
    );
    setGroceryItems(next);
    saveGroceryList(storageContext, next);
  };

  const handleEditGroceryQty = (id: string, qty: string) => {
    const next = groceryItems.map((i) => (i.id === id ? { ...i, quantity: qty } : i));
    setGroceryItems(next);
    saveGroceryList(storageContext, next);
  };

  const handleRemoveGrocery = (id: string) => {
    const next = groceryItems.filter((i) => i.id !== id);
    setGroceryItems(next);
    saveGroceryList(storageContext, next);
  };

  const handleSendPoll = () => {
    const opts = picks.map((p, idx) => `${idx + 1}️⃣ ${p.name}`).join("\n");
    const extra = pollSuggestion.trim() ? `\n➕ Suggestion: ${pollSuggestion.trim()}` : "";
    const msg = [
      `🍽️ *Aaj Ki Rasoi Poll (${selectedRecipient})*`,
      `${formattedDateLine} • ${foodType}`,
      `${getTithiLine(dayOffset, dietaryMode)}`,
      ``,
      `What should we prepare today?`,
      opts + extra,
      ``,
      `Reply 1, 2 or 3! — Sent via Sangini`,
    ].join("\n");
    openWhatsApp(msg);
    incrementUserAction();
    setOpenPanel(null);
    setPollSuggestion("");
    showToast(`WhatsApp poll opened for ${selectedRecipient}`);
  };

  const recipients = [
    `Family Group (${state.profile.familySize})`,
    ...state.familyMembers
      .filter((m) => m.relation !== "self")
      .slice(0, 3)
      .map((m) => m.name.split(" ")[0]),
  ];

  return (
    <div className="flex min-h-svh flex-col bg-background">
      {/* Contextual Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-primary px-3 py-2.5 text-on-primary shadow-sm">
        <div className="flex items-center gap-2.5">
          <Link
            href="/home"
            aria-label="Back to Home"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary-container text-white"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="font-heading text-lg leading-tight">Aaj Ki Rasoi</h1>
            <p className="text-[11px] text-on-primary-container">
              Family of {state.profile.familySize} • {foodType} • {state.profile.city}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Link
            href="/profile#meal-reminders"
            aria-label="Change reminder time"
            className="inline-flex h-9 items-center gap-1 rounded-full bg-primary-container px-2.5 text-[10px] font-semibold text-white"
          >
            <Bell className="h-3.5 w-3.5" />
            <span>Reminder</span>
          </Link>
          <button
            type="button"
            onClick={lockApp}
            aria-label="PIN privacy lock"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary-container text-white"
          >
            <Lock className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="sangini-page-enter flex flex-1 flex-col gap-3 px-3 pb-28 pt-3">
        <SectionGuidanceTip
          tipId="rasoi-intro-tip"
          section="rasoi"
          title="આજની રસોઈ સરળતાથી પ્લાન કરો"
          body="ઉપરથી વાનગી પસંદ કરીને 'પ્લાનમાં સેવ કરો' દબાવો અને સામગ્રી સીધી કરિયાણાની યાદીમાં ઉમેરો."
        />

        {/* 1. Live Date, Day, Hindu Tithi & Season Strip */}
        <section className="flex flex-col gap-2 rounded-2xl border border-outline-variant bg-saffron-soft p-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleShiftDay(-1)}
              className="min-h-[34px] rounded-full border border-outline-variant bg-white/90 px-2.5 text-[11px] font-semibold text-on-surface transition active:scale-95"
            >
              &lt; ગઈકાલે (Yesterday)
            </button>
            <button
              type="button"
              onClick={() => handleShiftDay(1)}
              className="min-h-[34px] rounded-full border border-outline-variant bg-white/90 px-2.5 text-[11px] font-semibold text-on-surface transition active:scale-95"
            >
              આવતીકાલે (Tomorrow) &gt;
            </button>
          </div>

          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 shrink-0 text-secondary" />
            <span className="text-sm font-semibold text-on-surface">
              {formattedDateLine}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] font-medium leading-snug text-secondary">
              {getTithiLine(dayOffset, dietaryMode)}
            </span>
            <span className="shrink-0 rounded-full bg-secondary px-2.5 py-0.5 text-[10px] font-semibold text-white">
              Tithi
            </span>
          </div>

          {/* Season tag */}
          <div className="flex items-center justify-between rounded-xl bg-white/75 px-2.5 py-1.5 text-[11px]">
            <span className="font-semibold text-primary">
              {season.emoji} {season.label}
            </span>
            <span className="text-[10px] text-on-surface-variant">7-Day Rotation</span>
          </div>

          {/* Day 1 – Day 7 Non-Repeating Cycle Pills */}
          <div className="flex gap-1.5 overflow-x-auto pt-0.5">
            {SEVEN_DAY_LABELS.map((label, idx) => {
              const active = dayOffset === idx;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => handleSelectDayIndex(idx)}
                  className={`min-h-[30px] shrink-0 rounded-full px-3 text-[11px] font-semibold transition ${
                    active
                      ? "bg-primary text-white shadow-sm"
                      : "border border-outline-variant bg-white text-on-surface"
                  }`}
                >
                  {idx === 0 ? "Today" : label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {cookedTodayNames.length > 0 ? (
              <span className="inline-flex items-center rounded-full bg-mint-soft px-2.5 py-1 text-[10px] font-semibold text-primary">
                Cooked Today: {cookedTodayNames[0]}
              </span>
            ) : (
              <span className="text-[10px] text-on-surface-variant">
                Not logged today yet
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                postMealCheckInTest(activeMealTime);
                router.push("/chat");
              }}
              className="shrink-0 rounded-full border border-secondary/40 bg-saffron-soft px-2.5 py-1 text-[10px] font-semibold text-secondary"
            >
              Test +30 Min Meal Check-In
            </button>
          </div>
        </section>

        {/* Strict Food-Type Filter (Veg / Jain / Swaminarayan / Non-Veg) */}
        <section className="flex items-center gap-1.5 overflow-x-auto">
          {FOOD_TYPES.map((ft) => {
            const active = foodType === ft;
            return (
              <button
                key={ft}
                type="button"
                onClick={() => handleFoodTypeChange(ft)}
                className={`min-h-[36px] shrink-0 rounded-full border px-3.5 text-xs font-semibold transition active:scale-95 ${
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-outline-variant bg-surface-container-lowest text-on-surface"
                }`}
              >
                {ft}
              </button>
            );
          })}
        </section>

        {/* 2. 6 Vertical 2-Column Meal-Time Tabs */}
        <section aria-label="Meal time categories">
          <div className="grid grid-cols-2 gap-1.5" role="tablist">
            {MEAL_TIME_TABS.map((tab) => {
              const active = activeMealTime === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleMealTab(tab.key)}
                  className={`min-h-[44px] rounded-full px-2.5 py-1.5 text-center text-[11px] font-semibold leading-tight transition active:scale-95 ${
                    active
                      ? "bg-primary text-on-primary shadow-sm"
                      : "border border-secondary/20 bg-saffron-soft text-on-surface"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Today's Picks Card + Fasting/Regular Toggle + Meal-Type Specific Menu */}
        <section className="flex flex-col gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest p-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                <UtensilsCrossed className="h-4 w-4 text-primary" />
                Today&apos;s Picks
              </h2>
              <p className="text-[10px] text-on-surface-variant">
                {activeTabMeta?.formatHint} • Strictly {foodType}
              </p>
            </div>
            {activeMealTime === "lunch" && (
              <div
                className="inline-flex items-center rounded-full border border-outline-variant bg-surface-container p-0.5"
                role="group"
                aria-label="Menu dietary mode"
              >
                <button
                  type="button"
                  aria-pressed={dietaryMode === "fasting"}
                  onClick={() => {
                    setDietaryMode("fasting");
                    setSelectedDishIdx(0);
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    dietaryMode === "fasting"
                      ? "bg-primary text-white"
                      : "text-on-surface-variant"
                  }`}
                >
                  Fasting
                </button>
                <button
                  type="button"
                  aria-pressed={dietaryMode === "regular"}
                  onClick={() => {
                    setDietaryMode("regular");
                    setSelectedDishIdx(0);
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    dietaryMode === "regular"
                      ? "bg-primary text-white"
                      : "text-on-surface-variant"
                  }`}
                >
                  Regular
                </button>
              </div>
            )}
          </div>

          {/* 3 Dual-Line Selectable Dish Cards */}
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
            {picks.map((pick, idx) => {
              const active = idx === selectedDishIdx;
              const line1 = pick.items[0]?.name || pick.shortName;
              const line2 = pick.items[1]?.name || (isSingleBowl ? "Single Bowl" : "");
              return (
                <button
                  key={pick.id}
                  type="button"
                  onClick={() => {
                    setSelectedDishIdx(idx);
                    incrementUserAction();
                  }}
                  className={`flex flex-col items-center gap-1 rounded-xl p-1.5 text-center transition active:scale-95 ${
                    active
                      ? "border-2 border-primary bg-mint-soft"
                      : "border border-outline-variant bg-surface-container-low"
                  }`}
                >
                  <img
                    src={pick.image}
                    alt={line1}
                    className="h-14 w-full rounded-lg object-cover"
                  />
                  <span className="w-full break-words text-[11px] font-semibold leading-tight text-on-surface">
                    {line1}
                  </span>
                  <span className="w-full break-words text-[10px] leading-tight text-on-surface-variant">
                    {line2}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 4. Strict Meal-Type Menu Card (NO Thali for Breakfast/Snacks/Dessert) */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-outline-variant bg-surface-container-low p-3">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold leading-snug text-on-surface">
                {isThaliSlot ? "Complete Thali: " : ""}
                {selectedDish.name}
              </h3>
              <span className="shrink-0 text-[11px] text-on-surface-variant tabular-nums">
                {selectedDish.meta}
              </span>
            </div>

            <div
              className={`grid gap-1.5 ${
                isSingleBowl ? "grid-cols-1" : "grid-cols-2"
              }`}
            >
              {selectedDish.items.map((item, idx) => (
                <div
                  key={`${item.role}-${idx}`}
                  className="flex items-start justify-between gap-1 rounded-lg border border-outline-variant bg-white px-2.5 py-2"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] font-medium leading-tight text-on-surface-variant">
                      {item.role}
                    </span>
                    <span className="block break-words text-[12px] font-semibold leading-tight text-on-surface">
                      {item.name}
                    </span>
                  </div>
                  {item.youtubeQuery && (
                    <a
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                        item.youtubeQuery
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Watch ${item.name} recipe on YouTube`}
                      className="shrink-0 text-error transition active:scale-90"
                    >
                      <Youtube className="h-4 w-4" />
                    </a>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-outline-variant/60 pt-2 text-xs">
              <span className="text-on-surface-variant">
                Home:{" "}
                <strong className="font-mono text-sm font-semibold text-success tabular-nums">
                  ₹{selectedDish.homeCost}
                </strong>
              </span>
              <span className="text-on-surface-variant">
                Order est:{" "}
                <strong className="font-mono text-sm font-semibold text-on-surface tabular-nums">
                  ₹{selectedDish.orderCost}
                </strong>
              </span>
            </div>
          </div>

          {/* Primary Plan + Recipe + Grocery Actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleTogglePlanDish}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition active:scale-95 ${
                isSelectedPlanned
                  ? "border border-primary bg-mint-soft text-primary"
                  : "bg-primary text-white"
              }`}
            >
              <Check className="h-4 w-4" />
              <span>{isSelectedPlanned ? "પ્લાનમાં સેવ છે" : "પ્લાનમાં સેવ કરો"}</span>
            </button>
            <button
              type="button"
              onClick={handleAddRecipeIngredients}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-outline-variant bg-saffron-soft px-3 text-xs font-semibold text-secondary transition active:scale-95"
            >
              <ShoppingBasket className="h-4 w-4" />
              <span>+ કરિયાણામાં ઉમેરો</span>
            </button>
          </div>

          <a
            href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
              `${selectedDish.name} ${foodType} recipe`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-primary/25 bg-mint-soft/70 px-4 text-xs font-semibold text-primary transition active:scale-95"
          >
            <BookOpen className="h-4 w-4" />
            <span>Cooking Recipe for {selectedDish.name}</span>
          </a>

          {/* Secondary Actions: Family Poll & Order Online */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setOpenPanel(openPanel === "poll" ? null : "poll")}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-outline-variant bg-saffron-soft px-3 text-xs font-semibold text-secondary transition active:scale-95"
            >
              <BarChart2 className="h-4 w-4" />
              Family Poll
            </button>
            <button
              type="button"
              onClick={() => setOpenPanel(openPanel === "order" ? null : "order")}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-outline-variant bg-surface-container px-3 text-xs font-semibold text-primary transition active:scale-95"
            >
              <ShoppingBag className="h-4 w-4" />
              Order Online
            </button>
          </div>

          {/* Panel: Family Poll */}
          {openPanel === "poll" && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-medium text-on-surface-variant">
                Send poll to family member or group:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {recipients.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSelectedRecipient(r)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                      selectedRecipient === r
                        ? "bg-primary text-white"
                        : "bg-surface-container text-on-surface"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <div className="rounded-xl border border-outline-variant bg-chat-bg p-2.5 text-xs">
                <p className="mb-1 font-semibold text-primary">
                  Poll: &ldquo;What should we prepare today?&rdquo;
                </p>
                <ul className="space-y-0.5 text-on-surface">
                  {picks.map((p, i) => (
                    <li key={p.id}>
                      {i + 1}. {p.name}
                    </li>
                  ))}
                  <li className="font-medium text-secondary">+ Suggest something new</li>
                </ul>
                <input
                  id="rasoi-poll-suggestion"
                  name="rasoi-poll-suggestion"
                  type="text"
                  value={pollSuggestion}
                  onChange={(e) => setPollSuggestion(e.target.value)}
                  placeholder="Or type a new dish suggestion..."
                  className="mt-2 w-full rounded-lg border border-outline-variant bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                />
              </div>
              <button
                type="button"
                onClick={handleSendPoll}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-full bg-voice-mic text-xs font-semibold text-on-surface shadow-sm"
              >
                <Send className="h-4 w-4" />
                Send Poll on WhatsApp
              </button>
            </div>
          )}

          {/* Panel: Order Online */}
          {openPanel === "order" && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-outline-variant bg-surface-container-low p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-on-surface">
                  Order: {selectedDish.name}
                </span>
                <span className="font-mono text-xs font-bold text-primary tabular-nums">
                  ₹{selectedDish.orderCost}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`https://blinkit.com/s/?q=${encodeURIComponent(
                    selectedDish.ingredients.split(",")[0] || selectedDish.shortName
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-white"
                >
                  Order Ingredients
                </a>
                <a
                  href={`https://www.zomato.com/search?q=${encodeURIComponent(
                    selectedDish.shortName
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-outline-variant bg-saffron-soft text-[11px] font-semibold text-secondary"
                >
                  Order Ready Meal
                </a>
              </div>
            </div>
          )}

          {/* Show More Accordion (Ingredients & Nutrition) */}
          <div className="border-t border-outline-variant/60 pt-2">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="inline-flex min-h-[36px] w-full items-center justify-center gap-1 rounded-full bg-surface-container text-xs font-semibold text-primary transition hover:bg-mint-soft"
            >
              <span>{showMore ? "Show Less" : "Show More"}</span>
              {showMore ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
            {showMore && (
              <div className="mt-2 space-y-1 rounded-xl border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
                <p className="font-semibold text-on-surface">Ingredients &amp; Prep Notes</p>
                <p>{selectedDish.ingredients}</p>
                <p className="pt-1 font-medium text-primary">{selectedDish.nutrition}</p>
              </div>
            )}
          </div>
        </section>

        {/* Collapsible Grocery List (કરિયાણાની યાદી) */}
        <section
          id="grocery-list"
          className="overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-sm"
        >
          <button
            type="button"
            onClick={() => setGroceryOpen((v) => !v)}
            className="flex min-h-[52px] w-full items-center justify-between gap-2 px-4 py-3 text-left"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-on-surface">
              <ShoppingBasket className="h-4 w-4 text-primary" />
              કરિયાણાની યાદી (Grocery List)
              {groceryItems.filter((i) => !i.purchased).length > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-white">
                  {groceryItems.filter((i) => !i.purchased).length}
                </span>
              )}
            </span>
            {groceryOpen ? (
              <ChevronUp className="h-4 w-4 text-on-surface-variant" />
            ) : (
              <ChevronDown className="h-4 w-4 text-on-surface-variant" />
            )}
          </button>

          {groceryOpen && (
            <div className="space-y-3 border-t border-outline-variant/60 p-3.5">
              <form onSubmit={handleAddManualGrocery} className="flex gap-1.5">
                <input
                  id="grocery-item-name"
                  name="grocery-item-name"
                  type="text"
                  value={newGroceryName}
                  onChange={(e) => setNewGroceryName(e.target.value)}
                  placeholder="વસ્તુનું નામ લખો..."
                  className="min-h-[40px] flex-1 rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
                />
                <input
                  id="grocery-item-qty"
                  name="grocery-item-qty"
                  type="text"
                  value={newGroceryQty}
                  onChange={(e) => setNewGroceryQty(e.target.value)}
                  placeholder="Qty"
                  className="min-h-[40px] w-16 rounded-xl border border-outline-variant bg-white px-2 text-center text-xs outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  aria-label="Add grocery item"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </form>

              {groceryItems.length === 0 ? (
                <p className="py-2 text-center text-xs text-on-surface-variant">
                  હજુ કોઈ વસ્તુ ઉમેરી નથી. ઉપરની વાનગીમાંથી &ldquo;+ કરિયાણામાં ઉમેરો&rdquo; દબાવો.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {groceryItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-2 rounded-xl border border-outline-variant/60 bg-background px-2.5 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleGroceryPurchased(item.id)}
                        aria-label={`Mark ${item.name} purchased`}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                          item.purchased
                            ? "border-primary bg-primary text-white"
                            : "border-outline-variant bg-white"
                        }`}
                      >
                        {item.purchased && <Check className="h-3.5 w-3.5" />}
                      </button>
                      <span
                        className={`min-w-0 flex-1 truncate text-xs font-medium ${
                          item.purchased
                            ? "text-on-surface-variant line-through"
                            : "text-on-surface"
                        }`}
                      >
                        {item.name}
                      </span>
                      <input
                        type="text"
                        aria-label={`${item.name} quantity`}
                        value={item.quantity}
                        onChange={(e) => handleEditGroceryQty(item.id, e.target.value)}
                        className="h-7 w-14 rounded-lg border border-outline-variant bg-white px-1.5 text-center text-[11px] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveGrocery(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-error"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {groceryItems.some((i) => i.purchased) && (
                <button
                  type="button"
                  onClick={() => {
                    const remaining = groceryItems.filter((i) => !i.purchased);
                    setGroceryItems(remaining);
                    saveGroceryList(storageContext, remaining);
                  }}
                  className="min-h-[36px] w-full rounded-xl bg-surface-container text-xs font-semibold text-on-surface-variant"
                >
                  ખરીદેલી વસ્તુઓ હટાવો
                </button>
              )}
            </div>
          )}
        </section>

        {toast && (
          <div className="rounded-full bg-primary px-4 py-2 text-center text-xs font-semibold text-white shadow-sm">
            {toast}
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
