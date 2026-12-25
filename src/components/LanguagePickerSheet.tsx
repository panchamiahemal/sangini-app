"use client";

import React from "react";
import { Check, X } from "lucide-react";
import { LANGUAGE_OPTIONS } from "@/lib/seed";
import type { LanguageCode } from "@/types/sangini";

export function LanguagePickerSheet({
  open,
  selected,
  onSelect,
  onClose,
}: {
  open: boolean;
  selected: LanguageCode;
  onSelect: (code: LanguageCode) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="sangini-backdrop-enter fixed inset-0 z-40 flex items-end justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="sangini-sheet-enter pb-safe-nav w-full max-w-[420px] rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="font-heading text-lg text-on-surface">Select Language</h3>
            <p className="text-xs text-on-surface-variant">
              Voice mic &amp; read-aloud will match this language
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="touch-target flex items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = selected === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => {
                  onSelect(opt.code);
                  onClose();
                }}
                className={`touch-target flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition active:scale-95 ${
                  active
                    ? "border-primary bg-mint-soft text-primary"
                    : "border-outline-variant/60 bg-surface-container-lowest text-on-surface"
                }`}
              >
                <div>
                  <div className="text-sm font-semibold">{opt.native}</div>
                  <div className="text-[11px] text-on-surface-variant">{opt.label}</div>
                </div>
                {active && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
