import {
  assertValidStorageOperationContext,
  validateStorageOperationContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import {
  readScopedItemStrict,
  removeScopedItemStrict,
  writeScopedItemStrict,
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
  const readRes = readScopedItemStrict("pinLockState", validCtx);
  if (!readRes.ok) {
    throw new Error(readRes.error || "pin_lock_read_failed");
  }
  const raw = readRes.value ?? null;
  const { state, needsPersist } = normalizePinLockState(raw, nowMs);
  if (needsPersist) {
    if (state.failedAttempts === 0 && state.cooldownUntil === 0) {
      const rmRes = removeScopedItemStrict("pinLockState", validCtx);
      if (!rmRes.ok) {
        throw new Error(rmRes.error || "pin_lock_remove_failed");
      }
    } else {
      const wrRes = writeScopedItemStrict("pinLockState", validCtx, JSON.stringify(state));
      if (!wrRes.ok) {
        throw new Error(wrRes.error || "pin_lock_write_failed");
      }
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
    const rmRes = removeScopedItemStrict("pinLockState", validCtx);
    if (!rmRes.ok) {
      throw new Error(rmRes.error || "pin_lock_remove_failed");
    }
    return;
  }
  const wrRes = writeScopedItemStrict("pinLockState", validCtx, JSON.stringify(next));
  if (!wrRes.ok) {
    throw new Error(wrRes.error || "pin_lock_write_failed");
  }
}

export function clearPinLockState(ctx: StorageOperationContext): void {
  const validCtx = assertValidStorageOperationContext(ctx);
  const rmRes = removeScopedItemStrict("pinLockState", validCtx);
  if (!rmRes.ok) {
    throw new Error(rmRes.error || "pin_lock_remove_failed");
  }
}

export type PinRecoveryResult =
  | { ok: true; scope: "demo" | "account" | "unauth_local" }
  | { ok: false; error: string };

/**
 * Shared namespace-isolated PIN recovery action invoked directly by `PinLockOverlay`.
 * - Invalid/missing context: performs ZERO deletions and fails closed.
 * - `demo`: invokes `onResetDemo()` only (never touches account, legacy, quarantine, or backups).
 * - `account` / `unauth_local`: removes ONLY that exact context's `mainState` and `pinLockState`.
 *
 * NOTE: The 4-digit PIN is a casual local convenience lock — NOT authentication or encryption.
 */
export function executePinRecovery(
  ctx: StorageOperationContext | null | undefined,
  options?: { onResetDemo?: () => boolean }
): PinRecoveryResult {
  const validated = validateStorageOperationContext(ctx);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }
  const validCtx = validated.context;
  if (validCtx.kind === "demo") {
    const ok = options?.onResetDemo ? options.onResetDemo() : false;
    return ok ? { ok: true, scope: "demo" } : { ok: false, error: "demo_reset_failed" };
  }
  const rmMain = removeScopedItemStrict("mainState", validCtx);
  if (!rmMain.ok) {
    return { ok: false, error: rmMain.error || "main_state_remove_failed" };
  }
  const rmPin = removeScopedItemStrict("pinLockState", validCtx);
  if (!rmPin.ok) {
    return { ok: false, error: rmPin.error || "pin_lock_remove_failed" };
  }
  return { ok: true, scope: validCtx.kind };
}
