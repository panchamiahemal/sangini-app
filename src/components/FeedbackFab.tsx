"use client";

import React, { useState } from "react";
import { MessageCircle, Star, X } from "lucide-react";
import { useSangini } from "@/lib/store";
import { buildFeedbackWhatsAppUrl } from "@/lib/whatsapp";

const FEATURES = [
  "Voice Ghar Hisab",
  "Aaj Ki Rasoi",
  "Period & Energy Mode",
  "AI Room Organizer",
  "Mera Hunar Stories",
  "Inam & Certificate",
];

export function FeedbackFab() {
  const { state, isLocked } = useSangini();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [favoriteFeature, setFavoriteFeature] = useState(FEATURES[0]);
  const [comment, setComment] = useState("");

  if (isLocked) return null;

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
    setOpen(false);
    setComment("");
  };

  return (
    <>
      {/* Clean inline button for Profile page only */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="touch-target flex w-full items-center justify-between rounded-2xl bg-secondary px-4 text-sm font-semibold text-white shadow-card transition active:scale-[0.98]"
      >
        <span className="flex items-center gap-2">
          <Star className="h-4 w-4 fill-secondary-container text-secondary-container" />
          Give Feedback
        </span>
        <span>→</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setOpen(false)}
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
                onClick={() => setOpen(false)}
                aria-label="Close feedback modal"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* 1-5 Stars */}
            <div className="mb-3">
              <p className="mb-1.5 text-xs font-semibold text-on-surface">
                How much do you like Sangini?
              </p>
              <div className="flex justify-center gap-2 rounded-xl bg-saffron-soft/70 py-2.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`Rate ${star} stars`}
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
            </div>

            {/* Favorite feature */}
            <div className="mb-3">
              <p className="mb-1.5 text-xs font-semibold text-on-surface">
                Favorite feature?
              </p>
              <div className="flex flex-wrap gap-1.5">
                {FEATURES.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFavoriteFeature(f)}
                    className={`rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      favoriteFeature === f
                        ? "border-primary bg-primary text-white"
                        : "border-outline-variant bg-white text-on-surface"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {/* Comment */}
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
              className="touch-target flex w-full items-center justify-center gap-2 rounded-full bg-voice-mic px-5 text-sm font-semibold text-white shadow-md transition active:scale-[0.98]"
            >
              <MessageCircle className="h-4 w-4" />
              Send Review on WhatsApp
            </button>
            <p className="mt-2 text-center text-[10px] text-outline">
              Goes straight to +91 98986 33773 in one tap
            </p>
          </div>
        </div>
      )}
    </>
  );
}
