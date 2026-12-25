"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Award,
  Check,
  Download,
  Flame,
  Share2,
  Shield,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { openWhatsApp } from "@/lib/whatsapp";
import { BottomNav } from "@/components/BottomNav";

const REWARD_ITEMS = [
  {
    id: "blinkit-100",
    title: "Blinkit ₹100 Voucher",
    desc: "Instant digital grocery voucher",
    cost: 200,
    emoji: "🛒",
  },
  {
    id: "griha-ratna-trophy",
    title: "Griha Ratna Physical Trophy",
    desc: "Delivered to your home in Gujarat",
    cost: 500,
    emoji: "🏆",
  },
];

export default function RewardsPage() {
  const { state, redeemReward } = useSangini();
  const [toast, setToast] = useState<string | null>(null);

  const monthName = new Date().toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const handleDownloadCertificate = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 900;
    canvas.height = 600;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Warm parchment card
    ctx.fillStyle = "#FFEDE3";
    ctx.fillRect(0, 0, 900, 600);
    ctx.strokeStyle = "#00453D";
    ctx.lineWidth = 14;
    ctx.strokeRect(24, 24, 852, 552);
    ctx.strokeStyle = "#FE932C";
    ctx.lineWidth = 4;
    ctx.strokeRect(44, 44, 812, 512);

    ctx.fillStyle = "#00453D";
    ctx.textAlign = "center";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("SANGINI • MONTHLY PRIDE CERTIFICATE", 450, 120);

    ctx.fillStyle = "#904D00";
    ctx.font = "22px sans-serif";
    ctx.fillText(`Awarded proudly for ${monthName}`, 450, 165);

    ctx.fillStyle = "#161D1B";
    ctx.font = "bold 48px serif";
    ctx.fillText(state.profile.name, 450, 255);

    ctx.fillStyle = "#3F4946";
    ctx.font = "22px sans-serif";
    ctx.fillText(
      `from ${state.profile.city} • ${state.rewards.streakDays}-Day Mindful Streak`,
      450,
      305
    );

    ctx.fillStyle = "#166534";
    ctx.font = "bold 36px monospace";
    ctx.fillText(
      `Estimated Savings: ₹${state.savedFromHomeCooking.toLocaleString("en-IN")}`,
      450,
      385
    );

    ctx.fillStyle = "#075E54";
    ctx.font = "20px sans-serif";
    ctx.fillText("Annapurna • Ghar Ki CFO • Super Organizer • Me-Time Champ", 450, 455);

    ctx.fillStyle = "#662B00";
    ctx.font = "italic 18px sans-serif";
    ctx.fillText("Celebrated with love by Sangini (संगीनी / સંગીની)", 450, 515);

    const link = document.createElement("a");
    link.download = `Sangini-Pride-Certificate-${state.profile.name.replace(/\s+/g, "-")}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();

    setToast("Certificate downloaded to your device!");
    setTimeout(() => setToast(null), 2800);
  };

  const handleShareCertificate = () => {
    openWhatsApp(
      `🏆 *Monthly Pride Certificate — Sangini*\n\nAwarded to *${state.profile.name}* (${state.profile.city}) for ${monthName}!\n• ${state.rewards.streakDays}-Day Streak\n• Estimated Home-Cooking Savings: *₹${state.savedFromHomeCooking.toLocaleString("en-IN")}*\n• Badges: ${state.rewards.unlockedBadges.join(", ")}\n\nTry Sangini Free!`
    );
  };

  const handleRedeem = (id: string, cost: number, title: string) => {
    const ok = redeemReward(id, cost);
    if (ok) {
      setToast(`Redeemed "${title}"! Demo confirmation saved.`);
    } else {
      setToast(`Need ${cost} coins to unlock "${title}". Keep tracking to earn more!`);
    }
    setTimeout(() => setToast(null), 3000);
  };

  return (
    <div className="flex min-h-svh flex-col bg-background">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between bg-primary px-4 py-3 text-on-primary shadow-md">
        <div className="flex items-center gap-2.5">
          <Link
            href="/chat"
            aria-label="Back to Chat"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-container"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="font-heading text-lg leading-tight">Inam &amp; Rewards</h1>
            <p className="text-[11px] text-on-primary-container">Celebrate your daily effort</p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1 rounded-full bg-secondary-container px-3 py-1 font-mono text-sm font-bold text-on-secondary-container tabular-nums">
          <Sparkles className="h-3.5 w-3.5" />
          {state.rewards.coins}
        </div>
      </header>

      <main className="sangini-page-enter flex-1 space-y-4 p-4 pb-28">
        {toast && (
          <div className="rounded-xl bg-primary px-3.5 py-2.5 text-center text-xs font-semibold text-white shadow-md">
            {toast}
          </div>
        )}

        {/* Streak & Rest Day Shields */}
        <section className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-saffron-soft p-4 shadow-card">
            <div className="flex items-center gap-1.5 text-secondary">
              <Flame className="h-5 w-5" />
              <span className="text-xs font-bold">Active Streak</span>
            </div>
            <p className="mt-1 font-mono text-2xl font-bold text-on-surface tabular-nums">
              {state.rewards.streakDays} Days
            </p>
          </div>

          <div className="rounded-2xl bg-mint-soft p-4 shadow-card">
            <div className="flex items-center gap-1.5 text-primary">
              <Shield className="h-5 w-5" />
              <span className="text-xs font-bold">Rest Shields</span>
            </div>
            <p className="mt-1 font-mono text-2xl font-bold text-on-surface tabular-nums">
              {state.rewards.restDayShields} Left
            </p>
          </div>
        </section>

        {/* Monthly Pride Certificate (Stitch emerald card) */}
        <section className="rounded-2xl bg-primary p-5 text-on-primary shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-on-primary-container">
              Monthly Pride Certificate
            </span>
            <Award className="h-5 w-5 text-secondary-container" />
          </div>
          <h2 className="mt-2 font-heading text-2xl text-white">{state.profile.name}</h2>
          <p className="mt-1 text-sm text-on-primary-container">
            Honored as Ghar Ki CFO for {monthName} • {state.expenses.length} expenses logged &amp;{" "}
            <span className="font-mono font-semibold text-white tabular-nums">
              ₹{state.savedFromHomeCooking.toLocaleString("en-IN")}
            </span>{" "}
            saved.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadCertificate}
              className="touch-target inline-flex items-center justify-center gap-1.5 rounded-full bg-primary-container px-3 text-xs font-semibold text-white transition active:scale-95"
            >
              <Download className="h-4 w-4" />
              Download PNG
            </button>
            <button
              type="button"
              onClick={handleShareCertificate}
              className="touch-target inline-flex items-center justify-center gap-1.5 rounded-full bg-voice-mic px-3 text-xs font-semibold text-on-surface transition active:scale-95"
            >
              <Share2 className="h-4 w-4" />
              Share Status
            </button>
          </div>
        </section>

        {/* Unlocked Badges */}
        <section className="rounded-2xl bg-surface-container-lowest p-4 shadow-card">
          <h3 className="font-heading text-base text-on-surface">Unlocked Badges</h3>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {state.rewards.unlockedBadges.map((badge, i) => {
              const emojis = ["🍛", "💼", "🧹", "🌿"];
              return (
                <div
                  key={badge}
                  className="flex items-center gap-2 rounded-xl bg-surface-container-low p-2.5"
                >
                  <span className="text-2xl">{emojis[i % emojis.length]}</span>
                  <span className="text-xs font-semibold text-on-surface">{badge}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Reward Store */}
        <section className="space-y-2.5">
          <h3 className="font-heading text-lg text-on-surface">Reward Store</h3>
          {REWARD_ITEMS.map((item) => {
            const redeemed = state.rewards.redeemedIds.includes(item.id);
            const canAfford = state.rewards.coins >= item.cost;
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-3.5 shadow-card"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-saffron-soft text-2xl">
                    {item.emoji}
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-on-surface">{item.title}</h4>
                    <p className="text-xs text-on-surface-variant">{item.desc}</p>
                    <p className="font-mono text-xs font-bold text-secondary tabular-nums">
                      {item.cost} Coins
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={redeemed}
                  onClick={() => handleRedeem(item.id, item.cost, item.title)}
                  className={`inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-semibold transition active:scale-95 ${
                    redeemed
                      ? "bg-mint-soft text-success"
                      : canAfford
                      ? "bg-primary text-white"
                      : "bg-surface-container-high text-outline"
                  }`}
                >
                  {redeemed ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Claimed
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Redeem
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
