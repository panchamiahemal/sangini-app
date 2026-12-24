"use client";

import React, { useState, useEffect } from "react";
import { Lock, Delete } from "lucide-react";
import { useSangini } from "@/lib/store";
import {
  readNamespacedItem,
  removeNamespacedItem,
  writeNamespacedItem,
} from "@/lib/persistence";

interface PersistedPinLockState {
  failedAttempts: number;
  cooldownUntil: number; // epoch ms
}

function readPinLockState(): PersistedPinLockState {
  try {
    const raw = readNamespacedItem("pinLockState");
    if (!raw) return { failedAttempts: 0, cooldownUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<PersistedPinLockState>;
    const cooldownUntil =
      typeof parsed.cooldownUntil === "number" && parsed.cooldownUntil > Date.now()
        ? parsed.cooldownUntil
        : 0;
    const failedAttempts =
      typeof parsed.failedAttempts === "number" && parsed.failedAttempts >= 0
        ? Math.floor(parsed.failedAttempts)
        : 0;
    return { failedAttempts, cooldownUntil };
  } catch {
    return { failedAttempts: 0, cooldownUntil: 0 };
  }
}

function writePinLockState(next: PersistedPinLockState): void {
  writeNamespacedItem("pinLockState", JSON.stringify(next));
}

export function PinLockOverlay() {
  const { isLocked, isDemoMode, unlockApp, resetDemoData, exitDemoMode } =
    useSangini();
  const [pin, setPin] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const cooldownSeconds = Math.max(0, Math.ceil((cooldownUntil - nowMs) / 1000));

  // Hydrate persisted cooldown on mount / lock change (survives page reload)
  useEffect(() => {
    if (!isLocked) return;
    const saved = readPinLockState();
    setFailedAttempts(saved.failedAttempts);
    setCooldownUntil(saved.cooldownUntil);
    setNowMs(Date.now());
  }, [isLocked]);

  // Tick every second while cooldown is active; clear when expired
  useEffect(() => {
    if (cooldownUntil <= 0) return;
    const id = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= cooldownUntil) {
        setCooldownUntil(0);
        writePinLockState({ failedAttempts: 0, cooldownUntil: 0 });
        setFailedAttempts(0);
        setErrorMsg(null);
      }
    }, 500);
    return () => clearInterval(id);
  }, [cooldownUntil]);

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
          const until = Date.now() + 30_000;
          setCooldownUntil(until);
          setNowMs(Date.now());
          writePinLockState({ failedAttempts: nextAttempts, cooldownUntil: until });
          setErrorMsg(
            "Too many attempts. Please wait 30 seconds before trying again."
          );
        } else {
          writePinLockState({ failedAttempts: nextAttempts, cooldownUntil: 0 });
          setErrorMsg("Incorrect PIN. Please try again.");
        }
        setTimeout(() => setPin(""), 350);
      } else {
        setPin("");
        setFailedAttempts(0);
        setCooldownUntil(0);
        setErrorMsg(null);
        removeNamespacedItem("pinLockState");
      }
    }
  };

  const handleBackspace = () => {
    if (cooldownSeconds > 0) return;
    setPin((prev) => prev.slice(0, -1));
    setErrorMsg(null);
  };

  const handleRecovery = () => {
    if (isDemoMode) {
      if (window.confirm("Reset Demo Mode data and unlock?")) {
        resetDemoData();
        exitDemoMode();
      }
      return;
    }
    if (
      window.confirm(
        "Remove the local privacy PIN and clear personal browser storage on this device?"
      )
    ) {
      removeNamespacedItem("mainState", "normal");
      removeNamespacedItem("pinLockState", "normal");
      window.location.href = "/";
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
            onClick={handleRecovery}
            className="mt-4 text-[11px] font-medium text-on-surface-variant underline"
          >
            Forgot PIN? Reset local lock &amp; data
          </button>
        )}
      </div>
    </div>
  );
}
