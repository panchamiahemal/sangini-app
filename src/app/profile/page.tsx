"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Globe,
  Heart,
  HeartHandshake,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  UserCheck,
  Users,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { LANGUAGE_OPTIONS } from "@/lib/seed";
import {
  getAvailableVoicesForLang,
  getDefaultRateForLang,
  speakText,
} from "@/lib/speech";
import { LANG_PACKS } from "@/lib/i18n";
import { LanguagePickerSheet } from "@/components/LanguagePickerSheet";
import { BottomNav } from "@/components/BottomNav";
import { FeedbackFab } from "@/components/FeedbackFab";
import { InstallAppHelper } from "@/components/InstallAppHelper";
import {
  clearVipStatus,
  isVipUnlimited,
  resetRealScanLimit,
  setVipStatus,
} from "@/lib/organizerLimit";
import type { DietaryPref, FamilyRelation, MealSlotKey } from "@/types/sangini";

export default function ProfilePage() {
  const router = useRouter();
  const {
    state,
    updateProfile,
    updateMealReminder,
    postMealReminderCard,
    toggleWellnessMode,
    updateWellnessCycle,
    addFamilyMember,
    deleteFamilyMember,
    resetDemoData,
    lockApp,
  } = useSangini();
  const [langOpen, setLangOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState(state.profile.pinCode);
  const [toast, setToast] = useState<string | null>(null);
  const [showAddMember, setShowAddMember] = useState(false);
  const [famName, setFamName] = useState("");
  const [famRel, setFamRel] = useState<FamilyRelation>("child");
  const [famBirth, setFamBirth] = useState("");
  const [famFav, setFamFav] = useState("");
  const [famDislike, setFamDislike] = useState("");
  const [famSweet, setFamSweet] = useState("");
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [vipPasscode, setVipPasscode] = useState("");
  const [vipActive, setVipActive] = useState(false);
  const [vipBusy, setVipBusy] = useState(false);

  useEffect(() => {
    setVipActive(isVipUnlimited());
  }, []);

  const handleActivateVip = async () => {
    const trimmed = vipPasscode.trim();
    if (!trimmed) {
      setToast("Enter Founder VIP Passcode first.");
      setTimeout(() => setToast(null), 2500);
      return;
    }
    setVipBusy(true);
    try {
      const res = await fetch("/api/vip/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: trimmed }),
      });
      if (!res.ok) {
        setToast("Invalid passcode. Please try again.");
        setTimeout(() => setToast(null), 2800);
        return;
      }
      setVipStatus(trimmed);
      setVipActive(true);
      setVipPasscode("");
      setToast("VIP Unlimited Scans Active on this device.");
      setTimeout(() => setToast(null), 3000);
    } catch {
      setToast("Could not verify passcode right now.");
      setTimeout(() => setToast(null), 2800);
    } finally {
      setVipBusy(false);
    }
  };

  const handleClearVip = () => {
    clearVipStatus();
    setVipActive(false);
    setToast("VIP mode removed on this device.");
    setTimeout(() => setToast(null), 2500);
  };

  const activeRate =
    state.profile.voiceRate ?? getDefaultRateForLang(state.profile.language);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      setVoices(getAvailableVoicesForLang(state.profile.language));
    };
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
    };
  }, [state.profile.language]);

  const handleTestVoice = () => {
    const sample = LANG_PACKS[state.profile.language]?.greeting(
      state.profile.name.split(" ")[0] || "Meera"
    ) || "નમસ્તે! હું સંગીની છું";
    speakText(sample, state.profile.language, {
      rate: activeRate,
      voiceName: state.profile.preferredVoiceName,
    });
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!famName.trim()) return;
    addFamilyMember({
      name: famName.trim(),
      relation: famRel,
      birthDate: famBirth || undefined,
      favoriteDishes: famFav.trim() || "Home Thali",
      dislikedVeggies: famDislike.trim() || "None",
      favoriteSweet: famSweet.trim() || undefined,
    });
    setFamName("");
    setFamBirth("");
    setFamFav("");
    setFamDislike("");
    setFamSweet("");
    setShowAddMember(false);
    setToast("Added to Family Taste Vault!");
    setTimeout(() => setToast(null), 2500);
  };

  const wellnessOn = state.profile.wellnessMode;

  const handleWellnessToggle = () => {
    const next = !wellnessOn;
    const awarded = toggleWellnessMode(next);
    if (awarded) {
      setToast("Rest Mode ON • +20 Rest Coins awarded! Smart Rasoi updated.");
    } else if (next) {
      setToast("Period & Energy Mode ON • Smart Rasoi now shows 15-min comfort meals.");
    } else {
      setToast("Switched Smart Rasoi back to regular meal ideas.");
    }
    setTimeout(() => setToast(null), 3200);
  };

  const currentLang =
    LANGUAGE_OPTIONS.find((l) => l.code === state.profile.language)?.native || "ગુજરાતી";

  const handleTogglePin = () => {
    const next = !state.profile.pinEnabled;
    updateProfile({ pinEnabled: next });
    setToast(next ? `4-digit PIN lock enabled (PIN: ${state.profile.pinCode}).` : "PIN lock turned off.");
    setTimeout(() => setToast(null), 2800);
  };

  const handleSavePin = () => {
    if (!/^\d{4}$/.test(pinDraft)) {
      setToast("Please enter exactly 4 digits.");
      setTimeout(() => setToast(null), 2500);
      return;
    }
    updateProfile({ pinCode: pinDraft, pinEnabled: true });
    setToast("PIN updated and enabled!");
    setTimeout(() => setToast(null), 2500);
  };

  const handleReset = () => {
    if (window.confirm("Reset all demo data back to fresh Jetpur sample household data?")) {
      resetDemoData();
      router.push("/");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-20 flex items-center gap-2.5 bg-primary px-4 py-3 text-on-primary shadow-md">
        <Link
          href="/chat"
          aria-label="Back to Chat"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-container"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-heading text-lg leading-tight">Profile &amp; Settings</h1>
          <p className="text-[11px] text-on-primary-container">Privacy, Language &amp; Demo Controls</p>
        </div>
      </header>

      <main className="flex-1 space-y-4 p-4 pb-28">
        {toast && (
          <div className="rounded-xl bg-primary px-3.5 py-2.5 text-center text-xs font-semibold text-white shadow-md">
            {toast}
          </div>
        )}

        {/* User Card */}
        <section className="flex items-center gap-3 rounded-2xl bg-surface-container-lowest p-4 shadow-card">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-2xl text-white">
            🪷
          </div>
          <div>
            <h2 className="font-heading text-xl text-on-surface">{state.profile.name}</h2>
            <p className="text-xs text-on-surface-variant">
              {state.profile.city} • Family of {state.profile.familySize}
            </p>
          </div>
        </section>

        {/* Language & Tone */}
        <section className="space-y-3 rounded-2xl bg-surface-container-lowest p-4 shadow-card">
          <h3 className="text-sm font-semibold text-on-surface">Language &amp; Tone</h3>
          <button
            type="button"
            onClick={() => setLangOpen(true)}
            className="touch-target flex w-full items-center justify-between rounded-xl border border-outline-variant px-3.5 text-sm"
          >
            <span className="flex items-center gap-2 font-medium text-on-surface">
              <Globe className="h-4 w-4 text-primary" />
              App &amp; Voice Language
            </span>
            <span className="font-semibold text-primary">{currentLang}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updateProfile({ tone: "saheli" })}
              className={`touch-target flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
                state.profile.tone === "saheli"
                  ? "border-secondary bg-saffron-soft text-secondary"
                  : "border-outline-variant text-on-surface"
              }`}
            >
              <HeartHandshake className="h-4 w-4" />
              Saheli / Friend
            </button>
            <button
              type="button"
              onClick={() => updateProfile({ tone: "didi" })}
              className={`touch-target flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
                state.profile.tone === "didi"
                  ? "border-primary bg-mint-soft text-primary"
                  : "border-outline-variant text-on-surface"
              }`}
            >
              <UserCheck className="h-4 w-4" />
              Didi / Ma&apos;am
            </button>
          </div>

          <div className="border-t border-outline-variant/60 pt-2.5">
            <p className="mb-2 text-xs font-semibold text-on-surface">
              Family Food Preference (Strictly filters 7-day Rasoi)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(["Veg", "Jain", "Swaminarayan", "Non-Veg"] as DietaryPref[]).map((opt) => {
                const active = state.profile.dietary.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      updateProfile({ dietary: [opt] });
                      setToast(`Food preference set to ${opt}`);
                      setTimeout(() => setToast(null), 2200);
                    }}
                    className={`min-h-[40px] rounded-xl border text-xs font-semibold transition ${
                      active
                        ? "border-primary bg-mint-soft text-primary"
                        : "border-outline-variant bg-white text-on-surface"
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Voice & Audio Settings */}
        <section className="space-y-3 rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4 w-4 text-primary" />
              <div>
                <h3 className="text-sm font-semibold text-on-surface">
                  Voice &amp; Audio Settings
                </h3>
                <p className="text-[11px] text-on-surface-variant">
                  100% free browser voice • Indian female preferred
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleTestVoice}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full bg-voice-mic px-3 text-[11px] font-semibold text-on-surface shadow-sm transition active:scale-95"
            >
              🔊 Test Voice
            </button>
          </div>

          {/* Voice Picker */}
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-on-surface-variant">
              Voice for {currentLang}
            </span>
            <select
              value={state.profile.preferredVoiceName || ""}
              onChange={(e) =>
                updateProfile({ preferredVoiceName: e.target.value || undefined })
              }
              className="touch-target w-full rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
            >
              <option value="">Auto-Select Best Indian Female Voice</option>
              {voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </label>

          {/* 3-Button Speed Selector */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-on-surface-variant">Speaking Speed</span>
              <span className="font-mono font-bold text-primary tabular-nums">
                {activeRate.toFixed(2)}x
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: "Slow (0.85x)", val: 0.85 },
                { label: "Normal (1.1x)", val: 1.1 },
                { label: "Fast (1.25x)", val: 1.25 },
              ].map((sp) => {
                const active = Math.abs(activeRate - sp.val) < 0.04;
                return (
                  <button
                    key={sp.label}
                    type="button"
                    onClick={() => updateProfile({ voiceRate: sp.val })}
                    className={`min-h-[38px] rounded-xl border text-[11px] font-semibold transition active:scale-95 ${
                      active
                        ? "border-primary bg-primary text-white"
                        : "border-outline-variant bg-surface-container-low text-on-surface"
                    }`}
                  >
                    {sp.label}
                  </button>
                );
              })}
            </div>
            <input
              type="range"
              min={0.75}
              max={1.4}
              step={0.05}
              value={activeRate}
              onChange={(e) => updateProfile({ voiceRate: Number(e.target.value) })}
              className="w-full accent-primary"
            />
          </div>
        </section>

        {/* Custom Meal Reminder Timings (રસોઈ રિમાઇન્ડર સમય) */}
        <section
          id="meal-reminders"
          className="space-y-3 rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm"
        >
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <div>
              <h3 className="text-sm font-semibold text-on-surface">
                Meal Reminder Timings (રસોઈ રિમાઇન્ડર સમય)
              </h3>
              <p className="text-[11px] text-on-surface-variant">
                Set custom times to receive interactive meal cards in Chat
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {(
              [
                { key: "breakfast", label: "Morning Breakfast (સવારનો નાસ્તો)" },
                { key: "tiffin", label: "School / Office Tiffin (ટિફિન બોક્સ)" },
                { key: "lunch", label: "Lunch Thali (બપોરની થાળી)" },
                { key: "snacks", label: "Afternoon Chai-Snacks (સાંજની ચા-નાસ્તો)" },
                { key: "dinner", label: "Dinner (રાતનું ભોજન)" },
                { key: "dessert", label: "After-Dinner Dessert (મીઠું મોઢું)" },
              ] as { key: MealSlotKey; label: string }[]
            ).map((slot) => {
              const cfg = state.mealReminders[slot.key];
              const [hh] = (cfg?.time || "08:00").split(":").map(Number);
              const isNightBefore =
                (slot.key === "breakfast" || slot.key === "tiffin") &&
                hh >= 18 &&
                hh <= 23;
              return (
                <div
                  key={slot.key}
                  className="space-y-2 rounded-xl border border-outline-variant/60 bg-background p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-on-surface">
                      {slot.label}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={cfg.enabled}
                      onClick={() =>
                        updateMealReminder(slot.key, { enabled: !cfg.enabled })
                      }
                      className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                        cfg.enabled ? "bg-primary" : "bg-outline-variant"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${
                          cfg.enabled ? "left-5" : "left-0.5"
                        }`}
                      />
                    </button>
                  </div>

                  {isNightBefore && (
                    <p className="rounded-lg bg-saffron-soft px-2 py-1 text-[10px] font-semibold text-secondary">
                      For Tomorrow Morning / આવતીકાલ સવાર માટે
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={cfg.time}
                      onChange={(e) =>
                        updateMealReminder(slot.key, { time: e.target.value })
                      }
                      className="min-h-[38px] flex-1 rounded-xl border border-outline-variant bg-white px-3 font-mono text-xs outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        postMealReminderCard(slot.key);
                        setToast(`Posted ${slot.label} card into Chat`);
                        router.push("/chat");
                      }}
                      className="min-h-[38px] shrink-0 rounded-full bg-mint-soft px-3 text-[11px] font-semibold text-primary transition active:scale-95"
                    >
                      Test Now (અત્યારે જ ચકાસો)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Discreet Period & Energy Mode (moved from Smart Rasoi for privacy) */}
        <section
          className={`space-y-2.5 rounded-2xl border p-4 shadow-card transition ${
            wellnessOn
              ? "border-secondary/40 bg-saffron-soft"
              : "border-outline-variant/60 bg-surface-container-lowest"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  wellnessOn ? "bg-secondary text-white" : "bg-saffron-soft text-secondary"
                }`}
              >
                <Heart className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-on-surface">
                  Period &amp; Energy Mode
                </h3>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Switch Smart Rasoi to 15-min comfort meals &amp; earn{" "}
                  <span className="font-semibold text-secondary">+20 Rest Coins</span>.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={wellnessOn}
              onClick={handleWellnessToggle}
              className={`relative h-8 w-14 shrink-0 rounded-full transition ${
                wellnessOn ? "bg-secondary" : "bg-outline-variant"
              }`}
            >
              <span
                className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${
                  wellnessOn ? "left-7" : "left-1"
                }`}
              />
            </button>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-white/80 px-3 py-2 text-[11px] text-on-surface-variant">
            <Lock className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span>
              <strong>Shared-phone privacy:</strong> Lock-screen alerts always read{" "}
              <em>&ldquo;Sangini has a quick wellness tip&rdquo;</em>.
            </span>
          </div>

          {wellnessOn && (
            <div className="grid grid-cols-3 gap-2 border-t border-secondary/20 pt-2.5">
              <label className="col-span-3 flex flex-col gap-1">
                <span className="text-[11px] font-medium text-on-surface-variant">
                  Last Period Start Date
                </span>
                <input
                  type="date"
                  value={state.wellnessCycle.lastPeriodStart}
                  onChange={(e) =>
                    updateWellnessCycle({ lastPeriodStart: e.target.value })
                  }
                  className="min-h-[40px] rounded-xl border border-secondary/30 bg-white px-3 text-xs outline-none focus:border-secondary"
                />
              </label>
              <label className="col-span-1 flex flex-col gap-1">
                <span className="text-[11px] font-medium text-on-surface-variant">
                  Cycle Days
                </span>
                <input
                  type="number"
                  min={20}
                  max={45}
                  value={state.wellnessCycle.avgCycleLength}
                  onChange={(e) =>
                    updateWellnessCycle({
                      avgCycleLength: Number(e.target.value) || 28,
                    })
                  }
                  className="min-h-[40px] rounded-xl border border-secondary/30 bg-white px-2.5 font-mono text-xs outline-none focus:border-secondary"
                />
              </label>
              <label className="col-span-2 flex flex-col gap-1">
                <span className="text-[11px] font-medium text-on-surface-variant">
                  Period Duration (days)
                </span>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={state.wellnessCycle.avgPeriodDays}
                  onChange={(e) =>
                    updateWellnessCycle({
                      avgPeriodDays: Number(e.target.value) || 5,
                    })
                  }
                  className="min-h-[40px] rounded-xl border border-secondary/30 bg-white px-2.5 font-mono text-xs outline-none focus:border-secondary"
                />
              </label>
            </div>
          )}
        </section>

        {/* Family Preference & Taste Vault (PRD table: family_members) */}
        <section className="space-y-3 rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <div>
                <h3 className="text-sm font-semibold text-on-surface">
                  Family Taste Vault
                </h3>
                <p className="text-[11px] text-on-surface-variant">
                  Birthdays, favorites &amp; dislikes (No caste asked)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAddMember((v) => !v)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-mint-soft px-3 text-[11px] font-semibold text-primary"
            >
              {showAddMember ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {showAddMember ? "Close" : "Add"}
            </button>
          </div>

          {showAddMember && (
            <form
              onSubmit={handleAddMember}
              className="space-y-2 rounded-xl border border-primary/20 bg-background p-3"
            >
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Member name"
                  value={famName}
                  onChange={(e) => setFamName(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
                />
                <select
                  value={famRel}
                  onChange={(e) => setFamRel(e.target.value as FamilyRelation)}
                  className="min-h-[40px] rounded-lg border border-outline-variant bg-white px-2 text-xs outline-none focus:border-primary"
                >
                  <option value="self">Self</option>
                  <option value="spouse">Spouse</option>
                  <option value="child">Child</option>
                  <option value="elder">Elder</option>
                </select>
              </div>
              <input
                type="date"
                value={famBirth}
                onChange={(e) => setFamBirth(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
              />
              <input
                type="text"
                placeholder="Favorite dishes (e.g., Pav Bhaji)"
                value={famFav}
                onChange={(e) => setFamFav(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Disliked veggie"
                  value={famDislike}
                  onChange={(e) => setFamDislike(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
                />
                <input
                  type="text"
                  placeholder="Favorite sweet"
                  value={famSweet}
                  onChange={(e) => setFamSweet(e.target.value)}
                  className="min-h-[40px] rounded-lg border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
                />
              </div>
              <button
                type="submit"
                className="min-h-[40px] w-full rounded-full bg-primary text-xs font-semibold text-white"
              >
                Save Family Member
              </button>
            </form>
          )}

          <div className="space-y-2">
            {state.familyMembers.map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between gap-2 rounded-xl bg-surface-container-low p-3"
              >
                <div className="min-w-0 space-y-0.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-on-surface">{m.name}</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium capitalize text-primary">
                      {m.relation}
                    </span>
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    Loves: <strong className="text-on-surface">{m.favoriteDishes}</strong>
                    {m.favoriteSweet ? ` • ${m.favoriteSweet}` : ""}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    Avoids: <span className="text-error">{m.dislikedVeggies}</span>
                    {m.birthDate ? ` • 🎂 ${m.birthDate}` : ""}
                  </p>
                </div>
                {m.relation !== "self" && (
                  <button
                    type="button"
                    onClick={() => deleteFamilyMember(m.id)}
                    aria-label={`Remove ${m.name}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-error-container hover:text-error"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Shared-Phone 4-Digit PIN Lock */}
        <section className="space-y-3 rounded-2xl bg-surface-container-lowest p-4 shadow-card">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-primary" />
              <div>
                <h3 className="text-sm font-semibold text-on-surface">4-Digit PIN Lock</h3>
                <p className="text-[11px] text-on-surface-variant">For shared family phones</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.profile.pinEnabled}
              onClick={handleTogglePin}
              className={`relative h-8 w-14 rounded-full transition ${
                state.profile.pinEnabled ? "bg-primary" : "bg-outline-variant"
              }`}
            >
              <span
                className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${
                  state.profile.pinEnabled ? "left-7" : "left-1"
                }`}
              />
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={pinDraft}
              onChange={(e) => setPinDraft(e.target.value.replace(/[^\d]/g, ""))}
              placeholder="1234"
              className="touch-target flex-1 rounded-xl border border-outline-variant px-3.5 font-mono text-sm tracking-widest outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={handleSavePin}
              className="touch-target rounded-xl bg-primary px-4 text-xs font-semibold text-white"
            >
              Save PIN
            </button>
          </div>

          {state.profile.pinEnabled && (
            <button
              type="button"
              onClick={lockApp}
              className="touch-target w-full rounded-xl bg-mint-soft text-xs font-semibold text-primary"
            >
              Lock Screen Now
            </button>
          )}
        </section>

        {/* Quick Links & Reset */}
        <section className="space-y-2.5">
          <InstallAppHelper language={state.profile.language} />

          <Link
            href="/guide"
            className="touch-target flex w-full items-center justify-between rounded-2xl bg-mint-soft px-4 text-sm font-semibold text-primary shadow-card"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" />
              How to Use Sangini (Guide)
            </span>
            <span>→</span>
          </Link>

          <FeedbackFab />

          <Link
            href="/organizer"
            className="touch-target flex w-full items-center justify-between rounded-2xl bg-saffron-soft px-4 text-sm font-semibold text-secondary shadow-card"
          >
            <span className="flex items-center gap-2">
              <Wand2 className="h-4 w-4" />
              Open AI Room Organizer
            </span>
            <span>→</span>
          </Link>

          {/* Tester & Founder Tools */}
          <div className="space-y-2.5 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-4 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                Tester &amp; Founder Tools
              </h3>
              {vipActive && (
                <span className="rounded-full bg-primary px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  VIP Unlimited Scans Active
                </span>
              )}
            </div>

            {!vipActive ? (
              <div className="flex gap-2">
                <input
                  type="password"
                  value={vipPasscode}
                  onChange={(e) => setVipPasscode(e.target.value)}
                  placeholder="Founder VIP Passcode"
                  className="touch-target flex-1 rounded-xl border border-outline-variant px-3 text-xs outline-none focus:border-primary"
                />
                <button
                  type="button"
                  disabled={vipBusy}
                  onClick={handleActivateVip}
                  className="touch-target shrink-0 rounded-xl bg-primary px-3.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {vipBusy ? "Checking..." : "Unlock VIP"}
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-mint-soft px-3 py-2 text-xs text-primary">
                <span className="font-medium">
                  Unlimited AI Organizer scans enabled on this device.
                </span>
                <button
                  type="button"
                  onClick={handleClearVip}
                  className="shrink-0 font-semibold underline"
                >
                  Remove
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                resetRealScanLimit();
                setToast("Daily AI Organizer limit reset (2 of 2 scans ready).");
                setTimeout(() => setToast(null), 2800);
              }}
              className="touch-target flex w-full items-center justify-center gap-2 rounded-xl border border-primary/30 bg-mint-soft/70 px-4 text-xs font-semibold text-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Daily Limit (Tester Mode)
            </button>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="touch-target flex w-full items-center justify-center gap-2 rounded-2xl border border-error/30 bg-error-container/40 px-4 text-sm font-semibold text-error"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Demo Data
          </button>
        </section>
      </main>

      <LanguagePickerSheet
        open={langOpen}
        selected={state.profile.language}
        onSelect={(code) => updateProfile({ language: code })}
        onClose={() => setLangOpen(false)}
      />

      <BottomNav />
    </div>
  );
}
