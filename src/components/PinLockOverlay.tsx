"use client";

import React, { useState, useEffect } from "react";
import { Lock, Delete } from "lucide-react";
import { useSangini } from "@/lib/store";

export function PinLockOverlay() {
  const { isLocked, unlockApp, resetDemoData } = useSangini();
  const [pin, setPin] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const t = setTimeout(() => setCooldownSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSeconds]);

  if (!isLocked) return null;

  const handleDigit = (digit: string) => {
    if (cooldownSeconds > 0 || pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setErrorMsg(null);

    if (next.length === 4) {
      const ok = unlockApp(next);
      if (!ok) {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        if (nextAttempts >= 5) {
          setCooldownSeconds(30);
          setErrorMsg("Too many attempts. Please wait 30 seconds before trying again.");
        } else {
          setErrorMsg("Incorrect PIN. Please try again.");
        }
        setTimeout(() => {
          setPin("");
        }, 350);
      } else {
        setPin("");
        setFailedAttempts(0);
        setCooldownSeconds(0);
        setErrorMsg(null);
      }
    }
  };

  const handleBackspace = () => {
    if (cooldownSeconds > 0) return;
    setPin((prev) => prev.slice(0, -1));
    setErrorMsg(null);
  };

  const handleRecoveryReset = () => {
    if (
      window.confirm(
        "Reset this device's local app state to unlock? This clears local browser data on this device."
      )
    ) {
      resetDemoData();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-primary/95 px-4">
      <div className="w-full max-w-[360px] rounded-2xl bg-surface-container-lowest p-6 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-mint-soft text-primary">
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="font-heading text-xl text-on-surface">
          Sangini Privacy Lock
        </h2>
        <p className="mt-1 text-xs text-on-surface-variant">
          Enter your 4-digit casual shared-device privacy PIN.
        </p>

        <div className="mt-5 flex justify-center gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`h-4 w-4 rounded-full border-2 transition-all ${
                errorMsg
                  ? "border-error bg-error"
                  : pin.length > i
                  ? "border-primary bg-primary"
                  : "border-outline-variant bg-transparent"
              }`}
            />
          ))}
        </div>

        {errorMsg ? (
          <p className="mt-2.5 text-xs font-medium text-error">{errorMsg}</p>
        ) : cooldownSeconds > 0 ? (
          <p className="mt-2.5 text-xs font-medium text-error">
            Please wait {cooldownSeconds}s before retrying.
          </p>
        ) : (
          <p className="mt-2.5 text-[11px] text-outline">
            Casual privacy lock only — not encrypted authentication.
          </p>
        )}

        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              disabled={cooldownSeconds > 0}
              onClick={() => handleDigit(d)}
              className="touch-target rounded-xl bg-surface-container-low font-mono text-lg font-semibold text-on-surface transition active:scale-95 active:bg-surface-container-high disabled:opacity-45"
            >
              {d}
            </button>
          ))}
          <div />
          <button
            type="button"
            disabled={cooldownSeconds > 0}
            onClick={() => handleDigit("0")}
            className="touch-target rounded-xl bg-surface-container-low font-mono text-lg font-semibold text-on-surface transition active:scale-95 active:bg-surface-container-high disabled:opacity-45"
          >
            0
          </button>
          <button
            type="button"
            disabled={cooldownSeconds > 0}
            onClick={handleBackspace}
            aria-label="Delete digit"
            className="touch-target flex items-center justify-center rounded-xl bg-surface-container-low text-on-surface-variant transition active:scale-95 active:bg-surface-container-high disabled:opacity-45"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        {failedAttempts >= 3 && (
          <button
            type="button"
            onClick={handleRecoveryReset}
            className="mt-4 text-[11px] font-medium text-on-surface-variant underline"
          >
            Forgot PIN? Reset local lock &amp; data
          </button>
        )}
      </div>
    </div>
  );
}
