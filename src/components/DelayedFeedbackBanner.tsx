"use client";

import React, { useEffect, useState } from "react";
import { MessageCircle, Star, X } from "lucide-react";
import { useSangini } from "@/lib/store";
import { buildFeedbackWhatsAppUrl } from "@/lib/whatsapp";

const FIRST_VISIT_KEY = "sangini_first_visit_ts";
const ACTION_COUNT_KEY = "sangini_action_count";
const DISMISS_KEY = "sangini_feedback_dismissed_until";
const FIVE_MINUTES_MS = 5 * 60 * 1000;
const REQUIRED_ACTIONS = 5;

const FEATURES = [
  "Voice Ghar Hisab",
  "Aaj Ki Rasoi",
  "Period & Energy Mode",
  "AI Room Organizer",
  "Mera Hunar Stories",
  "Inam & Certificate",
];

export function DelayedFeedbackBanner() {
  const { state, isLocked } = useSangini();
  const [eligible, setEligible] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [favoriteFeature, setFavoriteFeature] = useState(FEATURES[0]);
  const [comment, setComment] = useState("");

  useEffect(() => {
    const checkEligibility = () => {
      try {
        const dismissedUntil = Number(window.localStorage.getItem(DISMISS_KEY) || "0");
        if (dismissedUntil > Date.now()) {
          setEligible(false);
          return;
        }
        const firstVisit = Number(
          window.localStorage.getItem(FIRST_VISIT_KEY) || String(Date.now())
        );
        const actions = Number(window.localStorage.getItem(ACTION_COUNT_KEY) || "0");
        const elapsed = Date.now() - firstVisit;
        if (elapsed >= FIVE_MINUTES_MS && actions >= REQUIRED_ACTIONS) {
          setEligible(true);
        }
      } catch {
        // ignore storage errors
      }
    };

    checkEligibility();
    const timer = setInterval(checkEligibility, 15000);
    window.addEventListener("sangini-action", checkEligibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener("sangini-action", checkEligibility);
    };
  }, []);

  if (isLocked || (!eligible && !modalOpen)) return null;

  const handleDismiss = () => {
    try {
      // Remind later after 24 hours
      window.localStorage.setItem(DISMISS_KEY, String(Date.now() + 24 * 3600 * 1000));
    } catch {
      // ignore
    }
    setEligible(false);
  };

  const handleSend = () => {
    const url = buildFeedbackWhatsAppUrl({
      rating,
      favoriteFeature,
      comment: comment.trim(),
      testerName: state.profile.name,
      city: state.profile.city,
      language: state.profile.language,
    });
    window.open(url, "_blank", "noopener,noreferrer");
    handleDismiss();
    setModalOpen(false);
    setComment("");
  };

  return (
    <>
      {eligible && !modalOpen && (
        <div className="fixed bottom-[74px] left-1/2 z-40 w-full max-w-[404px] -translate-x-1/2 px-2">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-secondary/35 bg-surface-container-lowest p-3 shadow-2xl">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-saffron-soft text-secondary">
                <Star className="h-5 w-5 fill-secondary-container text-secondary" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-bold text-on-surface">
                  Give Feedback to Founder
                </span>
                <span className="block truncate text-[11px] text-on-surface-variant">
                  Enjoying Sangini? Send a 1-tap review!
                </span>
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="rounded-full bg-secondary px-3 py-1.5 text-[11px] font-semibold text-white"
              >
                Rate
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Remind later"
                title="પછી આપીશ (Remind Later)"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-[400px] rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-heading text-lg text-primary">
                  Share Your Review ⭐
                </h2>
                <p className="text-xs text-on-surface-variant">
                  Sent directly to Sangini founder on WhatsApp
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-low"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-3 flex justify-center gap-2 rounded-xl bg-saffron-soft/70 py-2.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 transition active:scale-90"
                >
                  <Star
                    className={`h-8 w-8 ${
                      star <= rating
                        ? "fill-secondary-container text-secondary"
                        : "text-outline-variant"
                    }`}
                  />
                </button>
              ))}
            </div>

            <div className="mb-3 flex flex-wrap gap-1.5">
              {FEATURES.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFavoriteFeature(f)}
                  className={`rounded-full border px-2.5 py-1.5 text-[11px] font-semibold ${
                    favoriteFeature === f
                      ? "border-primary bg-primary text-white"
                      : "border-outline-variant bg-white text-on-surface"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Write a short suggestion (Gujarati / Hindi / English)..."
              className="mb-3 w-full rounded-xl border border-outline-variant px-3 py-2 text-sm outline-none focus:border-primary"
            />

            <button
              type="button"
              onClick={handleSend}
              className="touch-target flex w-full items-center justify-center gap-2 rounded-full bg-voice-mic px-5 text-sm font-semibold text-white shadow-md"
            >
              <MessageCircle className="h-4 w-4" />
              Send Feedback on WhatsApp
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="mt-2 w-full py-1 text-center text-xs font-medium text-on-surface-variant"
            >
              પછી આપીશ (Remind Later)
            </button>
          </div>
        </div>
      )}
    </>
  );
}
