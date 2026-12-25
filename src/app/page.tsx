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
import { InstallAppHelper } from "@/components/InstallAppHelper";
import { GoogleSignInMark } from "@/components/auth/GoogleSignInMark";
import { parseMultilingualInput } from "@/lib/i18n";
import type { LanguageCode, ToneMode } from "@/types/sangini";

const WELCOME_COPY: Record<
  LanguageCode,
  {
    headline: string;
    subtitle: string;
    feat1Title: string;
    feat1Sub: string;
    feat2Title: string;
    feat2Sub: string;
    feat3Title: string;
    feat3Sub: string;
    cta: string;
    googleCta: string;
    demo: string;
    privacy: string;
  }
> = {
  gu: {
    headline: "નમસ્તે! મળો તમારી સહેલી — Sangini",
    subtitle:
      "WhatsApp જેવી સરળ એપ — દરરોજની રસોઈ, બોલીને ઘરનો હિસાબ, અને તમારા હુનરની ઓળખ. 100% ફ્રી!",
    feat1Title: "તમારી પોતાની ભાષામાં બોલો",
    feat1Sub: "ગુજરાતી, હિन्दी, मराठी, தமிழ் અને English",
    feat2Title: "તિથિ મુજબ રસોઈ & ઓફલાઈન હિસાબ",
    feat2Sub: "લાંબા ફોર્મ વગર — ફક્ત બોલો અથવા ટેપ કરો",
    feat3Title: "શેર કરેલા ફોનમાં પણ સંપૂર્ણ સુરક્ષિત",
    feat3Sub: "4-અંકનો PIN લોક અને ખાનગી એલર્ટ્સ",
    cta: "૩૦ સેકન્ડમાં શરૂ કરો",
    googleCta: "Google થી સાઇન-ઇન કરો",
    demo: "ઝડપી ડેમો લોગિન (Skip Setup)",
    privacy: "100% ફ્રી અને ખાનગી — ફક્ત તમારા ફોનમાં જ સેવ થાય છે",
  },
  gujlish: {
    headline: "Namaste! Milo tamari Saheli — Sangini",
    subtitle:
      "WhatsApp jevi simple app — daily Lunch & Tiffin, voice Ghar Hisab, ane tamara Hunar ni Story. 100% Free!",
    feat1Title: "Tamari language ma bolo",
    feat1Sub: "Gujarati, Gujlish, Hindi, Hinglish, Marathi, Tamil & English",
    feat2Title: "Tithi-Smart Rasoi & Offline Budget",
    feat2Sub: "Zero long forms — bas bolo ya tap karo",
    feat3Title: "Shared-Phone Safe & Private",
    feat3Sub: "4-digit PIN lock ane neutral alerts",
    cta: "30 Seconds ma Start karo",
    googleCta: "Google thi Sign In karo",
    demo: "Quick Demo Login (Skip Setup)",
    privacy: "100% Free — fakt tamara phone ma j save thay che",
  },
  hi: {
    headline: "नमस्ते! मिलिए अपनी सहेली से — Sangini",
    subtitle:
      "WhatsApp जैसी आसान ऐप — रोज़ की रसोई, बोलकर घर का हिसाब, और आपके हुनर की पहचान। 100% फ़्री!",
    feat1Title: "अपनी भाषा में बोलें",
    feat1Sub: "गुजराती, हिन्दी, मराठी, तमिल और English",
    feat2Title: "तिथि अनुसार रसोई और ऑफलाइन हिसाब",
    feat2Sub: "बिना लंबे फॉर्म — बस बोलें या टैप करें",
    feat3Title: "शेयर किए फोन पर भी सुरक्षित",
    feat3Sub: "4-अंकों का PIN लॉक और निजी अलर्ट्स",
    cta: "30 सेकंड में शुरू करें",
    googleCta: "Google से साइन-इन करें",
    demo: "क्विक डेमो लॉगिन (Skip Setup)",
    privacy: "100% फ़्री और प्राइवेट — सिर्फ़ आपके फोन में सेव",
  },
  mr: {
    headline: "नमस्कार! भेटा तुमच्या सहेलीला — Sangini",
    subtitle:
      "WhatsApp सारखे सोपे अ‍ॅप — आजची रसोई, बोलून घरचा हिशोब आणि तुमच्या कौशल्याची ओळख!",
    feat1Title: "तुमच्या स्वतःच्या भाषेत बोला",
    feat1Sub: "गुजराती, हिंदी, मराठी, तामिळ आणि English",
    feat2Title: "तिथीनुसार रसोई आणि ऑफलाइन हिशोब",
    feat2Sub: "कोणतेही कठीण फॉर्म नाही",
    feat3Title: "शेअर फोनवरही सुरक्षित",
    feat3Sub: "4-अंकी PIN लॉक आणि खाजगी अलर्ट्स",
    cta: "30 सेकंदांत सुरू करा",
    googleCta: "Google ने साइन-इन करा",
    demo: "क्विक डेमो लॉगिन (Skip Setup)",
    privacy: "100% मोफत आणि सुरक्षित",
  },
  ta: {
    headline: "வணக்கம்! உங்கள் தோழி — Sangini",
    subtitle:
      "WhatsApp போல எளிய செயலி — தினசரி சமையல், குரல் வீட்டு கணக்கு மற்றும் உங்கள் திறமையின் அடையாளம்!",
    feat1Title: "உங்கள் மொழியிலேயே பேசுங்கள்",
    feat1Sub: "குஜராத்தி, இந்தி, மராத்தி, தமிழ் & English",
    feat2Title: "திதி சமையல் & ஆஃப்லைன் கணக்கு",
    feat2Sub: "எளிய குரல் மற்றும் தொடுதல்",
    feat3Title: "பகிர்ந்த போனிலும் பாதுகாப்பானது",
    feat3Sub: "4-இலக்க PIN பூட்டு வசதி",
    cta: "30 வினாடிகளில் தொடங்குங்கள்",
    googleCta: "Google மூலம் உள்நுழையவும்",
    demo: "விரைவு டெமோ (Skip Setup)",
    privacy: "100% இலவசம் & தனிப்பட்டது",
  },
  hinglish: {
    headline: "Namaste! Milo apni Saheli se — Sangini",
    subtitle:
      "WhatsApp jaisi simple app — daily Rasoi, bolkar Ghar Hisab, aur aapke hunar ki pehchan. 100% Free!",
    feat1Title: "Apni language mein bolein",
    feat1Sub: "Gujarati, Hindi, Marathi, Tamil & English",
    feat2Title: "Tithi-Smart Rasoi & Offline Hisab",
    feat2Sub: "Zero complex forms — bas bolein ya tap karein",
    feat3Title: "Shared-Phone Safe & Private",
    feat3Sub: "Optional 4-digit PIN & neutral alerts",
    cta: "Get Started in 30 Seconds",
    googleCta: "Google se Sign In karein",
    demo: "Quick Demo Login (Skip Setup)",
    privacy: "100% Free — saved privately on your phone",
  },
  en: {
    headline: "નમસ્તે! મળો તમારી સહેલી — Sangini",
    subtitle:
      "Your warm, voice-first companion for daily Rasoi, Ghar Hisab, and celebrating your home's pride. 100% Free!",
    feat1Title: "Speak in Your Own Language",
    feat1Sub: "Gujarati, Hindi, Marathi, Tamil & English",
    feat2Title: "Tithi-Smart Meals & Offline Hisab",
    feat2Sub: "Zero complex forms — just chat or tap",
    feat3Title: "Shared-Phone Safe & Private",
    feat3Sub: "Optional 4-digit PIN & neutral alerts",
    cta: "Get Started in 30 Seconds",
    googleCta: "Continue with Google",
    demo: "Quick Demo Login (Skip Setup)",
    privacy: "100% Free — saved privately on your phone",
  },
};

const TOP_BAR_LANGS: { code: LanguageCode; label: string }[] = [
  { code: "gu", label: "ગુજરાતી" },
  { code: "hi", label: "हिन्दी" },
  { code: "mr", label: "मराठी" },
  { code: "ta", label: "தமிழ்" },
  { code: "en", label: "English" },
];

const GREETING_PREVIEW: Record<LanguageCode, string> = {
  gu: "નમસ્તે! હું તમારી સંગીની છું.",
  gujlish: "Namaste! Aaj na lunch thali mate 3 best options ready che.",
  hi: "नमस्ते! मैं आपकी संगीनी हूँ।",
  hinglish: "Namaste! Aaj ke lunch thali ke liye 3 best options ready hain.",
  mr: "नमस्कार! मी तुमची संगीनी आहे.",
  ta: "வணக்கம்! நான் உங்கள் சங்கீனி.",
  en: "Hello! I am Sangini, your daily home companion.",
};

export default function WelcomeOnboardingPage() {
  const router = useRouter();
  const {
    state,
    hydrated,
    authPhase,
    isDemoMode,
    completeOnboarding,
    updateProfile,
    updateGuidance,
    enterDemoMode,
  } = useSangini();

  const isAuthenticatedWorkspace =
    isDemoMode ||
    authPhase === "authenticated_ready" ||
    authPhase === "offline_existing_session";

  const [step, setStep] = useState<"welcome" | "setup" | "ai_intro">("welcome");
  const [language, setLanguage] = useState<LanguageCode>("gu");
  const [tone, setTone] = useState<ToneMode>("saheli");
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [aiPreviewResult, setAiPreviewResult] = useState<{
    prompt: string;
    reply: string;
  } | null>(null);

  useEffect(() => {
    if (!hydrated) return;
    if (isAuthenticatedWorkspace && state.profile.onboarded) {
      router.replace("/home");
      return;
    }
    // Signed-in new user lands directly in Option 3 setup (no second sign-in prompt)
    if (
      (authPhase === "authenticated_ready" ||
        authPhase === "offline_existing_session") &&
      !isDemoMode &&
      !state.profile.onboarded &&
      step === "welcome"
    ) {
      setStep("setup");
    }
  }, [
    hydrated,
    isAuthenticatedWorkspace,
    authPhase,
    isDemoMode,
    state.profile.onboarded,
    step,
    router,
  ]);

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    completeOnboarding({
      name: name.trim(),
      city: city.trim(),
      language,
      tone,
    });
    updateGuidance({
      onboardingStep: "ai_intro",
      tourCompleted: false,
      tourSkipped: false,
      tourStep: 0,
    });
    setStep("ai_intro");
  };

  const handleQuickDemo = () => {
    enterDemoMode();
    router.push("/home");
  };

  const handleTrySamplePrompt = () => {
    const sample =
      language === "hi"
        ? "आज क्या बनाऊँ?"
        : language === "en"
        ? "What should I cook today?"
        : "આજે શું બનાવું?";
    // Run the real local parser directly — do NOT save fake messages into permanent chat history
    const parsed = parseMultilingualInput(sample, language);
    setAiPreviewResult({
      prompt: sample,
      reply: parsed.replyText,
    });
  };

  const handleEnterHome = () => {
    updateGuidance({ onboardingStep: "done" });
    router.push("/home");
  };

  if (step === "ai_intro") {
    return (
      <main className="sangini-page-enter flex min-h-svh flex-col justify-between bg-surface px-4 py-6 text-on-surface">
        <header className="flex items-center gap-3">
          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-[#075E54] bg-white">
            <img
              src={STITCH_MEDIA.sanginiAvatar}
              alt="Sangini"
              className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
            />
          </div>
          <div>
            <h1 className="font-heading text-xl text-[#075E54]">
              {language === "hi"
                ? "मिलिए संगीनी AI से"
                : language === "en"
                ? "Meet Sangini AI"
                : "મળો સંગિની AI ને"}
            </h1>
            <p className="text-xs text-on-surface-variant">
              {language === "hi"
                ? "बोलकर या लिखकर मदद लें"
                : language === "en"
                ? "Use voice or text anytime"
                : "બોલીને અથવા લખીને મદદ લો"}
            </p>
          </div>
        </header>

        <section className="my-6 space-y-4 rounded-[20px] border border-[#075E54]/15 bg-white p-5 shadow-card">
          <p className="text-sm leading-relaxed text-on-surface">
            {language === "hi"
              ? "आप कभी भी घर का खर्च लिखने, रसोई के सुझाव लेने या घर व्यवस्थित करने के लिए मुझसे बात कर सकती हैं।"
              : language === "en"
              ? "You can talk or type to me anytime to log household expenses, get meal ideas, or organise a space."
              : "તમે ગમે ત્યારે ઘરનો ખર્ચ લખવા, રસોઈના આઈડિયા લેવા કે રૂમ ગોઠવવા મારી સાથે વાત કરી શકો છો."}
          </p>

          <button
            type="button"
            onClick={handleTrySamplePrompt}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 text-sm font-semibold text-[#161D1B] shadow-sm transition active:scale-[0.98]"
          >
            <Mic className="h-5 w-5" />
            <span>
              {language === "hi"
                ? 'उदाहरण देखें: "आज क्या बनाऊँ?"'
                : language === "en"
                ? 'Try Example: "What should I cook today?"'
                : 'ઉદાહરણ જુઓ: "આજે શું બનાવું?"'}
            </span>
          </button>

          {aiPreviewResult && (
            <div className="space-y-2 rounded-2xl border border-[#075E54]/20 bg-[#EFEAE2] p-3 text-xs">
              <span className="inline-block rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#904D00]">
                {language === "hi"
                  ? "उदाहरण (ऑफ़लाइन पूर्वावलोकन — चैट में सेव नहीं)"
                  : language === "en"
                  ? "Example preview (offline assistant — not saved to chat)"
                  : "ઉદાહરણ (ઓફલાઇન પ્રીવ્યૂ — ચેટમાં સેવ થયું નથી)"}
              </span>
              <p className="rounded-xl bg-[#D9FDD3] px-3 py-1.5 font-medium text-on-surface">
                {aiPreviewResult.prompt}
              </p>
              <p className="rounded-xl bg-white px-3 py-2 text-on-surface">
                {aiPreviewResult.reply}
              </p>
            </div>
          )}
        </section>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleEnterHome}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#075E54] px-5 text-sm font-semibold text-white transition active:scale-[0.98]"
          >
            <span>
              {language === "hi"
                ? "होम पर जाएं"
                : language === "en"
                ? "Enter Home"
                : "ઘર (Home) પર જાઓ"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleEnterHome}
            className="min-h-[42px] w-full rounded-full text-xs font-semibold text-on-surface-variant"
          >
            {language === "hi" ? "छोड़ें" : language === "en" ? "Skip" : "છોડો (Skip)"}
          </button>
        </div>
      </main>
    );
  }

  if (step === "welcome") {
    const wc = WELCOME_COPY[language] || WELCOME_COPY.gu;
    return (
      <main className="flex min-h-svh flex-col justify-between bg-surface px-4 py-5 text-on-surface">
        {/* Top Instant 1-Tap Language Bar */}
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
          {TOP_BAR_LANGS.map((l) => {
            const active = language === l.code;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => setLanguage(l.code)}
                className={`min-h-[34px] shrink-0 rounded-full border px-3 text-xs font-semibold transition active:scale-95 ${
                  active
                    ? "border-primary bg-primary text-white shadow-sm"
                    : "border-outline-variant bg-surface-container-lowest text-on-surface"
                }`}
              >
                {l.label}
              </button>
            );
          })}
        </div>

        {/* Top Brand Identity */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-primary bg-white">
              <img
                src={STITCH_MEDIA.sanginiAvatar}
                alt="Sangini"
                className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
              />
            </div>
            <span className="font-heading text-xl text-primary">Sangini</span>
          </div>
          <span className="rounded-full bg-mint-soft px-3 py-1 text-xs font-medium text-primary">
            6 Languages
          </span>
        </header>

        {/* Hero Visual & Value Proposition */}
        <div className="flex flex-1 flex-col justify-center gap-4 py-4">
          <div className="overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-sm">
            <img
              src={STITCH_MEDIA.welcomeHero}
              alt="Indian homemaker using Sangini voice companion in a sunlit kitchen"
              className="aspect-[16/9] w-full rounded-2xl object-cover object-center"
            />
          </div>

          <section className="space-y-1.5 text-center">
            <h1 className="font-heading text-[24px] leading-[32px] tracking-tight text-on-surface">
              {wc.headline}
            </h1>
            <p className="text-sm leading-relaxed text-on-surface-variant">
              {wc.subtitle}
            </p>
          </section>

          {/* 3 Concise Trust Highlights */}
          <section className="flex flex-col gap-2">
            <div className="flex items-center gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint-soft text-primary">
                <Mic className="h-5 w-5" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-on-surface">
                  {wc.feat1Title}
                </span>
                <span className="text-xs text-on-surface-variant">
                  {wc.feat1Sub}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-saffron-soft text-secondary">
                <UtensilsCrossed className="h-5 w-5" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-on-surface">
                  {wc.feat2Title}
                </span>
                <span className="text-xs text-on-surface-variant">
                  {wc.feat2Sub}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint-soft text-primary">
                <Lock className="h-5 w-5" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-on-surface">
                  {wc.feat3Title}
                </span>
                <span className="text-xs text-on-surface-variant">
                  {wc.feat3Sub}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Bottom CTAs + Universal Save-as-App Helper */}
        <footer className="flex flex-col items-center gap-2 pt-1">
          {isAuthenticatedWorkspace ? (
            <button
              type="button"
              onClick={() => setStep("setup")}
              className="touch-target flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-on-primary shadow-sm transition-[transform,background-color] duration-150 hover:bg-primary-container active:scale-[0.97]"
            >
              <span>{wc.cta}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <a
              href="/api/auth/google/start"
              className="touch-target flex min-h-[52px] w-full select-none items-center justify-center gap-2.5 rounded-full border border-outline-variant bg-white px-6 py-3 text-sm font-semibold text-on-surface shadow-sm transition-[transform,background-color] duration-150 hover:bg-surface-container-low active:scale-[0.97]"
            >
              <GoogleSignInMark className="h-5 w-5 shrink-0" />
              <span>{wc.googleCta}</span>
            </a>
          )}

          <button
            type="button"
            onClick={handleQuickDemo}
            className="touch-target flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-6 py-2 text-sm font-semibold text-on-surface transition-[transform,background-color] duration-150 hover:bg-surface-container-low active:scale-[0.97]"
          >
            <Zap className="h-4 w-4 text-secondary-container" />
            <span>{wc.demo}</span>
          </button>

          <InstallAppHelper language={language} />

          <p className="pt-1 text-center text-[11px] font-medium text-on-surface-variant">
            {wc.privacy}
          </p>
        </footer>
      </main>
    );
  }

  return (
    <main className="sangini-page-enter flex min-h-svh flex-col justify-between bg-surface">
      {/* Top Brand Header (matches sangini_30s_onboarding) */}
      <header className="flex items-center justify-between gap-2 bg-primary px-4 py-4 text-on-primary">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-on-primary-container bg-white">
            <img
              src={STITCH_MEDIA.onboardingAvatar}
              alt="Sangini companion avatar"
              className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
            />
          </div>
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
                &ldquo;Hey {name.trim().split(" ")[0] || "friend"}! Ready for lunch?&rdquo;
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
                &ldquo;Namaste {name.trim().split(" ")[0] || "Didi"}!&rdquo;
              </p>
            </button>
          </div>
        </section>

        {/* Step 3: Name & Optional City */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-semibold text-on-surface">
            3. Your name &amp; city (optional)
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-on-surface-variant">Name (Optional)</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-on-surface-variant">City (Optional)</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Your city"
                className="min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary"
              />
            </label>
          </div>
          <p className="text-[11px] text-on-surface-variant">
            Food preferences and family members can be added anytime inside Rasoi or Profile.
          </p>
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
