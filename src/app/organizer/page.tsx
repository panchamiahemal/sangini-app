"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Play,
  ShoppingBag,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { STITCH_MEDIA } from "@/lib/media";
import { BottomNav } from "@/components/BottomNav";

interface ShelfPreset {
  id: string;
  label: string;
  beforeSvg: string;
  afterSvg: string;
  steps: string[];
  productTitle: string;
  productPrice: number;
}

function makeShelfSvg(mode: "before" | "after", title: string): string {
  const isBefore = mode === "before";
  const svg = isBefore
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">
        <rect width="600" height="400" fill="#E8D8C8"/>
        <rect x="0" y="185" width="600" height="16" fill="#8C6239"/>
        <rect x="0" y="340" width="600" height="18" fill="#8C6239"/>
        <text x="30" y="42" font-family="sans-serif" font-size="22" font-weight="700" fill="#662B00">BEFORE: ${title}</text>
        <rect x="45" y="110" width="75" height="75" rx="8" fill="#C97B63" transform="rotate(-11 82 147)"/>
        <rect x="135" y="135" width="90" height="52" rx="10" fill="#D9A05B" transform="rotate(8 180 161)"/>
        <rect x="240" y="95" width="60" height="90" rx="8" fill="#7D9D9C" transform="rotate(-6 270 140)"/>
        <rect x="330" y="125" width="110" height="60" rx="6" fill="#A65E4E" transform="rotate(12 385 155)"/>
        <rect x="465" y="100" width="80" height="86" rx="12" fill="#8B9A46" transform="rotate(-14 505 143)"/>
        <rect x="65" y="255" width="95" height="85" rx="12" fill="#8D6E63" transform="rotate(7 112 297)"/>
        <rect x="190" y="280" width="120" height="60" rx="8" fill="#D4A373" transform="rotate(-9 250 310)"/>
        <rect x="345" y="245" width="85" height="95" rx="8" fill="#607D8B" transform="rotate(11 387 292)"/>
        <rect x="460" y="275" width="95" height="65" rx="10" fill="#BC6C25" transform="rotate(-5 507 307)"/>
      </svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">
        <rect width="600" height="400" fill="#ECF2EE"/>
        <rect x="0" y="185" width="600" height="16" fill="#00453D"/>
        <rect x="0" y="340" width="600" height="18" fill="#00453D"/>
        <text x="30" y="42" font-family="sans-serif" font-size="22" font-weight="700" fill="#00453D">AFTER: Organized by Sangini ✨</text>
        <rect x="45" y="105" width="95" height="80" rx="12" fill="#FFFFFF" stroke="#075E54" stroke-width="3"/>
        <rect x="160" y="105" width="95" height="80" rx="12" fill="#FFFFFF" stroke="#075E54" stroke-width="3"/>
        <rect x="275" y="105" width="95" height="80" rx="12" fill="#FFFFFF" stroke="#075E54" stroke-width="3"/>
        <rect x="390" y="105" width="165" height="80" rx="12" fill="#FFEDE3" stroke="#904D00" stroke-width="3"/>
        <text x="92" y="152" font-family="sans-serif" font-size="14" font-weight="700" fill="#00453D" text-anchor="middle">DAL</text>
        <text x="207" y="152" font-family="sans-serif" font-size="14" font-weight="700" fill="#00453D" text-anchor="middle">RICE</text>
        <text x="322" y="152" font-family="sans-serif" font-size="14" font-weight="700" fill="#00453D" text-anchor="middle">POHA</text>
        <text x="472" y="152" font-family="sans-serif" font-size="14" font-weight="700" fill="#904D00" text-anchor="middle">DAILY MASALA</text>
        <rect x="45" y="250" width="160" height="90" rx="12" fill="#FFFFFF" stroke="#075E54" stroke-width="3"/>
        <rect x="225" y="250" width="160" height="90" rx="12" fill="#FFFFFF" stroke="#075E54" stroke-width="3"/>
        <rect x="405" y="250" width="150" height="90" rx="12" fill="#FFFFFF" stroke="#075E54" stroke-width="3"/>
        <text x="125" y="302" font-family="sans-serif" font-size="14" font-weight="700" fill="#00453D" text-anchor="middle">STEEL DABBAS</text>
        <text x="305" y="302" font-family="sans-serif" font-size="14" font-weight="700" fill="#00453D" text-anchor="middle">OIL &amp; GHEE</text>
        <text x="480" y="302" font-family="sans-serif" font-size="14" font-weight="700" fill="#00453D" text-anchor="middle">TIFFINS</text>
      </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const PRESETS: ShelfPreset[] = [
  {
    id: "kitchen-shelf",
    label: "Kitchen Counter Makeover",
    beforeSvg: STITCH_MEDIA.kitchenBefore,
    afterSvg: STITCH_MEDIA.kitchenAfter,
    steps: [
      "Group daily steel dabbas on the right corner near the stove for one-hand reach.",
      "Stack glass masala jars on a 2-tier wooden rack to free up 40% granite counter space.",
      "Keep ladles and spoons in one tall ceramic holder beside the sink.",
    ],
    productTitle: "2-Tier Spice & Dabba Rack",
    productPrice: 349,
  },
  {
    id: "under-sink",
    label: "Under-Sink Cabinet",
    beforeSvg: STITCH_MEDIA.kitchenBefore,
    afterSvg: STITCH_MEDIA.kitchenAfter,
    steps: [
      "Separate dishwash liquids from floor cleaners using two washable plastic baskets.",
      "Hang spare scrubbers and dry cloths on an adhesive inside-door hook.",
      "Keep heavy refill pouches raised off the floor on a slim tray.",
    ],
    productTitle: "2-Tier Under-Sink Caddy",
    productPrice: 349,
  },
];

export default function OrganizerPage() {
  const { addCoins } = useSangini();
  const [selectedPreset, setSelectedPreset] = useState<ShelfPreset>(PRESETS[0]);
  const [uploadedBefore, setUploadedBefore] = useState<string | null>(null);
  const [stage, setStage] = useState<"pick" | "scanning" | "result">("pick");
  const [sliderPos, setSliderPos] = useState(50);
  const [showAdModal, setShowAdModal] = useState(false);
  const [adSeconds, setAdSeconds] = useState(15);

  useEffect(() => {
    if (!showAdModal) return;
    if (adSeconds <= 0) return;
    const t = setTimeout(() => setAdSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [showAdModal, adSeconds]);

  const startOrganize = (customImg?: string) => {
    if (customImg) setUploadedBefore(customImg);
    setStage("scanning");
    setTimeout(() => {
      setStage("result");
      setSliderPos(50);
      addCoins(10);
    }, 2000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        startOrganize(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const openAdUnlock = () => {
    setAdSeconds(15);
    setShowAdModal(true);
  };

  const finishAdAndReset = () => {
    setShowAdModal(false);
    setUploadedBefore(null);
    setStage("pick");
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
          <h1 className="font-heading text-lg leading-tight">AI Room Organizer</h1>
          <p className="text-[11px] text-on-primary-container">
            Free Prototype Preview • Zero GPU Cost
          </p>
        </div>
      </header>

      <main className="flex-1 space-y-4 p-4 pb-28">
        {stage === "pick" && (
          <>
            <section className="rounded-2xl bg-saffron-soft p-4">
              <div className="flex items-center gap-2 text-secondary">
                <Wand2 className="h-5 w-5" />
                <h2 className="font-heading text-base">Tidy any kitchen shelf in 2 seconds</h2>
              </div>
              <p className="mt-1 text-xs text-on-surface-variant">
                Snap/upload a photo of a cluttered corner, or tap a sample Indian kitchen shelf below to see Sangini&apos;s interactive Before/After plan.
              </p>
            </section>

            <label className="touch-target flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary/40 bg-surface-container-lowest p-6 text-center shadow-card transition active:scale-[0.99]">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-mint-soft text-primary">
                <Camera className="h-6 w-6" />
              </div>
              <span className="text-sm font-semibold text-primary">
                Snap or Upload Shelf Photo
              </span>
              <span className="text-xs text-on-surface-variant">
                JPG/PNG • Processed 100% on your phone
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-on-surface">
                Or pick a sample cluttered space:
              </h3>
              <div className="grid grid-cols-1 gap-2.5">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset);
                      setUploadedBefore(null);
                      startOrganize();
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
                        Organize
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {stage === "scanning" && (
          <div className="flex flex-col items-center justify-center rounded-2xl bg-surface-container-lowest px-6 py-16 text-center shadow-card">
            <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-mint-soft text-primary">
              <Wand2 className="h-9 w-9 animate-bounce" />
              <span className="absolute inset-0 animate-ping rounded-full border-2 border-primary/30" />
            </div>
            <h2 className="mt-5 font-heading text-xl text-primary">
              Sangini AI Organizing...
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              Detecting dabbas, spice jars, and best vertical storage layout...
            </p>
          </div>
        )}

        {stage === "result" && (
          <>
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
                    ⇄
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
                  Drag slider to compare Before vs After (+10 Coins Earned!)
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

            {/* 3 Actionable Steps */}
            <section className="rounded-2xl bg-surface-container-lowest p-4 shadow-card">
              <h3 className="font-heading text-base text-on-surface">
                3 Practical Organizing Steps
              </h3>
              <ul className="mt-3 space-y-2.5">
                {selectedPreset.steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-on-surface">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint-soft text-xs font-bold text-primary">
                      {i + 1}
                    </span>
                    <span className="leading-snug">{step}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Affiliate Deal Card */}
            <section className="flex items-center justify-between gap-3 rounded-2xl border border-secondary/30 bg-saffron-soft p-4 shadow-card">
              <div>
                <span className="inline-block rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-white">
                  Smart Pick
                </span>
                <h4 className="mt-1 font-heading text-base text-on-surface">
                  {selectedPreset.productTitle}
                </h4>
                <p className="font-mono text-sm font-bold text-secondary tabular-nums">
                  ₹{selectedPreset.productPrice}{" "}
                  <span className="text-xs font-normal text-on-surface-variant">
                    (Free Delivery)
                  </span>
                </p>
              </div>
              <a
                href={`https://www.amazon.in/s?k=${encodeURIComponent(
                  selectedPreset.productTitle
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-secondary px-4 text-xs font-semibold text-white shadow-sm transition active:scale-95"
              >
                <ShoppingBag className="h-4 w-4" />
                Get ₹{selectedPreset.productPrice}
              </a>
            </section>

            <button
              type="button"
              onClick={openAdUnlock}
              className="touch-target flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-white shadow-float transition active:scale-[0.98]"
            >
              <Play className="h-4 w-4" />
              Scan Another Space (Watch 15s Ad)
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
              <p className="text-3xl">🧴</p>
              <h3 className="mt-2 font-heading text-lg">FreshHome Steel Containers</h3>
              <p className="mt-1 text-xs text-on-primary-container">
                Keeps pulses &amp; spices fresh for months. Zero plastic!
              </p>
            </div>
            <p className="mt-3 text-sm font-semibold text-on-surface">
              {adSeconds > 0
                ? `Unlocking free scan in ${adSeconds}s...`
                : "Unlocked! Ready to scan another space."}
            </p>
            <button
              type="button"
              onClick={finishAdAndReset}
              className="touch-target mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-primary text-sm font-semibold text-white"
            >
              <CheckCircle2 className="h-4 w-4" />
              {adSeconds > 0 ? "Skip Demo Ad & Scan Again" : "Scan Another Space"}
            </button>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
