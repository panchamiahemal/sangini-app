"use client";

import React, { useState } from "react";
import { Lock, Delete } from "lucide-react";
import { useSangini } from "@/lib/store";

export function PinLockOverlay() {
  const { isLocked, unlockApp, state } = useSangini();
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);

  if (!isLocked) return null;

  const handleDigit = (digit: string) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError(false);

    if (next.length === 4) {
      const ok = unlockApp(next);
      if (!ok) {
        setError(true);
        setTimeout(() => {
          setPin("");
        }, 350);
      } else {
        setPin("");
      }
    }
  };

  const handleBackspace = () => {
    setPin((prev) => prev.slice(0, -1));
    setError(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/95 px-4">
      <div className="w-full max-w-[360px] rounded-2xl bg-surface-container-lowest p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-mint-soft text-primary">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="font-heading text-xl text-on-surface">Sangini Private Lock</h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          Enter 4-digit PIN for {state.profile.name}
        </p>

        <div className="mt-5 flex justify-center gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`h-4 w-4 rounded-full border-2 transition-all ${
                error
                  ? "border-error bg-error"
                  : pin.length > i
                  ? "border-primary bg-primary"
                  : "border-outline-variant bg-transparent"
              }`}
            />
          ))}
        </div>

        {error ? (
          <p className="mt-2 text-xs font-medium text-error">
            Incorrect PIN. Default demo PIN is {state.profile.pinCode}
          </p>
        ) : (
          <p className="mt-2 text-xs text-outline">Shared-phone privacy enabled</p>
        )}

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="touch-target rounded-xl bg-surface-container-low font-mono text-lg font-semibold text-on-surface transition active:scale-95 active:bg-surface-container-high"
            >
              {d}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigit("0")}
            className="touch-target rounded-xl bg-surface-container-low font-mono text-lg font-semibold text-on-surface transition active:scale-95 active:bg-surface-container-high"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Delete digit"
            className="touch-target flex items-center justify-center rounded-xl bg-surface-container-low text-on-surface-variant transition active:scale-95 active:bg-surface-container-high"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
