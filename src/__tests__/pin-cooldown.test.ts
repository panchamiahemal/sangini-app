import { describe, it, expect, beforeEach } from "vitest";
import {
  clearPinLockState,
  computeRemainingCooldownSeconds,
  PIN_COOLDOWN_MS,
  PIN_MAX_FAILED_ATTEMPTS,
  readPinLockState,
  recordFailedPinAttempt,
  writePinLockState,
} from "@/lib/pinLock";
import { UNAUTH_LOCAL_STORAGE_CONTEXT } from "@/lib/auth/storageContext";
import { setActiveStorageMode, writeNamespacedItem } from "@/lib/persistence";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
}

describe("Phase 2.1.2 — PIN cooldown persistence & expiry reset", () => {
  beforeEach(() => {
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage: createMemoryStorage(),
      sessionStorage: createMemoryStorage(),
      dispatchEvent: () => true,
    };
    setActiveStorageMode("normal");
  });

  it("Test A: four incorrect attempts do not trigger cooldown", () => {
    const t0 = 1_700_000_000_000;
    let state = readPinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, t0);
    for (let i = 1; i <= 4; i++) {
      const res = recordFailedPinAttempt(state, t0);
      expect(res.triggeredCooldown).toBe(false);
      expect(res.next.failedAttempts).toBe(i);
      expect(res.next.cooldownUntil).toBe(0);
      state = res.next;
      writePinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, state);
    }
    expect(computeRemainingCooldownSeconds(state.cooldownUntil, t0)).toBe(0);
  });

  it("Test B: fifth incorrect attempt triggers exactly the configured 30s cooldown", () => {
    const t0 = 1_700_000_000_000;
    let state = readPinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, t0);
    for (let i = 0; i < PIN_MAX_FAILED_ATTEMPTS - 1; i++) {
      state = recordFailedPinAttempt(state, t0).next;
    }
    const fifth = recordFailedPinAttempt(state, t0);
    expect(fifth.triggeredCooldown).toBe(true);
    expect(fifth.next.failedAttempts).toBe(PIN_MAX_FAILED_ATTEMPTS);
    expect(fifth.next.cooldownUntil).toBe(t0 + PIN_COOLDOWN_MS);
    expect(computeRemainingCooldownSeconds(fifth.next.cooldownUntil, t0)).toBe(30);
  });

  it("Test C: reload while cooldown is active retains remaining cooldown", () => {
    const t0 = 1_700_000_000_000;
    writePinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, {
      failedAttempts: 5,
      cooldownUntil: t0 + PIN_COOLDOWN_MS,
    });
    const reloaded = readPinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, t0 + 12_000);
    expect(reloaded.failedAttempts).toBe(5);
    expect(reloaded.cooldownUntil).toBe(t0 + PIN_COOLDOWN_MS);
    expect(computeRemainingCooldownSeconds(reloaded.cooldownUntil, t0 + 12_000)).toBe(18);
  });

  it("Test D: reload after cooldown expiry resets BOTH failedAttempts and cooldownUntil to zero", () => {
    const t0 = 1_700_000_000_000;
    writePinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, {
      failedAttempts: 5,
      cooldownUntil: t0 + PIN_COOLDOWN_MS,
    });
    const afterExpiry = readPinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, t0 + PIN_COOLDOWN_MS + 1);
    expect(afterExpiry.failedAttempts).toBe(0);
    expect(afterExpiry.cooldownUntil).toBe(0);

    // Persisted record is cleared too so subsequent reads stay reset
    const reread = readPinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, t0 + PIN_COOLDOWN_MS + 5_000);
    expect(reread).toEqual({ failedAttempts: 0, cooldownUntil: 0 });
  });

  it("Test E: incorrect PIN after cooldown expiry counts as attempt #1 of a new window", () => {
    const t0 = 1_700_000_000_000;
    const expired = {
      failedAttempts: 5,
      cooldownUntil: t0 + PIN_COOLDOWN_MS,
    };
    const nextTry = recordFailedPinAttempt(expired, t0 + PIN_COOLDOWN_MS + 500);
    expect(nextTry.triggeredCooldown).toBe(false);
    expect(nextTry.next.failedAttempts).toBe(1);
    expect(nextTry.next.cooldownUntil).toBe(0);
  });

  it("Test F: clearPinLockState resets attempts and cooldown cleanly on unlock", () => {
    const t0 = 1_700_000_000_000;
    writePinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, { failedAttempts: 4, cooldownUntil: 0 });
    clearPinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT);
    expect(readPinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, t0)).toEqual({
      failedAttempts: 0,
      cooldownUntil: 0,
    });
  });

  it("Test G: corrupted or malformed persisted cooldown recovers safely without permanent lockout", () => {
    const t0 = 1_700_000_000_000;
    const corruptSamples = [
      "{bad-json",
      "null",
      "[]",
      JSON.stringify({ failedAttempts: -3, cooldownUntil: "later" }),
      JSON.stringify({ failedAttempts: 99, cooldownUntil: 0 }),
    ];
    for (const sample of corruptSamples) {
      writeNamespacedItem("pinLockState", sample);
      const recovered = readPinLockState(UNAUTH_LOCAL_STORAGE_CONTEXT, t0);
      expect(recovered).toEqual({ failedAttempts: 0, cooldownUntil: 0 });
    }
  });
});
