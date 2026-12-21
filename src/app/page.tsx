"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Heart,
  Lock,
  Mic,
  UtensilsCrossed,
  Volume2,
  HeartHandshake,
  Zap,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { LANGUAGE_OPTIONS } from "@/lib/seed";
import { STITCH_MEDIA } from "@/lib/media";
import type { DietaryPref, LanguageCode, ToneMode } from "@/types/sangini";

const GREETING_PREVIEW: Record<LanguageCode, string> = {
  gu: "Namaste! Hu tamari Sangini chhu.",
  hi: "Namaste! Main aapki Sangini hoon.",
  mr: "Namaskar! Mi tumchi Sangini aahe.",
  ta: "Vanakkam! Naan ungal Sangini.",
  hinglish: "Hey! Main Sangini hoon, aapki daily companion.",
  en: "Hello! I am Sangini, your daily home companion.",
};

export default function WelcomeOnboardingPage() {
  const router = useRouter();
  const { state, hydrated, completeOnboarding, updateProfile } = useSangini();

  const [step, setStep] = useState<"welcome" | "setup">("welcome");
  const [language, setLanguage] = useState<LanguageCode>("gu");
  const [tone, setTone] = useState<ToneMode>("saheli");
  const [foodType, setFoodType] = useState<DietaryPref>("Veg");
  const [name, setName] = useState("Meera Patel");
  const [city, setCity] = useState("Jetpur");

  useEffect(() => {
    if (hydrated && state.profile.onboarded) {
      setLanguage(state.profile.language);
      setTone(state.profile.tone);
      setName(state.profile.name);
      setCity(state.profile.city);
      if (state.profile.dietary[0]) {
        setFoodType(state.profile.dietary[0]);
      }
    }
  }, [hydrated, state.profile]);

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    completeOnboarding({
      name: name.trim() || "Meera Patel",
      city: city.trim() || "Jetpur",
      language,
      tone,
    });
    updateProfile({ dietary: [foodType] });
    router.push("/chat");
  };

  const handleQuickDemo = () => {
    completeOnboarding({
      name: "Meera Patel",
      city: "Jetpur",
      language: "gu",
      tone: "saheli",
    });
    router.push("/chat");
  };

  if (step === "welcome") {
    return (
      <main className="flex min-h-screen flex-col justify-between bg-surface px-4 py-6 text-on-surface">
        {/* Top Brand Identity (matches sangini_welcome_screen) */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img
              src={STITCH_MEDIA.sanginiAvatar}
              alt="Sangini"
              className="h-10 w-10 rounded-full border border-primary object-cover"
            />
            <span className="font-heading text-xl text-primary">Sangini</span>
          </div>
          <span className="rounded-full bg-mint-soft px-3 py-1 text-xs font-medium text-primary">
            6 Languages
          </span>
        </header>

        {/* Hero Visual & Value Proposition */}
        <div className="flex flex-1 flex-col justify-center gap-5 py-4">
          <div className="overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-sm">
            <img
              src={STITCH_MEDIA.welcomeHero}
              alt="Indian homemaker using Sangini voice companion in a sunlit kitchen"
              className="h-56 w-full object-cover"
            />
          </div>

          <section className="space-y-1.5 text-center">
            <h1 className="font-heading text-[28px] leading-[34px] tracking-tight text-on-surface">
              Namaste! Meet Sangini
            </h1>
            <p className="text-sm leading-relaxed text-on-surface-variant">
              Your warm, voice-first companion for daily Rasoi, Ghar Hisab, and celebrating your home&apos;s pride.
            </p>
          </section>

          {/* 3 Concise Trust Highlights (horizontal outlined rows) */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest px-3.5 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint-soft text-primary">
                <Mic className="h-5 w-5" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-on-surface">
                  Speak in Your Own Language
                </span>
                <span className="text-xs text-on-surface-variant">
                  Gujarati, Hindi, Marathi, Tamil &amp; English
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest px-3.5 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-saffron-soft text-secondary">
                <UtensilsCrossed className="h-5 w-5" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-on-surface">
                  Tithi-Smart Meals &amp; Offline Hisab
                </span>
                <span className="text-xs text-on-surface-variant">
                  Zero complex forms — just chat or tap
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest px-3.5 py-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint-soft text-primary">
                <Lock className="h-5 w-5" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-on-surface">
                  Shared-Phone Safe &amp; Private
                </span>
                <span className="text-xs text-on-surface-variant">
                  Optional 4-digit PIN &amp; neutral alerts
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Bottom CTAs */}
        <footer className="flex flex-col items-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setStep("setup")}
            className="touch-target flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-on-primary shadow-sm transition hover:bg-primary-container active:scale-95"
          >
            <span>Get Started in 30 Seconds</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleQuickDemo}
            className="touch-target flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-6 py-2.5 text-sm font-semibold text-on-surface transition hover:bg-surface-container-low active:scale-95"
          >
            <Zap className="h-4 w-4 text-secondary-container" />
            <span>Quick Demo Login (Skip Setup)</span>
          </button>

          <button
            type="button"
            onClick={() => router.push("/chat")}
            className="pt-1 text-xs font-medium text-primary hover:underline"
          >
            {hydrated && state.profile.onboarded
              ? `Continue as ${state.profile.name} →`
              : "100% Free • Saved privately on your phone"}
          </button>
        </footer>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col justify-between bg-surface">
      {/* Top Brand Header (matches sangini_30s_onboarding) */}
      <header className="flex items-center justify-between gap-2 bg-primary px-4 py-4 text-on-primary">
        <div className="flex items-center gap-3">
          <img
            src={STITCH_MEDIA.onboardingAvatar}
            alt="Sangini companion avatar"
            className="h-11 w-11 rounded-full border border-on-primary-container object-cover"
          />
          <div>
            <h1 className="font-heading text-xl leading-tight">Sangini</h1>
            <p className="text-xs text-on-primary-container">30-second setup • No long forms</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-primary-container px-2.5 py-1 text-[11px] font-medium text-on-primary-container">
          <Volume2 className="h-3.5 w-3.5" />
          Voice Ready
        </span>
      </header>

      <form onSubmit={handleFinish} className="flex flex-1 flex-col gap-5 px-4 py-5">
        {/* Live-updating Greeting Bubble */}
        <section className="rounded-2xl rounded-tl-sm border border-outline-variant bg-bubble-incoming p-4 shadow-sm">
          <p className="text-base font-medium text-on-surface">
            {GREETING_PREVIEW[language]}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            I&apos;ll learn your family&apos;s tastes gradually in chat.
          </p>
        </section>

        {/* Step 1: Language */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-on-surface">1. Choose your language</h2>
            <span className="text-xs font-medium text-primary">6 supported</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLanguage(opt.code)}
                  className={`flex items-center justify-between rounded-xl px-3 py-3 text-left transition ${
                    active
                      ? "border-2 border-primary bg-mint-soft text-on-surface"
                      : "border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary"
                  }`}
                >
                  <span>
                    <span className="block text-sm font-semibold leading-tight">
                      {opt.native}
                    </span>
                    <span className="block text-xs text-on-surface-variant">{opt.label}</span>
                  </span>
                  {active && <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Step 2: Tone */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-on-surface">
            2. How should I address you?
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTone("saheli")}
              className={`flex flex-col gap-1 rounded-2xl p-3 text-left transition ${
                tone === "saheli"
                  ? "border-2 border-primary bg-mint-soft"
                  : "border border-outline-variant bg-surface-container-lowest"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-on-surface">Friend</span>
                <Heart className="h-4 w-4 text-primary" />
              </div>
              <p className="text-xs text-on-surface-variant">
                &ldquo;Hey {name.split(" ")[0] || "Meera"}! Ready for lunch?&rdquo;
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTone("didi")}
              className={`flex flex-col gap-1 rounded-2xl p-3 text-left transition ${
                tone === "didi"
                  ? "border-2 border-primary bg-mint-soft"
                  : "border border-outline-variant bg-surface-container-lowest"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-on-surface">Didi / Ma&apos;am</span>
                <HeartHandshake className="h-4 w-4 text-secondary" />
              </div>
              <p className="text-xs text-on-surface-variant">
                &ldquo;Namaste {name.split(" ")[0] || "Meera"} Didi!&rdquo;
              </p>
            </button>
          </div>
        </section>

        {/* Step 3: Name & City (side-by-side) */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-on-surface">3. Your name &amp; city</h2>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-on-surface-variant">Your Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Meera"
                className="min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-on-surface-variant">City (for Tithi)</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Jetpur"
                className="min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary"
              />
            </label>
          </div>
        </section>

        {/* Step 4: Food Preference (Strict Filter for Rasoi) */}
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-on-surface">
            4. Family food preference
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {(["Veg", "Jain", "Swaminarayan", "Non-Veg"] as DietaryPref[]).map((opt) => {
              const active = foodType === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setFoodType(opt)}
                  className={`min-h-[42px] rounded-xl px-3 text-xs font-semibold transition ${
                    active
                      ? "border-2 border-primary bg-mint-soft text-primary"
                      : "border border-outline-variant bg-surface-container-lowest text-on-surface"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </section>

        <footer className="mt-auto -mx-4 -mb-5 border-t border-outline-variant bg-surface-container-low px-4 py-4">
          <button
            type="submit"
            className="touch-target flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-on-primary shadow-sm transition hover:bg-primary-container active:scale-95"
          >
            <span>Start Chatting with Sangini</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setStep("welcome")}
            className="mt-2 w-full py-1 text-center text-xs font-medium text-on-surface-variant"
          >
            Back to Welcome
          </button>
        </footer>
      </form>
    </main>
  );
}
