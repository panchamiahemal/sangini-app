"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Play,
  Share2,
  ShoppingBag,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { STITCH_MEDIA } from "@/lib/media";
import { getDefaultRateForLang, speakText } from "@/lib/speech";
import { MODE_CHANGE_EVENT } from "@/lib/persistence";
import {
  MAX_DAILY_REAL_SCANS,
  deleteOrganizerHistoryItem,
  fetchVipStatus,
  getDailyOrganizerUsage,
  getOrganizerHistory,
  saveOrganizerHistoryItem,
  type OrganizerHistoryItem,
} from "@/lib/organizerLimit";
import { openWhatsApp } from "@/lib/whatsapp";
import { BottomNav } from "@/components/BottomNav";
import type { LanguageCode } from "@/types/sangini";

const LIMIT_MESSAGES: Record<LanguageCode, string> = {
  gu: "તમે આજના તમારા ૨ ફ્રી ઓર્ગેનાઈઝર ક્રેડિટ્સ વાપરી લીધા છે. આજનું કામ હવે પૂરું થયું, થોડો આરામ કરો. આવતીકાલે સવારે તમને ફરીથી ૨ નવા ફ્રી ક્રેડિટ્સ મળી જશે, ત્યાં સુધી રાહ જોવા બદલ ખૂબ ખૂબ આભાર.",
  gujlish:
    "Tame aajna tamara 2 free organizer credits vapri lidha che. Aavtikale savare tamne farithi 2 nava free credits mali jashe. Tya sudhi rah jova badal khub khub aabhar.",
  hi: "आपने आज के अपने 2 फ़्री ऑर्गनाइज़र क्रेडिट्स इस्तेमाल कर लिए हैं। आज के लिए इतना काफ़ी है, अब थोड़ा आराम कीजिए। कल सुबह आपको फिर से 2 नए फ़्री क्रेडिट्स मिल जाएंगे, तब तक इंतज़ार करने के लिए बहुत-बहुत धन्यवाद।",
  hinglish:
    "Aapne aaj ke apne 2 free organizer credits use kar liye hain. Kal subah aapko phir se 2 naye free credits mil jayenge. Tab tak wait karne ke liye bahut bahut thank you.",
  mr: "आपने आज के अपने 2 फ़्री ऑर्गनाइज़र क्रेडिट्स इस्तेमाल कर लिए हैं। आज के लिए इतना काफ़ी है, अब थोड़ा आराम कीजिए। कल सुबह आपको फिर से 2 नए फ़्री क्रेडिट्स मिल जाएंगे, तब तक इंतज़ार करने के लिए बहुत-बहुत धन्यवाद।",
  ta: "You have used both of your free organizer credits for today. You have done wonderful work today, please take some rest. Two fresh free credits will be waiting for you tomorrow morning—thank you so much for your patience.",
  en: "You have used both of your free organizer credits for today. You have done wonderful work today, please take some rest. Two fresh free credits will be waiting for you tomorrow morning—thank you so much for your patience.",
};

const RECEIVED_MESSAGES: Record<LanguageCode, string> = {
  gu: "તમારો ફોટો મળી ગયો છે! સંગીની તમારી જગ્યા ગોઠવી રહી છે. 'After' ફોટો તૈયાર થશે એટલે તમને તરત જ નોટિફિકેશન અને Sangini Chat માં જાણ કરવામાં આવશે — ત્યાં સુધી તમે એપમાં બીજું કામ કરી શકો છો.",
  gujlish:
    "Tamaro photo mali gayo che! Sangini tamari jagya gothvi rahi che. 'After' photo taiyar thashe etle tamne tarat j notification ane Sangini Chat ma jaan karvama aavshe — tya sudhi tame app ma biju kaam kari shako cho.",
  hi: "आपकी फ़ोटो मिल गई है! संगीनी आपकी जगह सजा रही है। 'After' फ़ोटो तैयार होते ही आपको नोटिफ़िकेशन और Sangini Chat में बता दिया जाएगा — तब तक आप ऐप में दूसरा काम कर सकती हैं।",
  hinglish:
    "Aapki photo mil gayi hai! Sangini aapki jagah saja rahi hai. 'After' photo taiyar hote hi aapko notification aur Sangini Chat mein bata diya jayega — tab tak aap app mein doosra kaam kar sakti hain.",
  mr: "आपकी फ़ोटो मिल गई है! संगीनी आपकी जगह सजा रही है। 'After' फ़ोटो तैयार होते ही आपको नोटिफ़िकेशन और Sangini Chat में बता दिया जाएगा।",
  ta: "Photo received! Sangini is organizing your space. We will notify you and post in Sangini Chat the moment your After image is ready—feel free to continue using the app.",
  en: "Photo received! Sangini is organizing your space. We will notify you and post in Sangini Chat the moment your After image is ready—feel free to continue using the app.",
};

function cancelSpeech() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

interface SuggestedProduct {
  title: string;
  price: number;
  reason?: string;
}

interface ShelfPreset {
  id: string;
  label: string;
  detectedSpace: string;
  detectedItems: string[];
  beforeSvg: string;
  afterSvg: string;
  steps: string[];
  suggestedProducts: SuggestedProduct[];
}

const PRESETS: ShelfPreset[] = [
  {
    id: "kitchen-shelf",
    label: "Kitchen Counter Makeover",
    detectedSpace: "Kitchen Counter & Spice Shelf",
    detectedItems: [
      "Steel dabbas",
      "Glass masala jars",
      "Oil bottle",
      "Cooking spoons",
    ],
    beforeSvg: STITCH_MEDIA.kitchenBefore,
    afterSvg: STITCH_MEDIA.kitchenAfter,
    steps: [
      "Group daily steel dabbas on the right corner near the stove for one-hand reach.",
      "Stack glass masala jars on a 2-tier steel rack to free up 40 percent granite counter space.",
      "Keep ladles and spoons in one tall ceramic holder beside the sink.",
    ],
    suggestedProducts: [
      {
        title: "2-Tier Steel Spice Rack",
        price: 349,
        reason: "Doubles shelf height for masala jars and small steel dabbas.",
      },
      {
        title: "Transparent Storage Boxes",
        price: 249,
        reason: "See dal, poha, and snacks instantly without opening lids.",
      },
    ],
  },
  {
    id: "under-sink",
    label: "Under-Sink Cabinet",
    detectedSpace: "Under-Sink Cleaning Cabinet",
    detectedItems: [
      "Dishwash liquid bottles",
      "Scrubbers & cloths",
      "Cleaning sprays",
      "Refill pouches",
    ],
    beforeSvg: STITCH_MEDIA.kitchenBefore,
    afterSvg: STITCH_MEDIA.kitchenAfter,
    steps: [
      "Separate dishwash liquids from floor cleaners using two washable plastic baskets.",
      "Hang spare scrubbers and dry cloths on an adhesive inside-door hook.",
      "Keep heavy refill pouches raised off the floor on a slim tray.",
    ],
    suggestedProducts: [
      {
        title: "2-Tier Under-Sink Caddy",
        price: 349,
        reason: "Uses tall space neatly around sink pipes.",
      },
      {
        title: "Adhesive Door Hooks Pack",
        price: 179,
        reason: "Holds kitchen cloths and brushes dry off the cabinet floor.",
      },
    ],
  },
];

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

/** Compress uploaded photo client-side to max 800px width, JPEG 0.7 quality */
function compressImageFile(
  file: File
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read_failed"));
    reader.onload = () => {
      const originalDataUrl =
        typeof reader.result === "string" ? reader.result : "";
      if (!originalDataUrl) {
        reject(new Error("empty_file"));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        const commaIdx = originalDataUrl.indexOf(",");
        resolve({
          dataUrl: originalDataUrl,
          base64:
            commaIdx >= 0
              ? originalDataUrl.slice(commaIdx + 1)
              : originalDataUrl,
          mimeType: file.type || "image/jpeg",
        });
      };
      img.onload = () => {
        const maxWidth = 800;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          const commaIdx = originalDataUrl.indexOf(",");
          resolve({
            dataUrl: originalDataUrl,
            base64:
              commaIdx >= 0
                ? originalDataUrl.slice(commaIdx + 1)
                : originalDataUrl,
            mimeType: file.type || "image/jpeg",
          });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressedUrl = canvas.toDataURL("image/jpeg", 0.7);
        const commaIdx = compressedUrl.indexOf(",");
        resolve({
          dataUrl: compressedUrl,
          base64:
            commaIdx >= 0 ? compressedUrl.slice(commaIdx + 1) : compressedUrl,
          mimeType: "image/jpeg",
        });
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function OrganizerPage() {
  const {
    state,
    storageContext,
    addCoins,
    unlockBadge,
    addChatMessage,
    organizerProcessing,
    startOrganizerBackgroundJob,
  } = useSangini();

  const [selectedPreset, setSelectedPreset] = useState<ShelfPreset>(PRESETS[0]);
  const [activeResult, setActiveResult] = useState<OrganizerHistoryItem | null>(
    null
  );
  const [history, setHistory] = useState<OrganizerHistoryItem[]>([]);
  const [sliderPos, setSliderPos] = useState(50);
  const [viewMode, setViewMode] = useState<"before" | "split" | "after">("split");
  const [afterImgError, setAfterImgError] = useState(false);
  const [showAdModal, setShowAdModal] = useState(false);
  const [adSeconds, setAdSeconds] = useState(15);
  const [scansUsedToday, setScansUsedToday] = useState(0);
  const [isVip, setIsVip] = useState(false);
  const [showWarmLimitCard, setShowWarmLimitCard] = useState(false);
  const [isSpeakingLimit, setIsSpeakingLimit] = useState(false);
  const [isSpeakingSteps, setIsSpeakingSteps] = useState(false);

  const remainingScans = Math.max(0, MAX_DAILY_REAL_SCANS - scansUsedToday);
  const limitReached = !isVip && remainingScans <= 0;
  const warmLimitMessage =
    LIMIT_MESSAGES[state.profile.language] || LIMIT_MESSAGES.en;
  const receivedMessage =
    RECEIVED_MESSAGES[state.profile.language] || RECEIVED_MESSAGES.en;

  useEffect(() => {
    void fetchVipStatus().then((vip) => setIsVip(vip));
    setScansUsedToday(getDailyOrganizerUsage(storageContext).count);
    setHistory(getOrganizerHistory(storageContext));

    const handleDone = (ev: Event) => {
      const custom = ev as CustomEvent<OrganizerHistoryItem>;
      setScansUsedToday(getDailyOrganizerUsage(storageContext).count);
      setHistory(getOrganizerHistory(storageContext));
      if (custom.detail) {
        setAfterImgError(false);
        setActiveResult(custom.detail);
        setViewMode("split");
        setSliderPos(50);
      }
    };

    const handleLimit = () => {
      setScansUsedToday(getDailyOrganizerUsage(storageContext).count);
      setShowWarmLimitCard(true);
    };

    const syncStorage = () => {
      setScansUsedToday(getDailyOrganizerUsage(storageContext).count);
      setHistory(getOrganizerHistory(storageContext));
    };

    window.addEventListener("sangini-organizer-done", handleDone);
    window.addEventListener("sangini-organizer-limit", handleLimit);
    window.addEventListener(MODE_CHANGE_EVENT, syncStorage);
    return () => {
      window.removeEventListener("sangini-organizer-done", handleDone);
      window.removeEventListener("sangini-organizer-limit", handleLimit);
      window.removeEventListener(MODE_CHANGE_EVENT, syncStorage);
      cancelSpeech();
    };
  }, [storageContext]);

  useEffect(() => {
    if (!showAdModal || adSeconds <= 0) return;
    const t = setTimeout(() => setAdSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [showAdModal, adSeconds]);

  const speakWarmLimitMessage = () => {
    setIsSpeakingLimit(true);
    speakText(warmLimitMessage, state.profile.language, {
      rate:
        state.profile.voiceRate ??
        getDefaultRateForLang(state.profile.language),
      voiceName: state.profile.preferredVoiceName,
    });
    setTimeout(
      () => setIsSpeakingLimit(false),
      Math.min(18000, Math.max(4000, warmLimitMessage.length * 80))
    );
  };

  const triggerWarmLimitNotice = () => {
    setShowWarmLimitCard(true);
    if (state.profile.autoSpeak) {
      speakWarmLimitMessage();
    }
  };

  const runSampleDemo = (preset: ShelfPreset) => {
    setSelectedPreset(preset);
    setShowWarmLimitCard(false);
    setAfterImgError(false);
    const item: OrganizerHistoryItem = {
      id: `demo-${Date.now()}`,
      createdAt: new Date().toISOString(),
      beforeImage: preset.beforeSvg,
      afterImage: preset.afterSvg,
      detectedSpace: preset.detectedSpace,
      detectedItems: preset.detectedItems,
      steps: preset.steps,
      suggestedProducts: preset.suggestedProducts,
      isRealAi: false,
      imageSource: "sample",
    };
    const nextHistory = saveOrganizerHistoryItem(storageContext, item);
    setHistory(nextHistory);
    setActiveResult(item);
    setViewMode("split");
    setSliderPos(50);
    addCoins(25);
    unlockBadge("Super Organizer");
    addChatMessage({
      sender: "sangini",
      kind: "organizer_result",
      text: `${preset.detectedSpace} makeover ready. +25 Organizer Coins Earned.`,
      organizerResult: {
        detectedSpace: preset.detectedSpace,
        beforeThumb: item.beforeImage,
        afterThumb: item.afterImage,
        steps: item.steps.slice(0, 3),
        coinsEarned: 25,
        isRealAi: false,
      },
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const vipActive = await fetchVipStatus();
    setIsVip(vipActive);
    const latestUsage = getDailyOrganizerUsage(storageContext);
    setScansUsedToday(latestUsage.count);
    if (!vipActive && latestUsage.count >= MAX_DAILY_REAL_SCANS) {
      triggerWarmLimitNotice();
      return;
    }

    let compressed: { dataUrl: string; base64: string; mimeType: string };
    try {
      compressed = await compressImageFile(file);
    } catch {
      runSampleDemo(selectedPreset);
      return;
    }

    setShowWarmLimitCard(false);
    setActiveResult(null);

    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      Notification.requestPermission().catch(() => undefined);
    }

    // Fire-and-forget inside global SanginiProvider so user can keep using the app
    void startOrganizerBackgroundJob({
      dataUrl: compressed.dataUrl,
      base64: compressed.base64,
      mimeType: compressed.mimeType,
      fallbackSpace: selectedPreset.detectedSpace,
      fallbackItems: selectedPreset.detectedItems,
      fallbackSteps: selectedPreset.steps,
      fallbackProducts: selectedPreset.suggestedProducts,
      fallbackAfterSvg: selectedPreset.afterSvg,
    });
  };

  const lang = state.profile.language;
  const isGu = lang === "gu";
  const isGujlish = lang === "gujlish";
  const isHi = lang === "hi";
  const isHinglish = lang === "hinglish";
  const ui = {
    spottedTitle: isGu
      ? "સંગીનીને તમારા ફોટામાં શું દેખાયું"
      : isGujlish
      ? "Sangini ne tamara photo ma shu dekhayu"
      : isHi
      ? "संगीनी को आपकी फ़ोटो में क्या दिखा"
      : isHinglish
      ? "Sangini ko aapki photo mein kya dikha"
      : "What Sangini Spotted in Your Photo",
    stepsTitle: isGu
      ? "ગોઠવવાના ૩ સરળ ઉપાયો"
      : isGujlish
      ? "Gothvavana 3 saral upayo"
      : isHi
      ? "सजाने के 3 आसान कदम"
      : isHinglish
      ? "Sajane ke 3 aasan steps"
      : "3 Practical Organizing Steps",
    productsTitle: isGu
      ? "ઉપયોગી ઓર્ગેનાઈઝર સૂચનો"
      : isGujlish
      ? "Upyogi Organizer suchano"
      : isHi
      ? "उपयोगी ऑर्गनाइज़र सुझाव"
      : isHinglish
      ? "Budget-Friendly Organizers"
      : "Suggested Indian Organizers",
    listen: isGu ? "સાંભળો" : isHi ? "सुनें" : "Listen",
    stop: isGu ? "બંધ કરો" : isHi ? "रुकें" : "Stop",
    itemsPrefix: isGu
      ? "દેખાયેલી વસ્તુઓ: "
      : isGujlish
      ? "Dekhayeli vastu: "
      : isHi
      ? "दिखी चीज़ें: "
      : isHinglish
      ? "Dikhi cheezein: "
      : "Items spotted: ",
    stepPrefix: isGu
      ? "ઉપાય "
      : isHi
      ? "कदम "
      : "Step ",
  };

  const handleListenSteps = () => {
    if (!activeResult) return;
    if (isSpeakingSteps) {
      cancelSpeech();
      setIsSpeakingSteps(false);
      return;
    }
    const itemsPart =
      activeResult.detectedItems.length > 0
        ? `${ui.itemsPrefix}${activeResult.detectedItems.join(", ")}. `
        : "";
    const stepsPart = activeResult.steps
      .map((step, idx) => `${ui.stepPrefix}${idx + 1}: ${step}`)
      .join(" ");
    const spoken = `${activeResult.detectedSpace}. ${itemsPart}${stepsPart}`;
    setIsSpeakingSteps(true);
    speakText(spoken, state.profile.language, {
      rate:
        state.profile.voiceRate ??
        getDefaultRateForLang(state.profile.language),
      voiceName: state.profile.preferredVoiceName,
    });
    setTimeout(
      () => setIsSpeakingSteps(false),
      Math.min(20000, Math.max(4000, spoken.length * 80))
    );
  };

  const beforeImage = activeResult?.beforeImage || selectedPreset.beforeSvg;
  const afterImage =
    !afterImgError && activeResult?.afterImage
      ? activeResult.afterImage
      : selectedPreset.afterSvg;
  const hasRealAfterImage = Boolean(
    !afterImgError &&
      activeResult?.isRealAi &&
      activeResult.afterImage &&
      activeResult.afterImage.startsWith("data:image/")
  );

  const handleSaveAfterPhoto = () => {
    const link = document.createElement("a");
    link.href = afterImage;
    link.download = "sangini-organized-space.png";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadHistoryImage = (item: OrganizerHistoryItem) => {
    const link = document.createElement("a");
    link.href = item.afterImage;
    link.download = `sangini-${item.detectedSpace.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "organized"}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShareHistoryOnWhatsApp = async (item: OrganizerHistoryItem) => {
    const shareText = `Look at my organized ${item.detectedSpace} makeover from Sangini!\n\nSteps:\n${item.steps
      .map((s, i) => `${i + 1}. ${s}`)
      .join("\n")}\n\nTry Sangini free: https://sangini-app.vercel.app/organizer`;

    try {
      if (
        typeof navigator !== "undefined" &&
        "share" in navigator &&
        item.afterImage.startsWith("data:image/")
      ) {
        const res = await fetch(item.afterImage);
        const blob = await res.blob();
        const ext = blob.type.includes("png") ? "png" : "jpg";
        const file = new File([blob], `sangini-after.${ext}`, { type: blob.type });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `Sangini Makeover: ${item.detectedSpace}`,
            text: shareText,
            files: [file],
          });
          return;
        }
      }
    } catch {
      // User cancelled or file share unsupported — fall back to WhatsApp text link
    }
    openWhatsApp(shareText);
  };

  const handleDeleteHistoryItem = (id: string) => {
    const next = deleteOrganizerHistoryItem(storageContext, id);
    setHistory(next);
    if (activeResult?.id === id) {
      setActiveResult(null);
    }
  };

  const loadHistoryCard = (item: OrganizerHistoryItem) => {
    cancelSpeech();
    setIsSpeakingSteps(false);
    setAfterImgError(false);
    setActiveResult(item);
    setViewMode("split");
    setSliderPos(50);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div className="flex min-h-svh flex-col bg-background">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center gap-2.5 bg-primary px-4 py-3 text-on-primary shadow-md">
        <Link
          href="/chat"
          aria-label="Back to Sangini Chat"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-container"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="font-heading text-lg leading-tight">
            AI Room Organizer
          </h1>
          <p className="text-[11px] text-on-primary-container">
            Real AI Vision • Max 2 Free Scans Daily
          </p>
        </div>
      </header>

      <main className="sangini-page-enter flex-1 space-y-4 p-4 pb-28">
        {/* Daily Limit / VIP Status Badge */}
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold shadow-card ${
            isVip
              ? "border-primary/30 bg-primary text-white"
              : limitReached
              ? "border-secondary/30 bg-saffron-soft text-secondary"
              : "border-primary/25 bg-mint-soft text-primary"
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {limitReached ? (
              <Clock className="h-4 w-4 shrink-0" />
            ) : (
              <Sparkles className="h-4 w-4 shrink-0" />
            )}
            {isVip
              ? "VIP Unlimited Scans Active"
              : limitReached
              ? "Daily Limit Reached (0 of 2 left) — Resets Tomorrow"
              : `Free AI Scans Today: ${remainingScans} of ${MAX_DAILY_REAL_SCANS} left`}
          </span>
        </div>

        {/* Non-Blocking Background Processing Banner */}
        {organizerProcessing && (
          <section className="rounded-2xl border border-primary/25 bg-mint-soft p-4 shadow-card">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-primary bg-white">
                <img
                  src={STITCH_MEDIA.sanginiAvatar}
                  alt="Sangini"
                  className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-primary">
                  Sangini is organizing in the background
                </p>
                <p className="mt-1 text-xs leading-relaxed text-on-surface">
                  {receivedMessage}
                </p>
                <Link
                  href="/chat"
                  className="mt-2.5 inline-flex min-h-[34px] items-center rounded-full bg-primary px-3.5 text-[11px] font-semibold text-white"
                >
                  Continue in Sangini Chat
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Warm Limit Reached Card */}
        {showWarmLimitCard && !isVip && (
          <section className="rounded-2xl border border-outline-variant bg-saffron-soft p-4 shadow-card">
            <div className="flex items-start gap-3">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border-2 border-white bg-white shadow-sm">
                <img
                  src={STITCH_MEDIA.sanginiAvatar}
                  alt="Sangini"
                  className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-secondary">Sangini</p>
                <p className="mt-1 text-sm leading-relaxed text-on-surface">
                  {warmLimitMessage}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (isSpeakingLimit) {
                      cancelSpeech();
                      setIsSpeakingLimit(false);
                    } else {
                      speakWarmLimitMessage();
                    }
                  }}
                  className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-semibold text-secondary shadow-sm"
                >
                  {isSpeakingLimit ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      Stop
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      Listen
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Main Viewer When a Makeover Is Selected / Ready */}
        {activeResult && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-container-lowest px-3.5 py-2.5 shadow-card">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                <Sparkles className="h-4 w-4 text-secondary" />
                {hasRealAfterImage
                  ? `Real AI Makeover (${activeResult.imageSource === "gemini-image" ? "Gemini" : "Flux"})`
                  : activeResult.isRealAi
                  ? "Organized Layout Preview"
                  : "Sample Demo Plan"}
              </span>
              <button
                type="button"
                onClick={() => {
                  cancelSpeech();
                  setIsSpeakingSteps(false);
                  setActiveResult(null);
                }}
                className="text-[11px] font-semibold text-on-surface-variant underline"
              >
                New Photo
              </button>
            </div>

            <section className="overflow-hidden rounded-2xl bg-surface-container-lowest shadow-card">
              <div className="grid grid-cols-3 gap-1.5 bg-background p-2">
                {(
                  [
                    { key: "before", label: "Before" },
                    { key: "split", label: "Split Slider" },
                    { key: "after", label: "After Full View" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() => setViewMode(mode.key)}
                    className={`min-h-[34px] rounded-xl text-[11px] font-semibold transition ${
                      viewMode === mode.key
                        ? "bg-primary text-white shadow-sm"
                        : "bg-white text-on-surface-variant"
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="relative h-64 w-full select-none overflow-hidden bg-surface-container-low">
                <img
                  src={afterImage}
                  alt="After organized"
                  onError={() => setAfterImgError(true)}
                  className={`absolute inset-0 h-full w-full object-cover ${
                    viewMode === "before" ? "hidden" : "block"
                  }`}
                />
                <div
                  className={`absolute inset-0 overflow-hidden ${
                    viewMode === "after" ? "hidden" : "block"
                  }`}
                  style={
                    viewMode === "split"
                      ? { clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }
                      : undefined
                  }
                >
                  <img
                    src={beforeImage}
                    alt="Before cluttered"
                    className="h-full w-full object-cover"
                  />
                </div>
                {viewMode === "split" && (
                  <div
                    className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-white shadow"
                    style={{ left: `${sliderPos}%` }}
                  >
                    <span className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-xs font-bold text-white shadow-md">
                      ⇄
                    </span>
                  </div>
                )}
                {viewMode !== "after" && (
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                    BEFORE
                  </span>
                )}
                {viewMode !== "before" && (
                  <span className="absolute right-2.5 top-2.5 rounded-full bg-primary/90 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                    {hasRealAfterImage ? "AFTER (AI)" : "AFTER"}
                  </span>
                )}
              </div>

              <div className="space-y-2.5 px-4 py-3">
                {viewMode === "split" && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-on-surface-variant">
                      Drag slider to compare Before vs After
                    </label>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={sliderPos}
                      onChange={(e) => setSliderPos(Number(e.target.value))}
                      className="w-full accent-primary"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleSaveAfterPhoto}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-full border border-primary/25 bg-mint-soft px-4 text-xs font-semibold text-primary transition active:scale-[0.98]"
                >
                  <Download className="h-4 w-4" />
                  Download After Photo (ફોટો સેવ કરો)
                </button>
              </div>
            </section>

            {/* What Sangini Spotted */}
            {activeResult.detectedItems.length > 0 && (
              <section className="rounded-2xl border border-primary/20 bg-mint-soft/60 p-4 shadow-card">
                <div className="flex items-start gap-3">
                  <img
                    src={activeResult.beforeImage}
                    alt="Uploaded space"
                    className="h-14 w-14 shrink-0 rounded-xl object-cover shadow-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                      <Eye className="h-4 w-4 shrink-0" />
                      <span>{ui.spottedTitle}</span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-on-surface">
                      {activeResult.detectedSpace}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {activeResult.detectedItems.map((item, idx) => (
                    <span
                      key={`${item}-${idx}`}
                      className="rounded-full border border-primary/20 bg-white px-2.5 py-1 text-xs font-medium text-on-surface"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* 3 Custom Steps */}
            <section className="rounded-2xl bg-surface-container-lowest p-4 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-base text-on-surface">
                  {ui.stepsTitle}
                </h3>
                <button
                  type="button"
                  onClick={handleListenSteps}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-mint-soft px-3 text-xs font-semibold text-primary"
                >
                  {isSpeakingSteps ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      {ui.stop}
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      {ui.listen}
                    </>
                  )}
                </button>
              </div>
              <ul className="mt-3 space-y-2.5">
                {activeResult.steps.map((step, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2.5 text-sm text-on-surface"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint-soft text-xs font-bold text-primary">
                      {i + 1}
                    </span>
                    <span className="leading-snug">{step}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Suggested Products */}
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-on-surface">
                {ui.productsTitle}
              </h3>
              {activeResult.suggestedProducts.map((product, idx) => (
                <div
                  key={`${product.title}-${idx}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-secondary/30 bg-saffron-soft p-3.5 shadow-card"
                >
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-white">
                      Smart Pick
                    </span>
                    <h4 className="mt-1 font-heading text-sm text-on-surface">
                      {product.title}
                    </h4>
                    {product.reason && (
                      <p className="mt-0.5 text-[11px] leading-snug text-on-surface-variant">
                        {product.reason}
                      </p>
                    )}
                    <p className="mt-1 font-mono text-sm font-bold text-secondary tabular-nums">
                      ₹{product.price}
                    </p>
                  </div>
                  <a
                    href={`https://www.amazon.in/s?k=${encodeURIComponent(
                      product.title
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full bg-secondary px-3.5 text-xs font-semibold text-white shadow-sm"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Get ₹{product.price}
                  </a>
                </div>
              ))}
            </section>
          </div>
        )}

        {/* Upload Button */}
        {!activeResult && (
          <>
            {limitReached ? (
              <button
                type="button"
                onClick={triggerWarmLimitNotice}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-secondary/40 bg-saffron-soft/60 p-6 text-center transition active:scale-[0.99]"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-secondary shadow-sm">
                  <Clock className="h-6 w-6" />
                </div>
                <span className="text-sm font-semibold text-secondary">
                  Snap or Upload Shelf Photo (0 of 2 left)
                </span>
                <span className="text-xs text-on-surface-variant">
                  Tap to hear a note from Sangini, revisit your history below, or try a sample demo.
                </span>
              </button>
            ) : (
              <label className="touch-target flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary/40 bg-surface-container-lowest p-6 text-center shadow-card transition active:scale-[0.99]">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-mint-soft text-primary">
                  <Camera className="h-6 w-6" />
                </div>
                <span className="text-sm font-semibold text-primary">
                  Snap or Upload Shelf Photo
                </span>
                <span className="text-xs text-on-surface-variant">
                  {isVip
                    ? "Auto-compressed • Non-blocking background AI (VIP Unlimited)"
                    : `Auto-compressed • ${remainingScans} of ${MAX_DAILY_REAL_SCANS} left today`}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            )}
          </>
        )}

        {/* Historical Organized Tasks Gallery */}
        {history.length > 0 && (
          <section className="space-y-2.5 pt-1">
            <h3 className="text-sm font-semibold text-on-surface">
              મારા ગોઠવેલા રૂમ / My Organized Spaces History ({history.length})
            </h3>
            <div className="grid grid-cols-1 gap-2.5">
              {history.map((item) => (
                <article
                  key={item.id}
                  className="overflow-hidden rounded-2xl border border-primary/25 bg-surface-container-lowest shadow-card"
                >
                  <button
                    type="button"
                    onClick={() => loadHistoryCard(item)}
                    className="block w-full text-left transition active:opacity-90"
                  >
                    <div className="grid h-32 grid-cols-2 gap-0.5 bg-background">
                      <img
                        src={item.beforeImage}
                        alt="Before"
                        className="h-full w-full object-cover"
                      />
                      <img
                        src={item.afterImage}
                        alt="After"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-on-surface">
                          {item.detectedSpace}
                        </p>
                        <p className="text-[11px] text-on-surface-variant">
                          {formatDateTime(item.createdAt)}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-mint-soft px-2.5 py-1 text-[11px] font-semibold text-primary">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Completed
                      </span>
                    </div>
                  </button>

                  <div className="grid grid-cols-3 gap-1.5 border-t border-outline-variant/50 bg-background/60 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadHistoryImage(item)}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-white px-2 text-[11px] font-semibold text-primary shadow-sm"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShareHistoryOnWhatsApp(item)}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-mint-soft px-2 text-[11px] font-semibold text-primary"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteHistoryItem(item.id)}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-error-container/40 px-2 text-[11px] font-semibold text-error"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Sample Simulation Cards */}
        <section className="space-y-2.5 pt-1">
          <h3 className="text-sm font-semibold text-on-surface">
            Or test a built-in sample shelf demo:
          </h3>
          <div className="grid grid-cols-1 gap-2.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => runSampleDemo(preset)}
                className="overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-lowest text-left shadow-card transition active:scale-[0.98]"
              >
                <img
                  src={preset.beforeSvg}
                  alt={preset.label}
                  className="h-36 w-full object-cover"
                />
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-sm font-semibold text-on-surface">
                    {preset.label}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white">
                    <Sparkles className="h-3.5 w-3.5" />
                    Demo
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {activeResult && (
          <button
            type="button"
            onClick={() => {
              setAdSeconds(15);
              setShowAdModal(true);
            }}
            className="touch-target flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-white shadow-float"
          >
            <Play className="h-4 w-4" />
            Scan Another Space
          </button>
        )}
      </main>

      {showAdModal && (
        <div className="sangini-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="sangini-modal-enter w-full max-w-[360px] rounded-2xl bg-surface-container-lowest p-5 text-center shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-full bg-saffron-soft px-2.5 py-0.5 text-[11px] font-semibold text-secondary">
                Demo Sponsor Ad
              </span>
              <button
                type="button"
                onClick={() => setShowAdModal(false)}
                className="text-on-surface-variant"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-xl bg-gradient-to-br from-primary to-primary-container p-6 text-white">
              <ShoppingBag className="mx-auto h-9 w-9 text-mint-soft" />
              <h3 className="mt-2 font-heading text-lg">
                FreshHome Steel Containers
              </h3>
              <p className="mt-1 text-xs text-on-primary-container">
                Keeps pulses and spices fresh for months. Zero plastic.
              </p>
            </div>
            <p className="mt-3 text-sm font-semibold text-on-surface">
              {adSeconds > 0
                ? `Continuing in ${adSeconds}s...`
                : "Ready to organize another space."}
            </p>
            <button
              type="button"
              onClick={() => {
                setShowAdModal(false);
                setActiveResult(null);
              }}
              className="touch-target mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-primary text-sm font-semibold text-white"
            >
              <CheckCircle2 className="h-4 w-4" />
              {adSeconds > 0 ? "Skip Demo Ad & Continue" : "Continue"}
            </button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
