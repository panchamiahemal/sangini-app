"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Lock, Delete } from "lucide-react";
import { useSangini } from "@/lib/store";
import { validateStorageOperationContext } from "@/lib/auth/storageContext";
import {
  clearPinLockState,
  computeRemainingCooldownSeconds,
  executePinRecovery,
  readPinLockState,
  recordFailedPinAttempt,
  writePinLockState,
} from "@/lib/pinLock";

export function PinLockOverlay() {
  const { isLocked, isDemoMode, storageContext, unlockApp, resetDemoData, exitDemoMode } =
    useSangini();
  const [pin, setPin] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const cooldownSeconds = computeRemainingCooldownSeconds(cooldownUntil, nowMs);

  const syncFromStorage = useCallback(() => {
    const current = Date.now();
    const saved = readPinLockState(storageContext, current);
    setFailedAttempts(saved.failedAttempts);
    setCooldownUntil(saved.cooldownUntil);
    setNowMs(current);
    if (saved.cooldownUntil === 0) {
      setErrorMsg((prev) =>
        prev && prev.includes("Too many attempts") ? null : prev
      );
    }
  }, [storageContext]);

  // Hydrate persisted cooldown on mount / lock change (survives page reload)
  useEffect(() => {
    if (!isLocked) return;
    syncFromStorage();
  }, [isLocked, syncFromStorage]);

  // Also refresh when app/tab resumes from background (handles expired cooldown on resume)
  useEffect(() => {
    if (!isLocked) return;
    const handleResume = () => {
      if (document.visibilityState === "visible") {
        syncFromStorage();
      }
    };
    document.addEventListener("visibilitychange", handleResume);
    window.addEventListener("focus", handleResume);
    return () => {
      document.removeEventListener("visibilitychange", handleResume);
      window.removeEventListener("focus", handleResume);
    };
  }, [isLocked, syncFromStorage]);

  // Tick every 500ms while cooldown is active; clear BOTH fields when expired
  useEffect(() => {
    if (cooldownUntil <= 0) return;
    const id = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= cooldownUntil) {
        clearPinLockState(storageContext);
        setCooldownUntil(0);
        setFailedAttempts(0);
        setErrorMsg(null);
      }
    }, 500);
    return () => clearInterval(id);
  }, [cooldownUntil, storageContext]);

  if (!isLocked) return null;

  const handleDigit = (digit: string) => {
    if (pin.length >= 4) return;
    const current = Date.now();
    const persisted = readPinLockState(storageContext, current);
    if (computeRemainingCooldownSeconds(persisted.cooldownUntil, current) > 0) {
      setFailedAttempts(persisted.failedAttempts);
      setCooldownUntil(persisted.cooldownUntil);
      setNowMs(current);
      return;
    }

    const next = pin + digit;
    setPin(next);
    setErrorMsg(null);

    if (next.length === 4) {
      const ok = unlockApp(next);
      if (!ok) {
        const { next: updated, triggeredCooldown } = recordFailedPinAttempt(
          persisted,
          current
        );
        writePinLockState(storageContext, updated);
        setFailedAttempts(updated.failedAttempts);
        setCooldownUntil(updated.cooldownUntil);
        setNowMs(current);
        if (triggeredCooldown) {
          setErrorMsg(
            "Too many attempts. Please wait 30 seconds before trying again."
          );
        } else {
          setErrorMsg("Incorrect PIN. Please try again.");
        }
        setTimeout(() => setPin(""), 350);
      } else {
        setPin("");
        setFailedAttempts(0);
        setCooldownUntil(0);
        setErrorMsg(null);
        clearPinLockState(storageContext);
      }
    }
  };

  const handleBackspace = () => {
    if (cooldownSeconds > 0) return;
    setPin((prev) => prev.slice(0, -1));
    setErrorMsg(null);
  };

  const handleRecovery = () => {
    const validated = validateStorageOperationContext(storageContext);
    if (!validated.ok) {
      setErrorMsg("Unable to reset local lock safely because account scope is invalid.");
      return;
    }
    const validCtx = validated.context;
    const promptText =
      validCtx.kind === "demo" || isDemoMode
        ? "Reset Demo Mode data and unlock?"
        : validCtx.kind === "account"
        ? "Remove the local privacy PIN and clear saved browser data for this account only on this device?"
        : "Remove the local privacy PIN and clear legacy unscoped browser storage on this device?";
    if (!window.confirm(promptText)) {
      return;
    }
    const res = executePinRecovery(validCtx, {
      onResetDemo: () => {
        const ok = resetDemoData();
        if (ok) {
          exitDemoMode();
        }
        return ok;
      },
    });
    if (!res.ok) {
      setErrorMsg(`Unable to reset local lock safely (${res.error}).`);
      return;
    }
    if (res.scope !== "demo") {
      window.location.href = "/";
    }
  };

  return (
    <div className="sangini-backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-primary/95 px-4">
      <div className="sangini-modal-enter w-full max-w-[360px] rounded-2xl bg-surface-container-lowest p-6 text-center shadow-2xl">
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
              className={`h-4 w-4 rounded-full border-2 transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                errorMsg
                  ? "border-error bg-error scale-105"
                  : pin.length > i
                  ? "border-primary bg-primary scale-105"
                  : "border-outline-variant bg-transparent scale-100"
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
