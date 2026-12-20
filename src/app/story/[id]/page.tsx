"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Eye,
  Heart,
  MessageCircle,
  Sparkles,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { openWhatsApp } from "@/lib/whatsapp";
import { STITCH_MEDIA } from "@/lib/media";

function formatCountdown(expiresAtIso: string, nowMs: number): string {
  const diff = new Date(expiresAtIso).getTime() - nowMs;
  if (diff <= 0) return "0h 0m left";
  const h = Math.floor(diff / (1000 * 60 * 60));
  const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  return `${h}h ${m}m left`;
}

export default function StoryViewerPage() {
  const params = useParams<{ id: string }>();
  const { state, likeHunar } = useSangini();
  const [previewExpired, setPreviewExpired] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const post = state.hunarPosts.find((p) => p.id === params?.id) || state.hunarPosts[0];

  if (!post) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-chat-bg p-6 text-center">
        <p className="font-heading text-xl text-on-surface">Story not found</p>
        <Link
          href="/hunar"
          className="mt-4 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white"
        >
          Back to Mera Hunar
        </Link>
      </main>
    );
  }

  const isExpired = previewExpired || new Date(post.expiresAt).getTime() <= nowMs;

  if (isExpired) {
    return (
      <main className="flex min-h-screen flex-col justify-between bg-gradient-to-b from-primary via-primary-container to-tertiary p-6 text-center text-white">
        <div className="flex items-center justify-between">
          <Link
            href="/hunar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <button
            type="button"
            onClick={() => setPreviewExpired(false)}
            className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold"
          >
            <Eye className="h-3.5 w-3.5" />
            View Active Story
          </button>
        </div>

        <div className="my-auto space-y-4">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-white/15 text-4xl">
            ⏳
          </div>
          <h1 className="font-heading text-3xl">24-Hour Story Expired</h1>
          <p className="mx-auto max-w-[300px] text-sm text-white/85">
            {post.authorName}&apos;s story <strong>&ldquo;{post.title}&rdquo;</strong> has ended. Discover more recipes, tips &amp; handmade creations inside Sangini!
          </p>
          <div className="rounded-2xl bg-white/10 p-4 text-left text-xs text-white/90">
            <p className="font-semibold text-secondary-container">
              Why 50+ Gujarat homemakers love Sangini:
            </p>
            <ul className="mt-1.5 space-y-1">
              <li>• Voice Ghar Hisab in Gujarati, Hindi &amp; English</li>
              <li>• Daily Tithi &amp; Smart Rasoi ideas</li>
              <li>• Showcase your hunar with zero commission</li>
            </ul>
          </div>
        </div>

        <div className="space-y-2.5">
          <Link
            href="/"
            className="touch-target flex w-full items-center justify-center gap-2 rounded-full bg-voice-mic px-5 text-sm font-semibold text-white shadow-lg"
          >
            <Sparkles className="h-4 w-4" />
            Try Sangini Free (No App Store Needed)
          </Link>
          <Link
            href="/hunar"
            className="block py-2 text-xs font-semibold text-white/80 underline"
          >
            Back to My Hunar Album
          </Link>
        </div>
      </main>
    );
  }

  const mediaSrc =
    post.id === "hunar-rangoli-1"
      ? STITCH_MEDIA.bandhaniArtwork
      : post.id === "hunar-tip-2"
      ? STITCH_MEDIA.hunarThumb
      : post.id === "hunar-kamai-3"
      ? STITCH_MEDIA.moongChilla
      : post.imageDataUrl;

  return (
    <main className="relative flex h-screen max-h-[100dvh] w-full flex-col justify-between overflow-hidden bg-black text-white">
      {/* Soft blurred ambient background for any aspect ratio (WhatsApp Status style) */}
      {post.mediaType !== "video" && (
        <img
          src={mediaSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
        />
      )}
      {/* Fit-to-screen full media (never awkwardly cropped or stretched) */}
      <div className="absolute inset-0 flex items-center justify-center px-1 pb-44 pt-20">
        {post.mediaType === "video" ? (
          <video
            src={mediaSrc}
            controls
            autoPlay
            playsInline
            className="max-h-full max-w-full rounded-lg object-contain"
          />
        ) : (
          <img
            src={mediaSrc}
            alt={post.title}
            className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
          />
        )}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/85" />

      {/* Top progress & controls */}
      <div className="relative z-10 space-y-2.5 p-4">
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/30">
          <div className="h-full w-3/4 rounded-full bg-white" />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link
              href="/hunar"
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <p className="text-sm font-semibold leading-tight">
                {post.privacy?.showName === false ? "Anonymous Sangini" : post.authorName}
              </p>
              <p className="flex items-center gap-1 text-[11px] text-white/85">
                <Clock className="h-3 w-3" />
                {formatCountdown(post.expiresAt, nowMs)}
                {post.privacy?.showCity === false ? "" : ` • ${post.city}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPreviewExpired(true)}
            className="rounded-full bg-black/45 px-2.5 py-1.5 text-[10px] font-semibold text-white backdrop-blur-sm"
          >
            Preview Expired View
          </button>
        </div>
      </div>

      {/* Bottom story caption & CTA */}
      <div className="relative z-10 space-y-3 p-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            {post.price && (
              <span className="mb-1.5 inline-block rounded-full bg-secondary-container px-3 py-0.5 font-mono text-xs font-bold text-on-secondary-container">
                ₹{post.price}
              </span>
            )}
            <h1 className="font-heading text-2xl leading-tight">{post.title}</h1>
            <p className="mt-1 text-sm text-white/90">{post.description}</p>
            {post.upiId && post.privacy?.showContact !== false && (
              <p className="mt-1.5 font-mono text-xs text-secondary-container">
                UPI: {post.upiId}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => likeHunar(post.id)}
            className="flex shrink-0 flex-col items-center gap-0.5 rounded-full bg-white/15 px-3 py-2 backdrop-blur-sm"
          >
            <Heart className="h-5 w-5 fill-white text-white" />
            <span className="text-xs font-bold">{post.likes}</span>
          </button>
        </div>

        {post.privacy?.showContact === false ? (
          <div className="rounded-full bg-white/15 px-4 py-3 text-center text-xs font-semibold text-white/90 backdrop-blur-sm">
            🔒 Contact details kept private by creator
            {post.privacy?.allowComments === false ? " • Comments Off" : ""}
          </div>
        ) : (
          <button
            type="button"
            onClick={() =>
              openWhatsApp(
                `🌸 Namaste ${
                  post.privacy?.showName === false ? "there" : post.authorName
                }! I saw your Sangini story "${post.title}"${
                  post.price ? ` (₹${post.price})` : ""
                }. ${post.price ? "I would like to order!" : "Loved your work!"}`,
                post.whatsappPhone || "919898633773"
              )
            }
            className="touch-target flex w-full items-center justify-center gap-2 rounded-full bg-voice-mic px-5 text-sm font-semibold text-white shadow-lg transition active:scale-[0.98]"
          >
            <MessageCircle className="h-4 w-4" />
            {post.price ? "Order on WhatsApp" : "Appreciate on WhatsApp"}
          </button>
        )}
      </div>
    </main>
  );
}
