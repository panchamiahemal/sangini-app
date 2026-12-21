"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  Play,
  ShoppingBag,
  Sparkles,
  Square,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { STITCH_MEDIA } from "@/lib/media";
import { getDefaultRateForLang, speakText } from "@/lib/speech";
import {
  MAX_DAILY_REAL_SCANS,
  getDailyOrganizerUsage,
  getSavedTodayScans,
  getStoredVipCode,
  incrementDailyOrganizerUsage,
  isVipUnlimited,
  markDailyLimitReached,
  saveTodayOrganizerScan,
  type SavedOrganizerScan,
} from "@/lib/organizerLimit";
import { BottomNav } from "@/components/BottomNav";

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

interface OrganizeResult {
  isRealAi: boolean;
  detectedSpace: string;
  detectedItems: string[];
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
  const { state, addCoins } = useSangini();
  const [selectedPreset, setSelectedPreset] = useState<ShelfPreset>(PRESETS[0]);
  const [uploadedBefore, setUploadedBefore] = useState<string | null>(null);
  const [stage, setStage] = useState<"pick" | "scanning" | "result">("pick");
  const [isRealAiScanning, setIsRealAiScanning] = useState(false);
  const [result, setResult] = useState<OrganizeResult | null>(null);
  const [sliderPos, setSliderPos] = useState(50);
  const [showAdModal, setShowAdModal] = useState(false);
  const [adSeconds, setAdSeconds] = useState(15);
  const [scansUsedToday, setScansUsedToday] = useState(0);
  const [todayScans, setTodayScans] = useState<SavedOrganizerScan[]>([]);
  const [isVip, setIsVip] = useState(false);
  const [serverLimitMessage, setServerLimitMessage] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const remainingScans = Math.max(0, MAX_DAILY_REAL_SCANS - scansUsedToday);
  const limitReached = !isVip && remainingScans <= 0;

  useEffect(() => {
    setIsVip(isVipUnlimited());
    setScansUsedToday(getDailyOrganizerUsage().count);
    setTodayScans(getSavedTodayScans());
    return () => {
      cancelSpeech();
    };
  }, []);

  useEffect(() => {
    if (!showAdModal) return;
    if (adSeconds <= 0) return;
    const t = setTimeout(() => setAdSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [showAdModal, adSeconds]);

  const runSimulatedOrganize = (
    preset: ShelfPreset,
    customImg?: string | null
  ) => {
    setIsRealAiScanning(false);
    if (customImg !== undefined) {
      setUploadedBefore(customImg);
    }
    setStage("scanning");
    setTimeout(() => {
      setResult({
        isRealAi: false,
        detectedSpace: preset.detectedSpace,
        detectedItems: preset.detectedItems,
        steps: preset.steps,
        suggestedProducts: preset.suggestedProducts,
      });
      setStage("result");
      setSliderPos(50);
      addCoins(10);
    }, 1800);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    // Strict daily 2-scan limit check before sending any real AI request (VIP bypasses)
    const vipActive = isVipUnlimited();
    setIsVip(vipActive);
    const latestUsage = getDailyOrganizerUsage();
    setScansUsedToday(latestUsage.count);
    if (!vipActive && latestUsage.count >= MAX_DAILY_REAL_SCANS) {
      return;
    }

    let compressed: { dataUrl: string; base64: string; mimeType: string };
    try {
      compressed = await compressImageFile(file);
    } catch {
      runSimulatedOrganize(selectedPreset, null);
      return;
    }

    setServerLimitMessage(null);
    setUploadedBefore(compressed.dataUrl);
    setIsRealAiScanning(true);
    setStage("scanning");

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      const vipCode = getStoredVipCode();
      if (vipActive && vipCode) {
        headers["x-sangini-vip"] = vipCode;
      }

      const response = await fetch("/api/organize", {
        method: "POST",
        headers,
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
          language: state.profile.language,
        }),
      });

      if (response.status === 429) {
        const limitData = await response.json().catch(() => null);
        if (!vipActive) {
          const synced = markDailyLimitReached();
          setScansUsedToday(synced.count);
        }
        setServerLimitMessage(
          limitData?.message ||
            "Daily 2-scan limit reached for this device. Resets tomorrow."
        );
        setIsRealAiScanning(false);
        setStage("pick");
        return;
      }

      if (!response.ok) {
        throw new Error("api_failed");
      }

      const data = await response.json();

      if (
        data &&
        data.fallback === false &&
        Array.isArray(data.steps) &&
        data.steps.length > 0
      ) {
        if (!vipActive) {
          const updatedUsage = incrementDailyOrganizerUsage();
          setScansUsedToday(updatedUsage.count);
        }

        const resolvedProducts: SuggestedProduct[] =
          Array.isArray(data.suggestedProducts) &&
          data.suggestedProducts.length > 0
            ? data.suggestedProducts.slice(0, 2)
            : selectedPreset.suggestedProducts;

        const savedScan: SavedOrganizerScan = {
          id: `scan-${Date.now()}`,
          createdAt: new Date().toISOString(),
          photoDataUrl: compressed.dataUrl,
          detectedSpace: data.detectedSpace || "Your Uploaded Space",
          detectedItems: Array.isArray(data.detectedItems)
            ? data.detectedItems
            : [],
          steps: data.steps.slice(0, 3),
          suggestedProducts: resolvedProducts,
        };
        setTodayScans(saveTodayOrganizerScan(savedScan));

        setResult({
          isRealAi: true,
          detectedSpace: savedScan.detectedSpace,
          detectedItems: savedScan.detectedItems,
          steps: savedScan.steps,
          suggestedProducts: savedScan.suggestedProducts,
        });
        setStage("result");
        setSliderPos(50);
        addCoins(10);
        return;
      }
    } catch {
      // Seamless fallback below without incrementing count or showing error
    }

    setResult({
      isRealAi: false,
      detectedSpace: selectedPreset.detectedSpace,
      detectedItems: selectedPreset.detectedItems,
      steps: selectedPreset.steps,
      suggestedProducts: selectedPreset.suggestedProducts,
    });
    setStage("result");
    setSliderPos(50);
    addCoins(10);
  };

  const viewSavedScan = (scan: SavedOrganizerScan) => {
    cancelSpeech();
    setIsSpeaking(false);
    setUploadedBefore(scan.photoDataUrl);
    setResult({
      isRealAi: true,
      detectedSpace: scan.detectedSpace,
      detectedItems: scan.detectedItems,
      steps: scan.steps,
      suggestedProducts: scan.suggestedProducts,
    });
    setSliderPos(50);
    setStage("result");
  };

  const handleListenSteps = () => {
    if (!result) return;
    if (isSpeaking) {
      cancelSpeech();
      setIsSpeaking(false);
      return;
    }
    const itemsPart =
      result.detectedItems.length > 0
        ? `Items spotted: ${result.detectedItems.join(", ")}. `
        : "";
    const stepsPart = result.steps
      .map((step, idx) => `Step ${idx + 1}: ${step}`)
      .join(" ");
    const spoken = `${result.detectedSpace}. ${itemsPart}${stepsPart}`;
    setIsSpeaking(true);
    speakText(spoken, state.profile.language, {
      rate:
        state.profile.voiceRate ??
        getDefaultRateForLang(state.profile.language),
      voiceName: state.profile.preferredVoiceName,
    });
    setTimeout(
      () => setIsSpeaking(false),
      Math.min(20000, Math.max(4000, spoken.length * 80))
    );
  };

  const backToPick = () => {
    cancelSpeech();
    setIsSpeaking(false);
    setUploadedBefore(null);
    setResult(null);
    setStage("pick");
  };

  const openAdUnlock = () => {
    cancelSpeech();
    setIsSpeaking(false);
    setAdSeconds(15);
    setShowAdModal(true);
  };

  const finishAdAndReset = () => {
    setShowAdModal(false);
    backToPick();
  };

  const beforeImage = uploadedBefore || selectedPreset.beforeSvg;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Header */}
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
            AI Room Organizer
          </h1>
          <p className="text-[11px] text-on-primary-container">
            Real AI Vision • Max 2 Free Scans Daily
          </p>
        </div>
      </header>

      <main className="flex-1 space-y-4 p-4 pb-28">
        {/* Clear Daily Limit / VIP Status Badge */}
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

        {serverLimitMessage && !isVip && (
          <div className="rounded-xl border border-secondary/30 bg-saffron-soft px-3.5 py-2 text-xs font-medium text-secondary">
            {serverLimitMessage}
          </div>
        )}

        {stage === "pick" && (
          <>
            <section className="rounded-2xl bg-saffron-soft p-4">
              <div className="flex items-center gap-2 text-secondary">
                <Wand2 className="h-5 w-5" />
                <h2 className="font-heading text-base">
                  Tidy any kitchen shelf or room corner
                </h2>
              </div>
              <p className="mt-1 text-xs text-on-surface-variant">
                Snap or upload a real photo of a cluttered corner so Sangini can spot your actual items and give 3 tailored steps in your language. Or tap a sample shelf below.
              </p>
            </section>

            {/* Camera / Upload Control (strictly disabled when 2/2 used) */}
            {limitReached ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-secondary/40 bg-saffron-soft/60 p-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-secondary shadow-sm">
                  <Clock className="h-6 w-6" />
                </div>
                <span className="text-sm font-semibold text-secondary">
                  Daily Real AI Photo Limit Reached
                </span>
                <span className="text-xs text-on-surface-variant">
                  You have used both free AI scans for today. View your saved scan results below, or test a sample shelf demo.
                </span>
              </div>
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
                    ? "Auto-compressed for fast upload (VIP Unlimited)"
                    : `Auto-compressed for fast upload (${remainingScans} of ${MAX_DAILY_REAL_SCANS} left today)`}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            )}

            {/* Today's Saved Real AI Scan Results */}
            {todayScans.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-on-surface">
                  Today&apos;s Saved AI Scans ({todayScans.length})
                </h3>
                <div className="space-y-2">
                  {todayScans.map((scan) => (
                    <button
                      key={scan.id}
                      type="button"
                      onClick={() => viewSavedScan(scan)}
                      className="flex w-full items-center gap-3 rounded-2xl border border-primary/20 bg-surface-container-lowest p-2.5 text-left shadow-card transition active:scale-[0.99]"
                    >
                      <img
                        src={scan.photoDataUrl}
                        alt={scan.detectedSpace}
                        className="h-14 w-14 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-on-surface">
                          {scan.detectedSpace}
                        </p>
                        <p className="truncate text-xs text-on-surface-variant">
                          {scan.detectedItems.slice(0, 3).join(", ")}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-mint-soft px-2.5 py-1 text-[11px] font-semibold text-primary">
                        View
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-on-surface">
                Or test a built-in sample shelf demo:
              </h3>
              <div className="grid grid-cols-1 gap-2.5">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset);
                      runSimulatedOrganize(preset, null);
                    }}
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
          </>
        )}

        {stage === "scanning" && (
          <div className="flex flex-col items-center justify-center rounded-2xl bg-surface-container-lowest px-6 py-14 text-center shadow-card">
            {uploadedBefore && (
              <img
                src={uploadedBefore}
                alt="Analyzing uploaded photo"
                className="mb-5 h-32 w-full max-w-[260px] rounded-xl object-cover opacity-85 shadow-sm"
              />
            )}
            <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-mint-soft text-primary">
              <Wand2 className="h-9 w-9 animate-bounce" />
              <span className="absolute inset-0 animate-ping rounded-full border-2 border-primary/30" />
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              {isRealAiScanning
                ? "Real AI Analyzing Your Photo..."
                : "Sangini AI Organizing..."}
            </span>
            <p className="mt-2 text-xs text-on-surface-variant">
              {isRealAiScanning
                ? "Spotting your actual items and preparing 3 custom budget-friendly steps..."
                : "Preparing a practical layout and affordable storage tips..."}
            </p>
          </div>
        )}

        {stage === "result" && result && (
          <>
            {/* Status Badge */}
            <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-container-lowest px-3.5 py-2.5 shadow-card">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                {result.isRealAi ? (
                  <>
                    <Sparkles className="h-4 w-4 text-secondary" />
                    Real AI Vision Analysis Complete
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4 text-primary" />
                    Sample Demo Plan
                  </>
                )}
              </span>
              <span className="rounded-full bg-mint-soft px-2 py-0.5 text-[10px] font-semibold text-primary">
                +10 Coins
              </span>
            </div>

            {/* Interactive Before/After Slider */}
            <section className="overflow-hidden rounded-2xl bg-surface-container-lowest shadow-card">
              <div className="relative h-56 w-full select-none overflow-hidden">
                <img
                  src={selectedPreset.afterSvg}
                  alt="After organized"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ width: `${sliderPos}%` }}
                >
                  <img
                    src={beforeImage}
                    alt="Before cluttered"
                    className="h-56 w-[388px] max-w-none object-cover"
                  />
                </div>
                <div
                  className="absolute bottom-0 top-0 w-0.5 bg-white shadow"
                  style={{ left: `${sliderPos}%` }}
                >
                  <span className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-xs font-bold text-white shadow-md">
                    ↔
                  </span>
                </div>
                <span className="absolute left-2.5 top-2.5 rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  BEFORE
                </span>
                <span className="absolute right-2.5 top-2.5 rounded-full bg-primary/90 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                  AFTER
                </span>
              </div>

              <div className="px-4 py-3">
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
            </section>

            {/* What Sangini Spotted in Your Photo */}
            {result.detectedItems.length > 0 && (
              <section className="rounded-2xl border border-primary/20 bg-mint-soft/60 p-4 shadow-card">
                <div className="flex items-start gap-3">
                  {uploadedBefore && (
                    <img
                      src={uploadedBefore}
                      alt="Your uploaded space"
                      className="h-16 w-16 shrink-0 rounded-xl object-cover shadow-sm"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                      <Eye className="h-4 w-4 shrink-0" />
                      <span>What Sangini Spotted in Your Photo</span>
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-on-surface">
                      {result.detectedSpace}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {result.detectedItems.map((item, idx) => (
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

            {/* 3 Custom Organizing Steps with Emoji-Free Listen Button */}
            <section className="rounded-2xl bg-surface-container-lowest p-4 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-base text-on-surface">
                  3 Practical Organizing Steps
                </h3>
                <button
                  type="button"
                  onClick={handleListenSteps}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-mint-soft px-3 text-xs font-semibold text-primary transition active:scale-95"
                >
                  {isSpeaking ? (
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
              <ul className="mt-3 space-y-2.5">
                {result.steps.map((step, i) => (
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

            {/* Suggested Indian Organizer Cards */}
            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-on-surface">
                Suggested Indian Organizers
              </h3>
              {result.suggestedProducts.map((product, idx) => (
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
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full bg-secondary px-3.5 text-xs font-semibold text-white shadow-sm transition active:scale-95"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    Get ₹{product.price}
                  </a>
                </div>
              ))}
            </section>

            <button
              type="button"
              onClick={limitReached ? backToPick : openAdUnlock}
              className="touch-target flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-white shadow-float transition active:scale-[0.98]"
            >
              <Play className="h-4 w-4" />
              {limitReached
                ? "Back to Organizer Home"
                : "Scan Another Space"}
            </button>
          </>
        )}
      </main>

      {/* Demo 15s Ad Modal */}
      {showAdModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div className="w-full max-w-[360px] rounded-2xl bg-surface-container-lowest p-5 text-center shadow-2xl">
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
              onClick={finishAdAndReset}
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
