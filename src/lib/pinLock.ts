import {
  assertValidStorageOperationContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import {
  readScopedItem,
  removeScopedItem,
  writeScopedItem,
} from "@/lib/persistence";

export const PIN_MAX_FAILED_ATTEMPTS = 5;
export const PIN_COOLDOWN_MS = 30_000;

export interface PersistedPinLockState {
  failedAttempts: number;
  cooldownUntil: number; // epoch ms (0 when inactive)
}

export const EMPTY_PIN_LOCK_STATE: PersistedPinLockState = {
  failedAttempts: 0,
  cooldownUntil: 0,
};

/**
 * Pure normalizer for persisted PIN lock state.
 * - Handles null/corrupted/malformed values safely without permanent lockout.
 * - If a cooldown timestamp has expired (`nowMs >= cooldownUntil`), resets BOTH
 *   `failedAttempts` AND `cooldownUntil` to 0 so the next failure starts a fresh window.
 */
export function normalizePinLockState(
  raw: string | null,
  nowMs: number = Date.now()
): { state: PersistedPinLockState; needsPersist: boolean } {
  if (!raw) {
    return { state: { ...EMPTY_PIN_LOCK_STATE }, needsPersist: false };
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { state: { ...EMPTY_PIN_LOCK_STATE }, needsPersist: true };
    }
    const obj = parsed as Partial<PersistedPinLockState>;
    const rawAttempts =
      typeof obj.failedAttempts === "number" &&
      Number.isFinite(obj.failedAttempts) &&
      obj.failedAttempts >= 0
        ? Math.floor(obj.failedAttempts)
        : 0;
    const rawCooldown =
      typeof obj.cooldownUntil === "number" &&
      Number.isFinite(obj.cooldownUntil) &&
      obj.cooldownUntil >= 0
        ? obj.cooldownUntil
        : 0;

    // Detect malformed fields
    const malformed =
      rawAttempts !== obj.failedAttempts || rawCooldown !== obj.cooldownUntil;

    // Cooldown expired => reset BOTH failedAttempts and cooldownUntil
    if (rawCooldown > 0 && nowMs >= rawCooldown) {
      return { state: { ...EMPTY_PIN_LOCK_STATE }, needsPersist: true };
    }

    // Clamp impossible persisted failure count without active cooldown (defensive recovery)
    if (rawCooldown === 0 && rawAttempts >= PIN_MAX_FAILED_ATTEMPTS) {
      return { state: { ...EMPTY_PIN_LOCK_STATE }, needsPersist: true };
    }

    return {
      state: { failedAttempts: rawAttempts, cooldownUntil: rawCooldown },
      needsPersist: malformed,
    };
  } catch {
    return { state: { ...EMPTY_PIN_LOCK_STATE }, needsPersist: true };
  }
}

export function computeRemainingCooldownSeconds(
  cooldownUntil: number,
  nowMs: number = Date.now()
): number {
  if (!Number.isFinite(cooldownUntil) || cooldownUntil <= nowMs) return 0;
  return Math.max(0, Math.ceil((cooldownUntil - nowMs) / 1000));
}

/**
 * Pure failure transition.
 * If an active cooldown exists, returns it unchanged.
 * If a previous cooldown has expired, resets to 0 first so this failure counts as attempt #1.
 */
export function recordFailedPinAttempt(
  current: PersistedPinLockState,
  nowMs: number = Date.now()
): { next: PersistedPinLockState; triggeredCooldown: boolean } {
  if (current.cooldownUntil > 0 && nowMs < current.cooldownUntil) {
    return { next: current, triggeredCooldown: false };
  }

  const baseAttempts =
    current.cooldownUntil > 0 && nowMs >= current.cooldownUntil
      ? 0
      : current.failedAttempts >= PIN_MAX_FAILED_ATTEMPTS
      ? 0
      : Math.max(0, Math.floor(current.failedAttempts));

  const nextAttempts = baseAttempts + 1;
  if (nextAttempts >= PIN_MAX_FAILED_ATTEMPTS) {
    return {
      next: {
        failedAttempts: nextAttempts,
        cooldownUntil: nowMs + PIN_COOLDOWN_MS,
      },
      triggeredCooldown: true,
    };
  }

  return {
    next: {
      failedAttempts: nextAttempts,
      cooldownUntil: 0,
    },
    triggeredCooldown: false,
  };
}

export function readPinLockState(
  ctx: StorageOperationContext,
  nowMs: number = Date.now()
): PersistedPinLockState {
  const validCtx = assertValidStorageOperationContext(ctx);
  const raw = readScopedItem("pinLockState", validCtx);
  const { state, needsPersist } = normalizePinLockState(raw, nowMs);
  if (needsPersist) {
    if (state.failedAttempts === 0 && state.cooldownUntil === 0) {
      removeScopedItem("pinLockState", validCtx);
    } else {
      writeScopedItem("pinLockState", validCtx, JSON.stringify(state));
    }
  }
  return state;
}

export function writePinLockState(
  ctx: StorageOperationContext,
  next: PersistedPinLockState
): void {
  const validCtx = assertValidStorageOperationContext(ctx);
  if (next.failedAttempts === 0 && next.cooldownUntil === 0) {
    removeScopedItem("pinLockState", validCtx);
    return;
  }
  writeScopedItem("pinLockState", validCtx, JSON.stringify(next));
}

export function clearPinLockState(ctx: StorageOperationContext): void {
  const validCtx = assertValidStorageOperationContext(ctx);
  removeScopedItem("pinLockState", validCtx);
}
