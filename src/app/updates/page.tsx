"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Clock,
  Heart,
  MessageCircle,
  Plus,
  Share2,
  Sparkles,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { STITCH_MEDIA } from "@/lib/media";
import { openWhatsApp } from "@/lib/whatsapp";
import { BottomNav } from "@/components/BottomNav";

interface ReelItem {
  id: string;
  authorName: string;
  city: string;
  tabLabel: string;
  title: string;
  description: string;
  mediaSrc: string;
  mediaType?: "image" | "video";
  timeLeft: string;
  likes: number;
  price?: number;
  upiId?: string;
  whatsappPhone: string;
  showContact?: boolean;
  allowComments?: boolean;
  isCommunity?: boolean;
}

const COMMUNITY_REELS: ReelItem[] = [
  {
    id: "reel-kavita",
    authorName: "Kavita Joshi",
    city: "Rajkot",
    tabLabel: "Meri Kala",
    title: "Hand-Dyed Kutchi Bandhani Dupatta",
    description:
      "Made this gaji silk Bandhani piece over 3 mornings. Loving the terracotta & saffron dots!",
    mediaSrc: STITCH_MEDIA.bandhaniArtwork,
    timeLeft: "18h left",
    likes: 128,
    whatsappPhone: "919898633773",
    isCommunity: true,
  },
  {
    id: "reel-priya",
    authorName: "Priya Shah",
    city: "Jetpur",
    tabLabel: "Gyan & Seva",
    title: "5-Min Farali Sabudana Khichdi Trick",
    description:
      "Soak sabudana with equal water for 4 hours + coat with 1 tsp crushed peanut powder before tempering — never sticky!",
    mediaSrc: STITCH_MEDIA.sabudanaKhichdi,
    timeLeft: "11h left",
    likes: 214,
    whatsappPhone: "919898633773",
    isCommunity: true,
  },
  {
    id: "reel-rekha",
    authorName: "Rekha Mehta",
    city: "Surat",
    tabLabel: "Kamai",
    title: "Fresh Moong Dal Chilla Premix (500g)",
    description:
      "Homemade protein-rich chilla premix with dry ginger & cumin. Just add water and cook in 2 mins!",
    mediaSrc: STITCH_MEDIA.moongChilla,
    timeLeft: "21h left",
    likes: 96,
    price: 160,
    upiId: "rekha.kitchen@upi",
    whatsappPhone: "919898633773",
    isCommunity: true,
  },
  {
    id: "reel-bhavna",
    authorName: "Bhavna Desai",
    city: "Ahmedabad",
    tabLabel: "Gyan & Seva",
    title: "Zero-Clutter Kitchen Counter Setup",
    description:
      "Grouped daily steel dabbas on the right + a ₹349 2-tier spice rack freed up half my granite platform.",
    mediaSrc: STITCH_MEDIA.kitchenAfter,
    timeLeft: "7h left",
    likes: 175,
    whatsappPhone: "919898633773",
    isCommunity: true,
  },
];

export default function UpdatesReelsPage() {
  const { state } = useSangini();
  const [likedIds, setLikedIds] = useState<string[]>([]);

  // Include user's own latest Hunar stories respecting their chosen privacy settings
  const myReels: ReelItem[] = state.hunarPosts.slice(0, 2).map((p) => ({
    id: p.id,
    authorName: p.privacy?.showName === false ? "Anonymous Sangini (You)" : `${p.authorName} (You)`,
    city: p.privacy?.showCity === false ? "" : p.city,
    tabLabel:
      p.tab === "kamai" ? "Kamai" : p.tab === "gyan" ? "Gyan & Seva" : "Meri Kala",
    title: p.title,
    description: p.description,
    mediaSrc:
      p.id === "hunar-rangoli-1"
        ? STITCH_MEDIA.bandhaniArtwork
        : p.id === "hunar-tip-2"
        ? STITCH_MEDIA.hunarThumb
        : p.id === "hunar-kamai-3"
        ? STITCH_MEDIA.moongChilla
        : p.imageDataUrl,
    mediaType: p.mediaType,
    timeLeft: "Live 24h",
    likes: p.likes,
    price: p.price,
    upiId: p.privacy?.showContact === false ? undefined : p.upiId,
    whatsappPhone: p.whatsappPhone || "919898633773",
    showContact: p.privacy?.showContact !== false,
    allowComments: p.privacy?.allowComments !== false,
  }));

  const feed: ReelItem[] = [...COMMUNITY_REELS, ...myReels];

  const toggleLike = (id: string) => {
    setLikedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black text-white">
      {/* Top floating Reels Header */}
      <header className="pointer-events-none fixed left-1/2 top-0 z-30 flex w-full max-w-[420px] -translate-x-1/2 items-center justify-between bg-gradient-to-b from-black/75 via-black/35 to-transparent px-4 pb-5 pt-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-secondary-container" />
          <h1 className="font-heading text-xl text-white">Updates</h1>
        </div>

        <Link
          href="/hunar"
          className="pointer-events-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/20 px-3.5 text-xs font-semibold text-white backdrop-blur-md transition active:scale-95"
        >
          <Plus className="h-4 w-4" />
          Mera Hunar
        </Link>
      </header>

      {/* Vertical Snap-Scroll Reels Stream */}
      <main className="h-[100dvh] w-full snap-y snap-mandatory overflow-y-scroll scroll-smooth">
        {feed.map((item) => {
          const isLiked = likedIds.includes(item.id);
          const likeCount = item.likes + (isLiked ? 1 : 0);

          return (
            <section
              key={item.id}
              className="relative flex h-[100dvh] w-full snap-start snap-always flex-col justify-end overflow-hidden bg-neutral-950"
            >
              {/* Soft blurred ambient backdrop so every photo aspect ratio fills beautifully */}
              {item.mediaType !== "video" && (
                <img
                  src={item.mediaSrc}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
                />
              )}

              {/* Fit-to-screen full media */}
              <div className="absolute inset-0 flex items-center justify-center px-1 pb-44 pt-16">
                {item.mediaType === "video" ? (
                  <video
                    src={item.mediaSrc}
                    controls
                    playsInline
                    className="max-h-full max-w-full rounded-xl object-contain"
                  />
                ) : (
                  <img
                    src={item.mediaSrc}
                    alt={item.title}
                    className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
                  />
                )}
              </div>

              {/* Bottom gradient for crisp caption legibility */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/95 via-black/55 to-transparent" />

              {/* Right-side Reels Action Rail */}
              <div className="absolute bottom-36 right-3 z-20 flex flex-col items-center gap-4">
                <button
                  type="button"
                  onClick={() => toggleLike(item.id)}
                  className="flex flex-col items-center gap-1 transition active:scale-90"
                  aria-label="Like status"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 backdrop-blur-sm">
                    <Heart
                      className={`h-6 w-6 ${
                        isLiked ? "fill-error text-error" : "text-white"
                      }`}
                    />
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums">
                    {likeCount}
                  </span>
                </button>

                {item.showContact !== false && item.allowComments !== false && (
                  <button
                    type="button"
                    onClick={() =>
                      openWhatsApp(
                        `🌸 Namaste ${item.authorName}! Loved your status "${item.title}" on Sangini Updates${
                          item.price ? ` (₹${item.price}). I'd like to order!` : "!"
                        }`,
                        item.whatsappPhone
                      )
                    }
                    className="flex flex-col items-center gap-1 transition active:scale-90"
                    aria-label="Message on WhatsApp"
                  >
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-voice-mic text-white shadow-md">
                      <MessageCircle className="h-5 w-5" />
                    </span>
                    <span className="text-[11px] font-semibold">
                      {item.price ? "Order" : "Reply"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    openWhatsApp(
                      `✨ Check out "${item.title}" by ${item.authorName} (${item.city}) on Sangini Updates!`
                    )
                  }
                  className="flex flex-col items-center gap-1 transition active:scale-90"
                  aria-label="Share status"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 backdrop-blur-sm">
                    <Share2 className="h-5 w-5 text-white" />
                  </span>
                  <span className="text-[11px] font-semibold">Share</span>
                </button>
              </div>

              {/* Bottom Left Creator Info & Caption */}
              <div className="relative z-10 space-y-1.5 px-4 pb-24 pr-16">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-secondary-container px-2.5 py-0.5 text-[10px] font-bold text-on-secondary-container">
                    {item.tabLabel}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-medium backdrop-blur-sm">
                    <Clock className="h-3 w-3" />
                    {item.timeLeft}
                  </span>
                  {item.price && (
                    <span className="rounded-full bg-mint-soft px-2.5 py-0.5 font-mono text-[11px] font-bold text-primary">
                      ₹{item.price}
                    </span>
                  )}
                </div>

                <p className="text-sm font-semibold text-white">
                  {item.authorName}{" "}
                  <span className="text-xs font-normal text-white/75">
                    • {item.city}
                  </span>
                </p>
                <h2 className="font-heading text-lg leading-snug text-white">
                  {item.title}
                </h2>
                <p className="line-clamp-2 text-xs leading-relaxed text-white/85">
                  {item.description}
                </p>
              </div>
            </section>
          );
        })}
      </main>

      <BottomNav />
    </div>
  );
}
