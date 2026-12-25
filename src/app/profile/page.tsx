"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  BookOpen,
  ChevronDown,
  Coins,
  Globe,
  Heart,
  HeartHandshake,
  Lock,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { LANGUAGE_OPTIONS } from "@/lib/seed";
import { STITCH_MEDIA } from "@/lib/media";
import {
  getAvailableVoicesForLang,
  getDefaultRateForLang,
  speakText,
} from "@/lib/speech";
import { LANG_PACKS } from "@/lib/i18n";
import { formatRelationLabel } from "@/lib/memoryProfiler";
import { LanguagePickerSheet } from "@/components/LanguagePickerSheet";
import { BottomNav } from "@/components/BottomNav";
import { SectionGuidanceTip } from "@/components/guidance/SectionGuidanceTip";
import { FeedbackFab } from "@/components/FeedbackFab";
import { InstallAppHelper } from "@/components/InstallAppHelper";
import { AccountBackupCard } from "@/components/profile/AccountBackupCard";
import {
  clearServerVipSession,
  fetchVipStatus,
  resetRealScanLimit,
} from "@/lib/organizerLimit";
import type {
  DietaryPref,
  FamilyGender,
  FamilyMember,
  FamilyRelation,
  MealSlotKey,
} from "@/types/sangini";

type AccordionKey =
  | "family"
  | "reminders"
  | "voice"
  | "privacy"
  | "guide"
  | "tester"
  | null;

const MEAL_REMINDER_SLOTS: {
  slot: MealSlotKey;
  label: string;
  supportsNightBefore?: boolean;
}[] = [
  { slot: "breakfast", label: "Morning Breakfast", supportsNightBefore: true },
  { slot: "tiffin", label: "School / Office Tiffin", supportsNightBefore: true },
  { slot: "lunch", label: "Lunch Thali" },
  { slot: "snacks", label: "Afternoon Chai-Snacks" },
  { slot: "dinner", label: "Dinner" },
  { slot: "dessert", label: "After-Dinner Dessert" },
];

export default function ProfilePage() {
  const router = useRouter();
  const {
    state,
    storageContext,
    isDemoMode,
    updateProfile,
    updateMealReminder,
    postMealReminderCard,
    toggleWellnessMode,
    updateWellnessCycle,
    addFamilyMember,
    updateFamilyMember,
    deleteFamilyMember,
    askNextMemoryQuestion,
    postMealCheckInTest,
    replayGuidance,
    resetDemoData,
    lockApp,
  } = useSangini();

  const [openSection, setOpenSection] = useState<AccordionKey>(null);
  const [langOpen, setLangOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // Add Family Member (ONLY Name, Relation, Gender)
  const [showAddMember, setShowAddMember] = useState(false);
  const [famName, setFamName] = useState("");
  const [famRel, setFamRel] = useState<FamilyRelation>("child");
  const [famGender, setFamGender] = useState<FamilyGender>("Male");

  // Member Memory Modal (all optional fields)
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const editingMember =
    state.familyMembers.find((m) => m.id === editingMemberId) || null;
  const [memDraft, setMemDraft] = useState<Partial<FamilyMember>>({});

  // Voice & VIP
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [vipPasscode, setVipPasscode] = useState("");
  const [vipActive, setVipActive] = useState(false);
  const [vipBusy, setVipBusy] = useState(false);

  const activeRate =
    state.profile.voiceRate ?? getDefaultRateForLang(state.profile.language);

  const showToast = (msg: string, ms = 2600) => {
    setToast(msg);
    setTimeout(() => setToast(null), ms);
  };

  useEffect(() => {
    void fetchVipStatus().then((vip) => setVipActive(vip));
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#meal-reminders") {
      setOpenSection("reminders");
    }
  }, []);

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

  const toggleAccordion = (key: Exclude<AccordionKey, null>) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  const openMemberModal = (member: FamilyMember) => {
    setEditingMemberId(member.id);
    setMemDraft({ ...member });
  };

  const handleSaveMemberMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMemberId || !memDraft.name?.trim()) return;
    updateFamilyMember(editingMemberId, {
      ...memDraft,
      name: memDraft.name.trim(),
    });
    setEditingMemberId(null);
    showToast("Saved to Family Taste Vault.");
  };

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!famName.trim()) return;
    addFamilyMember({
      name: famName.trim(),
      relation: famRel,
      gender: famGender,
      favoriteDishes: "",
      dislikedVeggies: "",
    });
    setFamName("");
    setFamRel("child");
    setFamGender("Male");
    setShowAddMember(false);
    showToast("Member added. Tap name to add preferences anytime.");
  };

  const handleTestVoice = () => {
    const sample =
      LANG_PACKS[state.profile.language]?.greeting(
        state.profile.name.split(" ")[0] || ""
      ) || "Namaste, I am Sangini.";
    speakText(sample, state.profile.language, {
      rate: activeRate,
      voiceName: state.profile.preferredVoiceName,
    });
  };

  const handleWellnessToggle = () => {
    const next = !state.profile.wellnessMode;
    const awarded = toggleWellnessMode(next);
    if (awarded) {
      showToast("Rest Mode ON. +20 Rest Coins awarded.", 3000);
    } else if (next) {
      showToast("Period & Energy Mode ON. Discreet comfort meals enabled.");
    } else {
      showToast("Switched back to regular meal ideas.");
    }
  };

  const handleTogglePin = () => {
    const next = !state.profile.pinEnabled;
    if (next && !/^\d{4}$/.test(pinDraft || state.profile.pinCode)) {
      showToast("Please save a 4-digit PIN below before enabling lock.");
      return;
    }
    updateProfile({
      pinEnabled: next,
      pinCode: next && /^\d{4}$/.test(pinDraft) ? pinDraft : state.profile.pinCode,
    });
    showToast(next ? "Casual privacy PIN lock enabled." : "PIN lock turned off.");
  };

  const handleSavePin = () => {
    if (!/^\d{4}$/.test(pinDraft)) {
      showToast("Please enter exactly 4 digits.");
      return;
    }
    updateProfile({ pinCode: pinDraft, pinEnabled: true });
    setPinDraft("");
    showToast("Privacy PIN updated and enabled.");
  };

  const handleActivateVip = async () => {
    const trimmed = vipPasscode.trim();
    if (!trimmed) {
      showToast("Enter Founder VIP Passcode first.");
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
        const errData = await res.json().catch(() => null);
        showToast(errData?.message || "Invalid passcode. Please try again.");
        return;
      }
      setVipActive(true);
      setVipPasscode("");
      showToast("VIP Unlimited Scans Active on this device.");
    } catch {
      showToast("Could not verify passcode right now.");
    } finally {
      setVipBusy(false);
    }
  };

  const handleClearVip = async () => {
    await clearServerVipSession();
    setVipActive(false);
    showToast("VIP mode removed on this device.");
  };

  const handleReset = () => {
    if (!isDemoMode) {
      showToast("Reset Demo Data is only available inside Demo Mode.");
      return;
    }
    if (
      window.confirm(
        "Reset ONLY Demo Mode sample data? Your personal household records remain untouched."
      )
    ) {
      const ok = resetDemoData();
      if (ok) {
        showToast("Demo data reset.");
      }
    }
  };

  const currentLang =
    LANGUAGE_OPTIONS.find((l) => l.code === state.profile.language)?.native ||
    "ગુજરાતી";

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-20 flex items-center gap-2.5 bg-primary px-4 py-3 text-on-primary shadow-md">
        <Link
          href="/chat"
          aria-label="Back to Chat"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-container"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-heading text-lg leading-tight">
            Profile &amp; Settings
          </h1>
          <p className="text-[11px] text-on-primary-container">
            Compact Controls • Privacy First
          </p>
        </div>
      </header>

      <main className="sangini-page-enter flex-1 space-y-2.5 p-3.5 pb-28">
        <SectionGuidanceTip
          tipId="profile-intro-tip"
          section="profile"
          title="તમારી પ્રોફાઇલ અને પ્રાઈવસી"
          body="અહીં પરિવારના સભ્યો, ભાષા, રિમાઇન્ડર સમય અને PIN લોક ગમે ત્યારે સેટ કરી શકો છો."
        />

        {toast && (
          <div className="rounded-xl bg-primary px-3.5 py-2 text-center text-xs font-semibold text-white shadow-md">
            {toast}
          </div>
        )}

        <AccountBackupCard />

        {/* Compact User Identity Header Card */}
        <section className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-3.5 shadow-card">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-primary bg-white">
              <img
                src={STITCH_MEDIA.sanginiAvatar}
                alt={state.profile.name}
                className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
              />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-heading text-lg leading-tight text-on-surface">
                {state.profile.name}
              </h2>
              <p className="truncate text-xs text-on-surface-variant">
                {state.profile.city} •{" "}
                {state.profile.tone === "saheli"
                  ? "Saheli / Friend"
                  : "Didi / Ma'am"}
              </p>
            </div>
            <Link
              href="/rewards"
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-saffron-soft px-2.5 py-1 font-mono text-xs font-bold text-secondary tabular-nums"
            >
              <Coins className="h-3.5 w-3.5" />
              {state.rewards.coins}
            </Link>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLangOpen(true)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-outline-variant bg-white px-2.5 text-[11px] font-semibold text-primary"
            >
              <Globe className="h-3.5 w-3.5" />
              {currentLang}
            </button>

            <button
              type="button"
              onClick={() => updateProfile({ tone: "saheli" })}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold ${
                state.profile.tone === "saheli"
                  ? "bg-secondary text-white"
                  : "border border-outline-variant bg-white text-on-surface-variant"
              }`}
            >
              <HeartHandshake className="h-3 w-3" />
              Saheli
            </button>

            <button
              type="button"
              onClick={() => updateProfile({ tone: "didi" })}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold ${
                state.profile.tone === "didi"
                  ? "bg-primary text-white"
                  : "border border-outline-variant bg-white text-on-surface-variant"
              }`}
            >
              <UserCheck className="h-3 w-3" />
              Didi
            </button>
          </div>
        </section>

        {/* Accordion 1: Family Taste Vault */}
        <AccordionCard
          icon={<Users className="h-4 w-4 text-primary" />}
          title="Family Taste Vault (ફેમિલી ટેસ્ટ વોલ્ટ)"
          subtitle={`${state.familyMembers.length} saved members`}
          open={openSection === "family"}
          onToggle={() => toggleAccordion("family")}
        >
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {state.familyMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => openMemberModal(m)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-primary/25 bg-mint-soft/70 px-3 text-xs font-semibold text-primary transition active:scale-95"
                >
                  <span>{m.name}</span>
                  <span className="text-[10px] font-normal text-on-surface-variant">
                    • {formatRelationLabel(m.relation, m.gender)}
                  </span>
                </button>
              ))}
            </div>

            {!showAddMember ? (
              <button
                type="button"
                onClick={() => setShowAddMember(true)}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-primary/40 bg-background text-xs font-semibold text-primary"
              >
                <Plus className="h-4 w-4" />
                Add Family Member
              </button>
            ) : (
              <form
                onSubmit={handleAddMember}
                className="space-y-2 rounded-xl border border-outline-variant bg-background p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-on-surface">
                    Quick Add Member
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddMember(false)}
                    className="text-on-surface-variant"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={famName}
                  onChange={(e) => setFamName(e.target.value)}
                  placeholder="Member Name"
                  className="min-h-[40px] w-full rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={famRel}
                    onChange={(e) =>
                      setFamRel(e.target.value as FamilyRelation)
                    }
                    className="min-h-[40px] rounded-xl border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
                  >
                    <option value="spouse">Spouse</option>
                    <option value="child">Child</option>
                    <option value="elder">Elder / Parent</option>
                    <option value="self">Self</option>
                  </select>
                  <select
                    value={famGender}
                    onChange={(e) =>
                      setFamGender(e.target.value as FamilyGender)
                    }
                    className="min-h-[40px] rounded-xl border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="min-h-[40px] w-full rounded-xl bg-primary text-xs font-semibold text-white"
                >
                  Save Member
                </button>
              </form>
            )}

            <div className="border-t border-outline-variant/60 pt-2.5">
              <p className="mb-1.5 text-[11px] font-semibold text-on-surface">
                Family Food Preference (7-Day Rasoi Filter)
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(["Veg", "Jain", "Swaminarayan", "Non-Veg"] as DietaryPref[]).map(
                  (opt) => {
                    const active = state.profile.dietary.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          updateProfile({ dietary: [opt] });
                          showToast(`Food preference set to ${opt}`);
                        }}
                        className={`min-h-[36px] rounded-xl border text-xs font-semibold transition ${
                          active
                            ? "border-primary bg-mint-soft text-primary"
                            : "border-outline-variant bg-white text-on-surface"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          </div>
        </AccordionCard>

        {/* Accordion 2: Meal Reminder Timings */}
        <AccordionCard
          icon={<Bell className="h-4 w-4 text-primary" />}
          title="Meal Reminder Timings (રસોઈ રિમાઇન્ડર સમય)"
          subtitle="6 custom AM/PM slots"
          open={openSection === "reminders"}
          onToggle={() => toggleAccordion("reminders")}
        >
          <div id="meal-reminders" className="space-y-2">
            {MEAL_REMINDER_SLOTS.map((item) => {
              const setting = state.mealReminders[item.slot];
              const [hh] = (setting?.time || "08:00").split(":").map(Number);
              const isNightBefore =
                Boolean(item.supportsNightBefore) && hh >= 18 && hh <= 23;
              return (
                <div
                  key={item.slot}
                  className="rounded-xl border border-outline-variant/70 bg-background p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-on-surface">
                        {item.label}
                      </p>
                      {isNightBefore && (
                        <p className="text-[10px] font-medium text-secondary">
                          For Tomorrow Morning / આવતીકાલ સવાર માટે
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={setting.enabled}
                      onClick={() =>
                        updateMealReminder(item.slot, {
                          enabled: !setting.enabled,
                        })
                      }
                      className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                        setting.enabled ? "bg-primary" : "bg-outline-variant"
                      }`}
                    >
                      <span
                        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                          setting.enabled ? "translate-x-[18px]" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="time"
                      value={setting.time}
                      onChange={(e) =>
                        updateMealReminder(item.slot, { time: e.target.value })
                      }
                      className="min-h-[34px] flex-1 rounded-lg border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        postMealReminderCard(item.slot);
                        showToast(`${item.label} card posted in Chat.`);
                      }}
                      className="min-h-[34px] shrink-0 rounded-lg bg-mint-soft px-3 text-[11px] font-semibold text-primary"
                    >
                      Test Now
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </AccordionCard>

        {/* Accordion 3: Voice & Audio Settings */}
        <AccordionCard
          icon={<Volume2 className="h-4 w-4 text-primary" />}
          title="Voice & Audio Settings (અવાજ અને સ્પીડ)"
          subtitle={`${activeRate.toFixed(2)}x speed • ${currentLang}`}
          open={openSection === "voice"}
          onToggle={() => toggleAccordion("voice")}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-on-surface-variant">
                Indian female voice preferred
              </span>
              <button
                type="button"
                onClick={handleTestVoice}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-voice-mic px-3 text-[11px] font-semibold text-on-surface"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Test Voice
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-on-surface-variant">
                Voice for {currentLang}
              </span>
              <select
                value={state.profile.preferredVoiceName || ""}
                onChange={(e) =>
                  updateProfile({
                    preferredVoiceName: e.target.value || undefined,
                  })
                }
                className="min-h-[40px] w-full rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
              >
                <option value="">Auto-Select Best Indian Female Voice</option>
                {voices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Slow (0.85x)", val: 0.85 },
                { label: "Normal (1.1x)", val: 1.1 },
                { label: "Fast (1.25x)", val: 1.25 },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => updateProfile({ voiceRate: opt.val })}
                  className={`min-h-[36px] rounded-xl border text-[11px] font-semibold ${
                    Math.abs(activeRate - opt.val) < 0.08
                      ? "border-primary bg-mint-soft text-primary"
                      : "border-outline-variant bg-white text-on-surface"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </AccordionCard>

        {/* Accordion 4: Privacy & Shared-Phone Lock */}
        <AccordionCard
          icon={<Lock className="h-4 w-4 text-primary" />}
          title="Privacy & Shared-Phone Lock (પ્રાઈવસી અને PIN લોક)"
          subtitle={state.profile.pinEnabled ? "PIN Lock ON" : "PIN Lock OFF"}
          open={openSection === "privacy"}
          onToggle={() => toggleAccordion("privacy")}
        >
          <div className="space-y-3">
            {/* Period & Wellness Mode (Discreet) */}
            <div className="rounded-xl border border-outline-variant/70 bg-background p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Heart className="h-4 w-4 text-secondary" />
                  <div>
                    <p className="text-xs font-semibold text-on-surface">
                      Period &amp; Energy Mode
                    </p>
                    <p className="text-[10px] text-on-surface-variant">
                      Discreet lock-screen alerts read: &ldquo;Quick wellness tip&rdquo;
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.profile.wellnessMode}
                  onClick={handleWellnessToggle}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                    state.profile.wellnessMode
                      ? "bg-secondary"
                      : "bg-outline-variant"
                  }`}
                >
                  <span
                    className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                      state.profile.wellnessMode ? "translate-x-[18px]" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
              {state.profile.wellnessMode && (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <label className="text-[10px] text-on-surface-variant">
                    Last Period Start
                    <input
                      type="date"
                      value={state.wellnessCycle.lastPeriodStart}
                      onChange={(e) =>
                        updateWellnessCycle({ lastPeriodStart: e.target.value })
                      }
                      className="mt-1 min-h-[34px] w-full rounded-lg border border-outline-variant bg-white px-2 text-[11px]"
                    />
                  </label>
                  <label className="text-[10px] text-on-surface-variant">
                    Cycle Length (Days)
                    <input
                      type="number"
                      min={21}
                      max={40}
                      value={state.wellnessCycle.avgCycleLength}
                      onChange={(e) =>
                        updateWellnessCycle({
                          avgCycleLength: Number(e.target.value) || 28,
                        })
                      }
                      className="mt-1 min-h-[34px] w-full rounded-lg border border-outline-variant bg-white px-2 text-[11px]"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* 4-Digit PIN Lock */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-primary" />
                  <span className="text-xs font-semibold text-on-surface">
                    4-Digit App PIN Lock
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={state.profile.pinEnabled}
                  onClick={handleTogglePin}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                    state.profile.pinEnabled
                      ? "bg-primary"
                      : "bg-outline-variant"
                  }`}
                >
                  <span
                    className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                      state.profile.pinEnabled ? "translate-x-[18px]" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinDraft}
                  onChange={(e) =>
                    setPinDraft(e.target.value.replace(/[^\d]/g, ""))
                  }
                  placeholder="Enter 4-digit PIN"
                  className="min-h-[38px] flex-1 rounded-xl border border-outline-variant bg-white px-3 font-mono text-xs tracking-widest outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={handleSavePin}
                  className="min-h-[38px] rounded-xl bg-primary px-4 text-xs font-semibold text-white"
                >
                  Save PIN
                </button>
              </div>
              {state.profile.pinEnabled && (
                <button
                  type="button"
                  onClick={lockApp}
                  className="min-h-[38px] w-full rounded-xl bg-mint-soft text-xs font-semibold text-primary"
                >
                  Lock Screen Now
                </button>
              )}
            </div>
          </div>
        </AccordionCard>

        {/* Accordion 5: App Guide & Founder Feedback */}
        <AccordionCard
          icon={<BookOpen className="h-4 w-4 text-primary" />}
          title="App Guide & Founder Feedback (એપ ગાઈડ અને અભિપ્રાય)"
          subtitle="How to use & WhatsApp review"
          open={openSection === "guide"}
          onToggle={() => toggleAccordion("guide")}
        >
          <div className="space-y-2.5">
            <Link
              href="/guide"
              className="flex min-h-[42px] w-full items-center justify-between rounded-xl bg-mint-soft px-3.5 text-xs font-semibold text-primary"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="h-4 w-4" />
                Open How to Use Sangini Guide
              </span>
              <span>Open</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                replayGuidance();
                router.push("/home");
              }}
              className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-primary/25 bg-white px-3.5 text-xs font-semibold text-primary"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" />
                Replay Interactive Tour (પરિચય ફરી જુઓ)
              </span>
              <span>Start</span>
            </button>
            <FeedbackFab />
            <InstallAppHelper language={state.profile.language} />
          </div>
        </AccordionCard>

        {/* Accordion 6: Tester & VIP Tools */}
        <AccordionCard
          icon={<Wand2 className="h-4 w-4 text-secondary" />}
          title="Tester & VIP Tools (ટેસ્ટર અને VIP ટૂલ્સ)"
          subtitle={vipActive ? "VIP Unlimited Active" : "Passcode & demo tests"}
          open={openSection === "tester"}
          onToggle={() => toggleAccordion("tester")}
        >
          <div className="space-y-2.5">
            {!vipActive ? (
              <div className="flex gap-2">
                <input
                  type="password"
                  value={vipPasscode}
                  onChange={(e) => setVipPasscode(e.target.value)}
                  placeholder="Founder VIP Passcode"
                  className="min-h-[40px] flex-1 rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
                />
                <button
                  type="button"
                  disabled={vipBusy}
                  onClick={handleActivateVip}
                  className="min-h-[40px] shrink-0 rounded-xl bg-primary px-3.5 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {vipBusy ? "Checking..." : "Unlock VIP"}
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-mint-soft px-3 py-2 text-xs text-primary">
                <span className="font-semibold">
                  VIP Unlimited Scans Active
                </span>
                <button
                  type="button"
                  onClick={handleClearVip}
                  className="font-semibold underline"
                >
                  Remove
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                resetRealScanLimit(storageContext);
                showToast("Daily AI Organizer limit reset (2 of 2 left).");
              }}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-mint-soft/70 text-xs font-semibold text-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Daily Organizer Limit
            </button>

            <button
              type="button"
              onClick={() => {
                const ok = askNextMemoryQuestion({ force: true });
                if (ok) {
                  router.push("/chat");
                } else {
                  showToast("All family member memory fields are filled.");
                }
              }}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-secondary/30 bg-saffron-soft text-xs font-semibold text-secondary"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Test Sangini Memory Question
            </button>

            <button
              type="button"
              onClick={() => {
                postMealCheckInTest();
                router.push("/chat");
              }}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-outline-variant bg-white text-xs font-semibold text-on-surface"
            >
              <Bell className="h-3.5 w-3.5" />
              Test +30 Min Meal Check-In
            </button>

            {isDemoMode && (
              <button
                type="button"
                onClick={handleReset}
                className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-error/30 bg-error-container/40 text-xs font-semibold text-error"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Data (Demo Mode Only)
              </button>
            )}
          </div>
        </AccordionCard>
      </main>

      {/* Dedicated Member Memory Modal */}
      {editingMember && (
        <div className="sangini-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <form
            onSubmit={handleSaveMemberMemory}
            className="sangini-sheet-enter max-h-[88dvh] w-full max-w-[420px] overflow-y-auto rounded-t-3xl bg-surface-container-lowest p-4 shadow-2xl sm:rounded-2xl"
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-outline-variant/60 pb-2.5">
              <div>
                <h3 className="font-heading text-lg text-on-surface">
                  {editingMember.name}
                </h3>
                <p className="text-[11px] text-on-surface-variant">
                  Member Memory Vault (all optional fields)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMemberId(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-background text-on-surface-variant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Basic */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wide text-primary">
                  Basic
                </p>
                <MemoryInput
                  label="Name"
                  value={memDraft.name || ""}
                  onChange={(v) => setMemDraft((d) => ({ ...d, name: v }))}
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-[11px] text-on-surface-variant">
                    Relation
                    <select
                      value={memDraft.relation || "child"}
                      onChange={(e) =>
                        setMemDraft((d) => ({
                          ...d,
                          relation: e.target.value as FamilyRelation,
                        }))
                      }
                      className="mt-1 min-h-[38px] w-full rounded-xl border border-outline-variant bg-white px-2.5 text-xs text-on-surface"
                    >
                      <option value="self">Self</option>
                      <option value="spouse">Spouse</option>
                      <option value="child">Child</option>
                      <option value="elder">Elder</option>
                    </select>
                  </label>
                  <label className="block text-[11px] text-on-surface-variant">
                    Gender
                    <select
                      value={memDraft.gender || "Female"}
                      onChange={(e) =>
                        setMemDraft((d) => ({
                          ...d,
                          gender: e.target.value as FamilyGender,
                        }))
                      }
                      className="mt-1 min-h-[38px] w-full rounded-xl border border-outline-variant bg-white px-2.5 text-xs text-on-surface"
                    >
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <MemoryInput
                    label="Date of Birth (DOB)"
                    type="date"
                    value={memDraft.birthDate || ""}
                    onChange={(v) => setMemDraft((d) => ({ ...d, birthDate: v }))}
                  />
                  <MemoryInput
                    label="Contact Number"
                    placeholder="10-digit mobile"
                    value={memDraft.contactNumber || ""}
                    onChange={(v) =>
                      setMemDraft((d) => ({ ...d, contactNumber: v }))
                    }
                  />
                </div>
              </div>

              {/* Food */}
              <div className="space-y-2 border-t border-outline-variant/50 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-secondary">
                  Food
                </p>
                <MemoryInput
                  label="Favorite Dishes"
                  value={memDraft.favoriteDishes || ""}
                  onChange={(v) =>
                    setMemDraft((d) => ({ ...d, favoriteDishes: v }))
                  }
                />
                <MemoryInput
                  label="Disliked Veggies"
                  value={memDraft.dislikedVeggies || ""}
                  onChange={(v) =>
                    setMemDraft((d) => ({ ...d, dislikedVeggies: v }))
                  }
                />
                <MemoryInput
                  label="Favorite Sweet / Chocolate"
                  value={memDraft.favoriteSweet || ""}
                  onChange={(v) =>
                    setMemDraft((d) => ({ ...d, favoriteSweet: v }))
                  }
                />
              </div>

              {/* Lifestyle & Skills */}
              <div className="space-y-2 border-t border-outline-variant/50 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-primary">
                  Lifestyle &amp; Skills
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <MemoryInput
                    label="Favorite Color"
                    value={memDraft.favoriteColor || ""}
                    onChange={(v) =>
                      setMemDraft((d) => ({ ...d, favoriteColor: v }))
                    }
                  />
                  <MemoryInput
                    label="Favorite Game / Sport"
                    value={memDraft.favoriteGame || ""}
                    onChange={(v) =>
                      setMemDraft((d) => ({ ...d, favoriteGame: v }))
                    }
                  />
                </div>
                <MemoryInput
                  label="Favorite Books"
                  value={memDraft.favoriteBooks || ""}
                  onChange={(v) =>
                    setMemDraft((d) => ({ ...d, favoriteBooks: v }))
                  }
                />
                <MemoryInput
                  label="Favorite Song / Music"
                  value={memDraft.favoriteSong || ""}
                  onChange={(v) =>
                    setMemDraft((d) => ({ ...d, favoriteSong: v }))
                  }
                />
                <MemoryInput
                  label="Favorite Movie"
                  value={memDraft.favoriteMovie || ""}
                  onChange={(v) =>
                    setMemDraft((d) => ({ ...d, favoriteMovie: v }))
                  }
                />
                <MemoryInput
                  label="Favorite Place / Outing"
                  value={memDraft.favoritePlace || ""}
                  onChange={(v) =>
                    setMemDraft((d) => ({ ...d, favoritePlace: v }))
                  }
                />
                <MemoryInput
                  label="Favorite Activity / Hobby"
                  value={memDraft.favoriteActivity || ""}
                  onChange={(v) =>
                    setMemDraft((d) => ({ ...d, favoriteActivity: v }))
                  }
                />
                <MemoryInput
                  label="Special Talent / Skill"
                  value={memDraft.specialTalent || ""}
                  onChange={(v) =>
                    setMemDraft((d) => ({ ...d, specialTalent: v }))
                  }
                />
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              {state.familyMembers.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    deleteFamilyMember(editingMember.id);
                    setEditingMemberId(null);
                    showToast("Member removed from Family Taste Vault.");
                  }}
                  className="flex min-h-[42px] items-center justify-center rounded-xl border border-error/30 px-3 text-error"
                  aria-label="Delete member"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="submit"
                className="min-h-[42px] flex-1 rounded-xl bg-primary text-xs font-semibold text-white"
              >
                Save Member Memory
              </button>
            </div>
          </form>
        </div>
      )}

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

function AccordionCard({
  icon,
  title,
  subtitle,
  open,
  onToggle,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-card">
      <button
        type="button"
        onClick={onToggle}
        className="flex min-h-[54px] w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition active:bg-surface-container-low"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-background">
            {icon}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-on-surface">
              {title}
            </p>
            <p className="truncate text-[11px] text-on-surface-variant">
              {subtitle}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && (
        <div className="sangini-fade-enter border-t border-outline-variant/50 p-3.5">
          {children}
        </div>
      )}
    </section>
  );
}

function MemoryInput({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: "text" | "date";
}) {
  return (
    <label className="block text-[11px] text-on-surface-variant">
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 min-h-[38px] w-full rounded-xl border border-outline-variant bg-white px-3 text-xs text-on-surface outline-none focus:border-primary"
      />
    </label>
  );
}
