import {
  type PersonalStorageContext,
  type StorageOperationContext,
  validatePersonalStorageContext,
} from "@/lib/auth/storageContext";
import {
  readScopedItemStrict,
  removeScopedItemStrict,
  writeScopedItemStrict,
  type NamespacedKey,
} from "@/lib/persistence";

export const BACKUP_FORMAT = "sangini-local-backup-v1" as const;
export const BACKUP_VERSION = 1 as const;
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024; // 5 MB safety limit

export const BACKUP_MODULE_KEYS: readonly NamespacedKey[] = [
  "mainState",
  "groceryList",
  "mealPlan",
  "organizerDailyUsage",
  "organizerTodayScans",
  "organizerHistory",
  "pinLockState",
] as const;

const ALLOWED_KEY_SET = new Set<string>(BACKUP_MODULE_KEYS);

export interface SanginiLocalBackupV1 {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  /** Short non-reversible fingerprint to warn if restoring across different accounts. */
  accountFingerprint: string;
  modules: Partial<Record<NamespacedKey, string | null>>;
}

function assertAccountContext(
  ctx: StorageOperationContext | null | undefined
): Extract<PersonalStorageContext, { kind: "account" }> {
  if (!ctx || ctx.kind !== "account") {
    throw new Error("backup_requires_account_context");
  }
  const validated = validatePersonalStorageContext(ctx);
  if (!validated.ok || validated.context.kind !== "account") {
    throw new Error("invalid_account_scope");
  }
  return validated.context;
}

/**
 * Computes a short non-reversible hex fingerprint of an accountId without ever
 * writing the raw accountId into exported backup files.
 */
export async function computeAccountFingerprint(accountId: string): Promise<string> {
  const input = `sangini-backup-scope:${accountId.trim()}`;
  const bytes = new TextEncoder().encode(input);
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .slice(0, 8)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Deterministic fallback for restricted non-subtle contexts (still non-reversible)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < bytes.length; i += 1) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= bytes[bytes.length - 1 - i];
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

/**
 * Exports all 7 personal storage modules for the currently authenticated account ONLY.
 * Never exports Demo Mode, unauthenticated prototype, or another account's records.
 */
export async function exportAccountBackup(
  ctx: StorageOperationContext
): Promise<{ backup: SanginiLocalBackupV1; json: string; filename: string }> {
  const acctCtx = assertAccountContext(ctx);
  const modules: Partial<Record<NamespacedKey, string | null>> = {};

  for (const key of BACKUP_MODULE_KEYS) {
    const res = readScopedItemStrict(key, acctCtx);
    if (!res.ok) {
      throw new Error(res.error || `backup_read_failed:${key}`);
    }
    modules[key] = res.value ?? null;
  }

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");

  const backup: SanginiLocalBackupV1 = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    accountFingerprint: await computeAccountFingerprint(acctCtx.accountId),
    modules,
  };

  return {
    backup,
    json: JSON.stringify(backup, null, 2),
    filename: `sangini-backup-${y}-${m}-${d}.json`,
  };
}

export type ParseBackupResult =
  | {
      ok: true;
      backup: SanginiLocalBackupV1;
      differentAccount: boolean;
      populatedModules: NamespacedKey[];
    }
  | {
      ok: false;
      error:
        | "backup_too_large"
        | "invalid_json"
        | "invalid_format"
        | "invalid_version"
        | "invalid_modules"
        | "unexpected_module_key"
        | "invalid_module_value"
        | "invalid_main_state"
        | "backup_requires_account_context"
        | "invalid_account_scope";
    };

/**
 * Strictly validates a backup JSON string before any local storage write occurs.
 */
export async function parseAndValidateBackup(
  rawJson: string,
  currentCtx: StorageOperationContext
): Promise<ParseBackupResult> {
  let acctCtx: Extract<PersonalStorageContext, { kind: "account" }>;
  try {
    acctCtx = assertAccountContext(currentCtx);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    return {
      ok: false,
      error:
        msg === "invalid_account_scope"
          ? "invalid_account_scope"
          : "backup_requires_account_context",
    };
  }

  const byteLen = new TextEncoder().encode(rawJson).byteLength;
  if (byteLen > MAX_BACKUP_BYTES) {
    return { ok: false, error: "backup_too_large" };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "invalid_json" };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "invalid_format" };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== BACKUP_FORMAT) {
    return { ok: false, error: "invalid_format" };
  }
  if (obj.version !== BACKUP_VERSION) {
    return { ok: false, error: "invalid_version" };
  }
  if (
    !obj.modules ||
    typeof obj.modules !== "object" ||
    Array.isArray(obj.modules)
  ) {
    return { ok: false, error: "invalid_modules" };
  }

  const rawModules = obj.modules as Record<string, unknown>;
  const safeModules: Partial<Record<NamespacedKey, string | null>> = {};
  const populatedModules: NamespacedKey[] = [];

  for (const key of Object.keys(rawModules)) {
    if (!ALLOWED_KEY_SET.has(key)) {
      return { ok: false, error: "unexpected_module_key" };
    }
    const val = rawModules[key];
    if (val !== null && typeof val !== "string") {
      return { ok: false, error: "invalid_module_value" };
    }
    const typedKey = key as NamespacedKey;
    safeModules[typedKey] = val;
    if (typeof val === "string") {
      populatedModules.push(typedKey);
    }
  }

  if (typeof safeModules.mainState === "string") {
    try {
      const mainParsed = JSON.parse(safeModules.mainState) as unknown;
      if (
        !mainParsed ||
        typeof mainParsed !== "object" ||
        Array.isArray(mainParsed) ||
        !(mainParsed as Record<string, unknown>).profile ||
        typeof (mainParsed as Record<string, unknown>).profile !== "object" ||
        !Array.isArray((mainParsed as Record<string, unknown>).expenses)
      ) {
        return { ok: false, error: "invalid_main_state" };
      }
    } catch {
      return { ok: false, error: "invalid_main_state" };
    }
  }

  const currentFp = await computeAccountFingerprint(acctCtx.accountId);
  const incomingFp =
    typeof obj.accountFingerprint === "string" ? obj.accountFingerprint : "";
  const differentAccount = Boolean(incomingFp && incomingFp !== currentFp);

  return {
    ok: true,
    differentAccount,
    populatedModules,
    backup: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt:
        typeof obj.exportedAt === "string" ? obj.exportedAt : new Date().toISOString(),
      accountFingerprint: incomingFp,
      modules: safeModules,
    },
  };
}

/**
 * Restores a validated backup strictly into the current authenticated account namespace.
 * Never touches Demo Mode, unscoped legacy keys, or any other account namespace.
 */
export function restoreAccountBackup(
  ctx: StorageOperationContext,
  backup: SanginiLocalBackupV1
): { ok: true; restoredKeys: NamespacedKey[] } | { ok: false; error: string } {
  let acctCtx: Extract<PersonalStorageContext, { kind: "account" }>;
  try {
    acctCtx = assertAccountContext(ctx);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "backup_requires_account_context",
    };
  }

  const restoredKeys: NamespacedKey[] = [];
  for (const key of BACKUP_MODULE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(backup.modules, key)) continue;
    const val = backup.modules[key];
    if (val === null) {
      const rm = removeScopedItemStrict(key, acctCtx);
      if (!rm.ok) {
        return { ok: false, error: rm.error || `restore_remove_failed:${key}` };
      }
      restoredKeys.push(key);
    } else if (typeof val === "string") {
      const wr = writeScopedItemStrict(key, acctCtx, val);
      if (!wr.ok) {
        return { ok: false, error: wr.error || `restore_write_failed:${key}` };
      }
      restoredKeys.push(key);
    }
  }
  return { ok: true, restoredKeys };
}

/**
 * Shares the backup file via native Android/iOS Share Sheet (WhatsApp / Drive) when supported,
 * otherwise triggers a standard browser file download.
 */
export async function shareOrDownloadBackup(
  json: string,
  filename: string
): Promise<"shared" | "downloaded"> {
  const blob = new Blob([json], { type: "application/json" });
  const file = new File([blob], filename, { type: "application/json" });

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function"
  ) {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "Sangini Local Backup",
          text: "Sangini household backup file (keep privately in your Drive or WhatsApp).",
        });
        return "shared";
      }
    } catch (err) {
      // If user explicitly cancelled the share sheet, do not force an extra download popup
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
