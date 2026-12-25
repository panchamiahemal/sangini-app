/**
 * Central mode-aware persistence layer.
 * Isolates all user-specific localStorage records between Normal and Demo modes,
 * handles versioned, fail-safe legacy migration with read-back verification,
 * backup-before-delete, ambiguous-data quarantine, and wraps app-wide keys.
 */

import {
  validatePersonalStorageContext,
  validateStorageOperationContext,
  type PersonalStorageContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";

export type StorageMode = "normal" | "demo";

export const ACTIVE_MODE_KEY = "sangini_active_mode";
export const MODE_CHANGE_EVENT = "sangini-mode-changed";

export const STORAGE_SCHEMA_VERSION = 2;
export const MIGRATION_META_KEY = "sangini_storage_migration_v2";
export const LEGACY_QUARANTINE_KEY = "sangini_legacy_quarantine_v2";
export const LEGACY_BACKUP_PREFIX = "sangini_legacy_backup_v2_";
export const QUARANTINE_CHANGE_EVENT = "sangini-quarantine-changed";

export const CLEAN_START_VERSION = 1;
export const CLEAN_START_META_KEY = "sangini_clean_start_v1";
export const CLEAN_START_LOCK_NAME = "sangini-clean-start-v1";

export type CleanStartStatus =
  | "not_started"
  | "in_progress"
  | "completed"
  | "failed";

export interface CleanStartMeta {
  version: number;
  status: CleanStartStatus;
  startedAt: string;
  completedAt?: string;
  failedAt?: string;
  failedKey?: string;
  lastError?: string;
  removedKeys: string[];
}

export type CleanStartMetaReadResult =
  | { state: "absent" }
  | { state: "valid"; meta: CleanStartMeta }
  | { state: "corrupt"; error: string }
  | { state: "read_error"; error: string };

export type ResolveStorageKeyResult =
  | { ok: true; storageKey: string }
  | { ok: false; error: "invalid_account_scope" };

export interface CleanStartReport {
  ok: boolean;
  status: CleanStartStatus;
  hydrationAllowed: boolean;
  ran: boolean;
  recoveredFromPartial: boolean;
  removedKeys: string[];
  error?: string;
  failedKey?: string;
  meta: CleanStartMeta;
}

export interface StorageNamespace {
  mode: StorageMode;
  accountId?: string | null;
}

export const STORAGE_KEYS = {
  mainState: {
    normal: "sangini_pwa_state_v1",
    demo: "sangini_demo_state_v1",
  },
  groceryList: {
    normal: "sangini_grocery_list_v1",
    demo: "sangini_demo_grocery_list_v1",
  },
  mealPlan: {
    normal: "sangini_meal_plan_v1",
    demo: "sangini_demo_meal_plan_v1",
  },
  organizerDailyUsage: {
    normal: "sangini_organizer_daily_usage",
    demo: "sangini_demo_organizer_daily_usage",
  },
  organizerTodayScans: {
    normal: "sangini_organizer_today_scans",
    demo: "sangini_demo_organizer_today_scans",
  },
  organizerHistory: {
    normal: "sangini_organizer_history",
    demo: "sangini_demo_organizer_history",
  },
  pinLockState: {
    normal: "sangini_pin_lock_state_v1",
    demo: "sangini_demo_pin_lock_state_v1",
  },
} as const;

export type NamespacedKey = keyof typeof STORAGE_KEYS;

// App-wide non-personal keys (kept intentionally un-namespaced)
export const APP_KEYS = {
  firstVisitTs: "sangini_first_visit_ts",
  actionCount: "sangini_action_count",
  feedbackDismissedUntil: "sangini_feedback_dismissed_until",
} as const;

export type AppKey = keyof typeof APP_KEYS;

export type QuarantineReason =
  | "ambiguous_legacy_origin"
  | "corrupted_legacy_data";

export interface QuarantinedEntry {
  key: NamespacedKey;
  legacyStorageKey: string;
  rawValue: string;
  reason: QuarantineReason;
  detectedAt: string;
}

export type LegacyQuarantineMap = Partial<Record<NamespacedKey, QuarantinedEntry>>;

export type MigrationStatus =
  | "not_started"
  | "in_progress"
  | "completed"
  | "failed";

export interface MigrationMeta {
  version: number;
  status: MigrationStatus;
  startedAt: string;
  completedAt?: string;
  failedAt?: string;
  failedStep?: string;
  lastError?: string;
  migratedToNormal: NamespacedKey[];
  migratedToDemo: NamespacedKey[];
  quarantinedKeys: NamespacedKey[];
  backedUpKeys: NamespacedKey[];
}

export interface MigrationReport {
  ok: boolean;
  status: MigrationStatus;
  hydrationAllowed: boolean;
  ran: boolean;
  recoveredFromPartial: boolean;
  error?: string;
  failedStep?: string;
  meta: MigrationMeta;
}

export interface StorageOpResult<T = undefined> {
  ok: boolean;
  value?: T;
  error?: string;
}

const ALL_NAMESPACED_KEYS: NamespacedKey[] = Object.keys(
  STORAGE_KEYS
) as NamespacedKey[];

const SATELLITE_KEYS: NamespacedKey[] = ALL_NAMESPACED_KEYS.filter(
  (k) => k !== "mainState"
);

function formatStorageError(err: unknown): string {
  if (err instanceof Error) {
    return `${err.name}: ${err.message}`;
  }
  return String(err || "unknown_storage_error");
}

function safeGetItem(key: string): StorageOpResult<string | null> {
  try {
    return { ok: true, value: window.localStorage.getItem(key) };
  } catch (err) {
    return { ok: false, error: formatStorageError(err) };
  }
}

/**
 * Write a value to localStorage, immediately read it back, and verify exact equality.
 */
function writeAndVerifyItem(key: string, value: string): StorageOpResult {
  try {
    window.localStorage.setItem(key, value);
  } catch (err) {
    return { ok: false, error: formatStorageError(err) };
  }
  const readBack = safeGetItem(key);
  if (!readBack.ok) {
    return { ok: false, error: `readback_failed:${readBack.error}` };
  }
  if (readBack.value !== value) {
    return { ok: false, error: "readback_mismatch" };
  }
  return { ok: true };
}

/**
 * Remove a key from localStorage, immediately read it back, and verify absence.
 */
function removeAndVerifyItem(key: string): StorageOpResult {
  try {
    window.localStorage.removeItem(key);
  } catch (err) {
    return { ok: false, error: formatStorageError(err) };
  }
  const readBack = safeGetItem(key);
  if (!readBack.ok) {
    return { ok: false, error: `verify_remove_read_failed:${readBack.error}` };
  }
  if (readBack.value !== null) {
    return { ok: false, error: "remove_verification_failed" };
  }
  return { ok: true };
}

export function getActiveStorageMode(): StorageMode {
  if (typeof window === "undefined") return "normal";
  try {
    return window.sessionStorage.getItem(ACTIVE_MODE_KEY) === "demo"
      ? "demo"
      : "normal";
  } catch {
    return "normal";
  }
}

export function isDemoModeActive(): boolean {
  return getActiveStorageMode() === "demo";
}

export function setActiveStorageMode(mode: StorageMode): void {
  if (typeof window === "undefined") return;
  try {
    if (mode === "demo") {
      window.sessionStorage.setItem(ACTIVE_MODE_KEY, "demo");
    } else {
      window.sessionStorage.removeItem(ACTIVE_MODE_KEY);
    }
    window.dispatchEvent(new CustomEvent(MODE_CHANGE_EVENT, { detail: mode }));
  } catch {
    // ignore storage errors
  }
}

/**
 * Validate a future authenticated account identifier for local namespace isolation.
 * Returns null when absent, blank, or invalid — never invents a fake account ID.
 */
export function normalizeAccountScope(accountId?: string | null): string | null {
  if (typeof accountId !== "string") return null;
  const trimmed = accountId.trim();
  if (!/^[a-zA-Z0-9_-]{3,64}$/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Explicit fail-closed storage key resolver.
 * - Demo Mode ALWAYS uses isolated `STORAGE_KEYS[key].demo` (never touches any account key).
 * - Normal Mode with `accountId` omitted (`undefined`) or `null` preserves existing unscoped keys.
 * - Normal Mode with an explicitly supplied INVALID `accountId` FAILS CLOSED (never falls back
 *   to unscoped Normal Mode storage!).
 */
export function resolveStorageKeyResult(
  key: NamespacedKey,
  explicitMode?: StorageMode,
  accountId?: string | null
): ResolveStorageKeyResult {
  const mode = explicitMode ?? getActiveStorageMode();
  if (mode === "demo") {
    return { ok: true, storageKey: STORAGE_KEYS[key].demo };
  }
  if (accountId === undefined || accountId === null) {
    return { ok: true, storageKey: STORAGE_KEYS[key].normal };
  }
  const normalizedAccount = normalizeAccountScope(accountId);
  if (!normalizedAccount) {
    return { ok: false, error: "invalid_account_scope" };
  }
  return {
    ok: true,
    storageKey: `sangini_acct_${normalizedAccount}_${STORAGE_KEYS[key].normal}`,
  };
}

/**
 * Resolve a storage key with full mode isolation and optional future account scoping.
 * Throws if an explicitly supplied `accountId` is invalid (fail closed).
 */
export function resolveStorageKey(
  key: NamespacedKey,
  explicitMode?: StorageMode,
  accountId?: string | null
): string {
  const res = resolveStorageKeyResult(key, explicitMode, accountId);
  if (!res.ok) {
    throw new Error(res.error);
  }
  return res.storageKey;
}

export function readNamespacedItemStrict(
  key: NamespacedKey,
  explicitMode?: StorageMode,
  accountId?: string | null
): StorageOpResult<string | null> {
  if (typeof window === "undefined") {
    return { ok: true, value: null };
  }
  const resolved = resolveStorageKeyResult(key, explicitMode, accountId);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }
  return safeGetItem(resolved.storageKey);
}

export function readNamespacedItem(
  key: NamespacedKey,
  explicitMode?: StorageMode,
  accountId?: string | null
): string | null {
  const res = readNamespacedItemStrict(key, explicitMode, accountId);
  return res.ok ? (res.value ?? null) : null;
}

export function writeNamespacedItem(
  key: NamespacedKey,
  value: string,
  explicitMode?: StorageMode,
  accountId?: string | null
): boolean {
  if (typeof window === "undefined") return false;
  const resolved = resolveStorageKeyResult(key, explicitMode, accountId);
  if (!resolved.ok) {
    return false;
  }
  try {
    window.localStorage.setItem(resolved.storageKey, value);
    return true;
  } catch {
    // ignore quota errors for non-migration writes
    return false;
  }
}

export function removeNamespacedItem(
  key: NamespacedKey,
  explicitMode?: StorageMode,
  accountId?: string | null
): boolean {
  if (typeof window === "undefined") return false;
  const resolved = resolveStorageKeyResult(key, explicitMode, accountId);
  if (!resolved.ok) {
    return false;
  }
  try {
    window.localStorage.removeItem(resolved.storageKey);
    return true;
  } catch {
    // ignore errors
    return false;
  }
}

/**
 * Strictly resolve a key for an authenticated account or Demo Mode.
 * - Rejects missing, null, undefined, `unauth_local`, and malformed `accountId` values.
 * - NEVER falls back to unscoped `STORAGE_KEYS[key].normal`.
 */
export function resolvePersonalStorageKeyResult(
  key: NamespacedKey,
  ctx: PersonalStorageContext | null | undefined
): ResolveStorageKeyResult {
  const validated = validatePersonalStorageContext(ctx);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }
  if (validated.context.kind === "demo") {
    return { ok: true, storageKey: STORAGE_KEYS[key].demo };
  }
  return resolveStorageKeyResult(key, "normal", validated.context.accountId);
}

/**
 * Strictly resolve a key for an explicit `StorageOperationContext`.
 * - `{ kind: "demo" }` -> `STORAGE_KEYS[key].demo`.
 * - `{ kind: "account"; accountId }` -> `sangini_acct_<id>_<normalKey>` (fails closed on invalid ID).
 * - `{ kind: "unauth_local" }` -> explicit pre-Stage-3.4.4 unauthenticated prototype key only.
 * - Missing/null/undefined/invalid -> fails closed (`invalid_account_scope`).
 */
export function resolveStorageOperationKeyResult(
  key: NamespacedKey,
  ctx: StorageOperationContext | null | undefined
): ResolveStorageKeyResult {
  const validated = validateStorageOperationContext(ctx);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }
  if (validated.context.kind === "demo") {
    return { ok: true, storageKey: STORAGE_KEYS[key].demo };
  }
  if (validated.context.kind === "account") {
    return resolveStorageKeyResult(key, "normal", validated.context.accountId);
  }
  return { ok: true, storageKey: STORAGE_KEYS[key].normal };
}

export function readPersonalItemStrict(
  key: NamespacedKey,
  ctx: PersonalStorageContext | null | undefined
): StorageOpResult<string | null> {
  // Always validate context FIRST — even during SSR / server-side execution
  const resolved = resolvePersonalStorageKeyResult(key, ctx);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }
  if (typeof window === "undefined") {
    return { ok: true, value: null };
  }
  return safeGetItem(resolved.storageKey);
}

export function readScopedItemStrict(
  key: NamespacedKey,
  ctx: StorageOperationContext | null | undefined
): StorageOpResult<string | null> {
  // Always validate context FIRST — even during SSR / server-side execution
  const resolved = resolveStorageOperationKeyResult(key, ctx);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }
  if (typeof window === "undefined") {
    return { ok: true, value: null };
  }
  return safeGetItem(resolved.storageKey);
}

export function writeScopedItemStrict(
  key: NamespacedKey,
  ctx: StorageOperationContext | null | undefined,
  value: string
): StorageOpResult {
  // Always validate context FIRST — even during SSR / server-side execution
  const resolved = resolveStorageOperationKeyResult(key, ctx);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }
  if (typeof window === "undefined") {
    return { ok: false, error: "storage_unavailable" };
  }
  try {
    window.localStorage.setItem(resolved.storageKey, value);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatStorageError(err) };
  }
}

export function removeScopedItemStrict(
  key: NamespacedKey,
  ctx: StorageOperationContext | null | undefined
): StorageOpResult {
  // Always validate context FIRST — even during SSR / server-side execution
  const resolved = resolveStorageOperationKeyResult(key, ctx);
  if (!resolved.ok) {
    return { ok: false, error: resolved.error };
  }
  if (typeof window === "undefined") {
    return { ok: false, error: "storage_unavailable" };
  }
  try {
    window.localStorage.removeItem(resolved.storageKey);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatStorageError(err) };
  }
}

export function readScopedItem(
  key: NamespacedKey,
  ctx: StorageOperationContext | null | undefined
): string | null {
  const res = readScopedItemStrict(key, ctx);
  if (!res.ok) {
    throw new Error(res.error || "storage_read_failed");
  }
  return res.value ?? null;
}

export function writeScopedItem(
  key: NamespacedKey,
  ctx: StorageOperationContext | null | undefined,
  value: string
): boolean {
  const res = writeScopedItemStrict(key, ctx, value);
  return res.ok;
}

export function removeScopedItem(
  key: NamespacedKey,
  ctx: StorageOperationContext | null | undefined
): boolean {
  const res = removeScopedItemStrict(key, ctx);
  return res.ok;
}

/**
 * Safely clear ONLY Demo Mode keys (`STORAGE_KEYS.*.demo`).
 * Never requires `sessionStorage` to authorize normal/account storage and NEVER touches
 * any `sangini_acct_*` or unscoped normal keys.
 */
export function clearDemoContextOnly(ctx: PersonalStorageContext): boolean {
  if (!ctx || ctx.kind !== "demo") {
    return false;
  }
  let allOk = true;
  for (const k of ALL_NAMESPACED_KEYS) {
    const resolved = resolvePersonalStorageKeyResult(k, ctx);
    if (!resolved.ok) {
      allOk = false;
      continue;
    }
    const res = removeAndVerifyItem(resolved.storageKey);
    if (!res.ok) {
      allOk = false;
    }
  }
  return allOk;
}

/**
 * Explicit allowlist of obsolete Sangini-owned localStorage keys cleared by the
 * one-time Stage 1 clean start. Never uses `localStorage.clear()` or touches
 * unrelated browser/third-party keys, PWA caches, or app configuration.
 */
export function getCleanStartTargetKeys(): string[] {
  const targets: string[] = [];
  for (const key of ALL_NAMESPACED_KEYS) {
    targets.push(STORAGE_KEYS[key].normal);
    targets.push(STORAGE_KEYS[key].demo);
  }
  targets.push(MIGRATION_META_KEY);
  targets.push(LEGACY_QUARANTINE_KEY);
  for (const key of ALL_NAMESPACED_KEYS) {
    targets.push(`${LEGACY_BACKUP_PREFIX}${key}`);
  }
  return targets;
}

const STRICT_ISO_8601_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

/**
 * Strict UTC ISO-8601 validation (matching `Date.prototype.toISOString()`).
 * Rejects loose strings accepted by `Date.parse()` such as "2026", "12/24/2026",
 * "December 24, 2026", missing timezone `Z`, or impossible calendar dates like
 * "2026-02-30T00:00:00.000Z".
 */
export function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !STRICT_ISO_8601_RE.test(value)) {
    return false;
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return false;
  const canonical = new Date(ms).toISOString();
  const normalizedInput = value.includes(".")
    ? value
    : value.replace(/Z$/, ".000Z");
  return canonical === normalizedInput;
}

/**
 * Strictly read & validate clean-start metadata.
 * Distinguishes genuinely absent (`null`) from unreadable (`read_error`) or malformed (`corrupt`).
 * Never interprets corrupted metadata as a first-time installation.
 */
export function readCleanStartMetaStrict(): CleanStartMetaReadResult {
  if (typeof window === "undefined") {
    return { state: "absent" };
  }
  const rawRes = safeGetItem(CLEAN_START_META_KEY);
  if (!rawRes.ok) {
    return {
      state: "read_error",
      error: rawRes.error || "clean_start_meta_read_error",
    };
  }
  if (rawRes.value === null || rawRes.value === undefined) {
    return { state: "absent" };
  }
  if (rawRes.value.trim().length === 0) {
    return { state: "corrupt", error: "clean_start_meta_empty" };
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(rawRes.value);
  } catch {
    return { state: "corrupt", error: "clean_start_meta_invalid_json" };
  }

  if (!parsedUnknown || typeof parsedUnknown !== "object" || Array.isArray(parsedUnknown)) {
    return { state: "corrupt", error: "clean_start_meta_not_object" };
  }

  const parsed = parsedUnknown as Record<string, unknown>;
  const validStatuses: CleanStartStatus[] = [
    "not_started",
    "in_progress",
    "completed",
    "failed",
  ];

  if (
    typeof parsed.version !== "number" ||
    !Number.isInteger(parsed.version) ||
    parsed.version <= 0
  ) {
    return { state: "corrupt", error: "clean_start_meta_invalid_version" };
  }
  if (
    typeof parsed.status !== "string" ||
    !validStatuses.includes(parsed.status as CleanStartStatus)
  ) {
    return { state: "corrupt", error: "clean_start_meta_invalid_status" };
  }
  if (!isValidIsoTimestamp(parsed.startedAt)) {
    return { state: "corrupt", error: "clean_start_meta_invalid_started_at" };
  }
  if (parsed.status === "completed" && !isValidIsoTimestamp(parsed.completedAt)) {
    return { state: "corrupt", error: "clean_start_meta_invalid_completed_at" };
  }
  if (parsed.completedAt !== undefined && !isValidIsoTimestamp(parsed.completedAt)) {
    return { state: "corrupt", error: "clean_start_meta_invalid_completed_at" };
  }
  if (parsed.failedAt !== undefined && !isValidIsoTimestamp(parsed.failedAt)) {
    return { state: "corrupt", error: "clean_start_meta_invalid_failed_at" };
  }
  if (
    !Array.isArray(parsed.removedKeys) ||
    parsed.removedKeys.some((k) => typeof k !== "string" || k.trim().length === 0)
  ) {
    return { state: "corrupt", error: "clean_start_meta_invalid_removed_keys" };
  }
  if (parsed.failedKey !== undefined && typeof parsed.failedKey !== "string") {
    return { state: "corrupt", error: "clean_start_meta_invalid_failed_key" };
  }
  if (parsed.lastError !== undefined && typeof parsed.lastError !== "string") {
    return { state: "corrupt", error: "clean_start_meta_invalid_last_error" };
  }

  return {
    state: "valid",
    meta: {
      version: parsed.version,
      status: parsed.status as CleanStartStatus,
      startedAt: parsed.startedAt,
      completedAt: parsed.completedAt as string | undefined,
      failedAt: parsed.failedAt as string | undefined,
      failedKey: parsed.failedKey as string | undefined,
      lastError: parsed.lastError as string | undefined,
      removedKeys: [...(parsed.removedKeys as string[])],
    },
  };
}

export function readCleanStartMeta(): CleanStartMeta | null {
  const res = readCleanStartMetaStrict();
  return res.state === "valid" ? res.meta : null;
}

/**
 * Strictly READ-ONLY verification of clean-start safety metadata for `account` and `demo`
 * startup paths.
 * - NEVER writes metadata, NEVER acquires a destructive cleanup path, NEVER deletes any key
 *   (unscoped legacy, Demo, quarantine, backups, or migration metadata).
 * - Fails closed if metadata is absent, corrupt, unreadable, outdated, or not `completed`.
 */
export function verifyCleanStartSafetyStateOnly(): CleanStartReport {
  const nowIso = new Date().toISOString();
  const baseMeta: CleanStartMeta = {
    version: CLEAN_START_VERSION,
    status: "not_started",
    startedAt: nowIso,
    removedKeys: [],
  };

  if (typeof window === "undefined") {
    return {
      ok: false,
      status: "not_started",
      hydrationAllowed: false,
      ran: false,
      recoveredFromPartial: false,
      removedKeys: [],
      error: "clean_start_unavailable",
      failedKey: CLEAN_START_META_KEY,
      meta: baseMeta,
    };
  }

  const metaCheck = readCleanStartMetaStrict();
  if (metaCheck.state === "absent") {
    return {
      ok: false,
      status: "not_started",
      hydrationAllowed: false,
      ran: false,
      recoveredFromPartial: false,
      removedKeys: [],
      error: "clean_start_not_completed",
      failedKey: CLEAN_START_META_KEY,
      meta: baseMeta,
    };
  }
  if (metaCheck.state === "corrupt" || metaCheck.state === "read_error") {
    return {
      ok: false,
      status: "failed",
      hydrationAllowed: false,
      ran: false,
      recoveredFromPartial: false,
      removedKeys: [],
      error: metaCheck.error,
      failedKey: CLEAN_START_META_KEY,
      meta: {
        ...baseMeta,
        status: "failed",
        failedAt: nowIso,
        failedKey: CLEAN_START_META_KEY,
        lastError: metaCheck.error,
      },
    };
  }

  if (
    metaCheck.meta.version < CLEAN_START_VERSION ||
    metaCheck.meta.status !== "completed"
  ) {
    return {
      ok: false,
      status: metaCheck.meta.status,
      hydrationAllowed: false,
      ran: false,
      recoveredFromPartial: false,
      removedKeys: [],
      error: `clean_start_${metaCheck.meta.status}`,
      failedKey: CLEAN_START_META_KEY,
      meta: metaCheck.meta,
    };
  }

  return {
    ok: true,
    status: "completed",
    hydrationAllowed: true,
    ran: false,
    recoveredFromPartial: false,
    removedKeys: [],
    meta: metaCheck.meta,
  };
}

function writeCleanStartMeta(meta: CleanStartMeta): StorageOpResult {
  const res = writeAndVerifyItem(CLEAN_START_META_KEY, JSON.stringify(meta));
  if (!res.ok) {
    return { ok: false, error: `clean_start_meta_write_failed:${res.error}` };
  }
  return { ok: true };
}

/**
 * One-time versioned clean-start reset removing ONLY explicit obsolete Sangini-owned
 * user/test/demo/legacy keys, coordinated across tabs via the browser Web Locks API
 * (`navigator.locks`).
 *
 * Guarantees:
 *  - Acquires an exclusive Web Lock (`sangini-clean-start-v1`) BEFORE reading/modifying
 *    clean-start metadata or deleting any storage key.
 *  - Competing tabs wait cleanly in the browser lock queue and never run concurrently.
 *  - Fails closed if `navigator.locks` is unavailable or lock acquisition fails
 *    (NO localStorage lease fallback).
 *  - Fails closed on unreadable OR corrupted metadata (never treats corrupt metadata as first run,
 *    never silently replaces it with `in_progress`, never deletes personal data).
 *  - Validates all metadata timestamps with strict UTC ISO-8601 parsing.
 *  - Never allows a stale operation to overwrite a valid `completed` marker.
 *  - Runs exactly once per version; subsequent launches are strict no-ops.
 *  - Never calls `localStorage.clear()` or touches unrelated browser keys / PWA caches.
 *  - Every deletion is verified via read-back (`getItem(key) === null`).
 *  - Blocks hydration (`hydrationAllowed: false`) on any failure or lock error.
 */
export async function runOneTimeCleanStart(): Promise<CleanStartReport> {
  const nowIso = new Date().toISOString();

  const baseMeta: CleanStartMeta = {
    version: CLEAN_START_VERSION,
    status: "not_started",
    startedAt: nowIso,
    removedKeys: [],
  };

  if (typeof window === "undefined") {
    return {
      ok: true,
      status: "completed",
      hydrationAllowed: true,
      ran: false,
      recoveredFromPartial: false,
      removedKeys: [],
      meta: { ...baseMeta, status: "completed", completedAt: nowIso },
    };
  }

  // Strictly require the browser Web Locks API — never fall back to non-atomic localStorage leases
  const lockManager =
    typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!lockManager || typeof lockManager.request !== "function") {
    return {
      ok: false,
      status: "failed",
      hydrationAllowed: false,
      ran: false,
      recoveredFromPartial: false,
      removedKeys: [],
      error: "web_locks_unavailable",
      failedKey: CLEAN_START_LOCK_NAME,
      meta: {
        ...baseMeta,
        status: "failed",
        failedAt: nowIso,
        failedKey: CLEAN_START_LOCK_NAME,
        lastError: "web_locks_unavailable",
      },
    };
  }

  try {
    return await lockManager.request(
      CLEAN_START_LOCK_NAME,
      { mode: "exclusive" },
      async (): Promise<CleanStartReport> => {
        // Step 1: Strictly inspect existing marker inside the exclusive lock
        const metaCheck = readCleanStartMetaStrict();
        if (metaCheck.state === "read_error" || metaCheck.state === "corrupt") {
          return {
            ok: false,
            status: "failed",
            hydrationAllowed: false,
            ran: false,
            recoveredFromPartial: false,
            removedKeys: [],
            error: metaCheck.error,
            failedKey: CLEAN_START_META_KEY,
            meta: {
              ...baseMeta,
              status: "failed",
              failedAt: new Date().toISOString(),
              failedKey: CLEAN_START_META_KEY,
              lastError: metaCheck.error,
            },
          };
        }

        if (
          metaCheck.state === "valid" &&
          metaCheck.meta.version >= CLEAN_START_VERSION &&
          metaCheck.meta.status === "completed"
        ) {
          return {
            ok: true,
            status: "completed",
            hydrationAllowed: true,
            ran: false,
            recoveredFromPartial: false,
            removedKeys: [],
            meta: metaCheck.meta,
          };
        }

        const existing = metaCheck.state === "valid" ? metaCheck.meta : null;
        const recoveredFromPartial =
          existing !== null &&
          (existing.status === "in_progress" || existing.status === "failed");

        const meta: CleanStartMeta = recoveredFromPartial
          ? {
              ...existing,
              version: CLEAN_START_VERSION,
              status: "in_progress",
              failedAt: undefined,
              failedKey: undefined,
              lastError: undefined,
            }
          : { ...baseMeta, status: "in_progress" };

        const checkCompletedGuard = (): CleanStartReport | null => {
          const latest = readCleanStartMetaStrict();
          if (
            latest.state === "valid" &&
            latest.meta.version >= CLEAN_START_VERSION &&
            latest.meta.status === "completed"
          ) {
            return {
              ok: true,
              status: "completed",
              hydrationAllowed: true,
              ran: false,
              recoveredFromPartial: false,
              removedKeys: [],
              meta: latest.meta,
            };
          }
          return null;
        };

        const failCleanStart = (failedKey: string, error: string): CleanStartReport => {
          // Never overwrite an already-verified completed marker with failed state
          const alreadyDone = checkCompletedGuard();
          if (alreadyDone) return alreadyDone;

          const failedMeta: CleanStartMeta = {
            ...meta,
            status: "failed",
            failedAt: new Date().toISOString(),
            failedKey,
            lastError: error,
          };
          writeCleanStartMeta(failedMeta);
          return {
            ok: false,
            status: "failed",
            hydrationAllowed: false,
            ran: true,
            recoveredFromPartial,
            removedKeys: [...meta.removedKeys],
            error,
            failedKey,
            meta: failedMeta,
          };
        };

        // Step 2: Write & verify `in_progress` marker BEFORE deleting any key
        const initRes = writeCleanStartMeta(meta);
        if (!initRes.ok) {
          return {
            ok: false,
            status: "failed",
            hydrationAllowed: false,
            ran: true,
            recoveredFromPartial,
            removedKeys: [],
            error: initRes.error,
            failedKey: CLEAN_START_META_KEY,
            meta: {
              ...meta,
              status: "failed",
              failedAt: new Date().toISOString(),
              failedKey: CLEAN_START_META_KEY,
              lastError: initRes.error,
            },
          };
        }

        // Step 3: Explicitly delete & verify ONLY Sangini-owned obsolete keys
        const targets = getCleanStartTargetKeys();
        for (const targetKey of targets) {
          const readRes = safeGetItem(targetKey);
          if (!readRes.ok) {
            return failCleanStart(targetKey, readRes.error || "read_failed");
          }
          if (readRes.value === null) continue;

          const rmRes = removeAndVerifyItem(targetKey);
          if (!rmRes.ok) {
            return failCleanStart(targetKey, rmRes.error || "remove_failed");
          }
          if (!meta.removedKeys.includes(targetKey)) {
            meta.removedKeys.push(targetKey);
          }

          const alreadyDone = checkCompletedGuard();
          if (alreadyDone) return alreadyDone;

          const progressRes = writeCleanStartMeta(meta);
          if (!progressRes.ok) {
            return failCleanStart(
              CLEAN_START_META_KEY,
              progressRes.error || "progress_meta_failed"
            );
          }
        }

        // Step 4: Guard against stale overwrite of completed marker, then persist & verify `completed`
        const alreadyDoneBeforeFinal = checkCompletedGuard();
        if (alreadyDoneBeforeFinal) return alreadyDoneBeforeFinal;

        const completedMeta: CleanStartMeta = {
          ...meta,
          status: "completed",
          completedAt: new Date().toISOString(),
          failedAt: undefined,
          failedKey: undefined,
          lastError: undefined,
        };
        const finalRes = writeCleanStartMeta(completedMeta);
        if (!finalRes.ok) {
          return failCleanStart(
            CLEAN_START_META_KEY,
            finalRes.error || "final_meta_failed"
          );
        }

        const verifiedFinal = readCleanStartMetaStrict();
        if (
          verifiedFinal.state !== "valid" ||
          verifiedFinal.meta.version < CLEAN_START_VERSION ||
          verifiedFinal.meta.status !== "completed"
        ) {
          return failCleanStart(
            CLEAN_START_META_KEY,
            "final_clean_start_status_mismatch"
          );
        }

        return {
          ok: true,
          status: "completed",
          hydrationAllowed: true,
          ran: true,
          recoveredFromPartial,
          removedKeys: [...verifiedFinal.meta.removedKeys],
          meta: verifiedFinal.meta,
        };
      }
    );
  } catch (err) {
    const errorMsg = `web_locks_failed:${formatStorageError(err)}`;
    return {
      ok: false,
      status: "failed",
      hydrationAllowed: false,
      ran: false,
      recoveredFromPartial: false,
      removedKeys: [],
      error: errorMsg,
      failedKey: CLEAN_START_LOCK_NAME,
      meta: {
        ...baseMeta,
        status: "failed",
        failedAt: new Date().toISOString(),
        failedKey: CLEAN_START_LOCK_NAME,
        lastError: errorMsg,
      },
    };
  }
}

export function readAppItem(key: AppKey): string | null {
  if (typeof window === "undefined") return null;
  const res = safeGetItem(APP_KEYS[key]);
  return res.ok ? (res.value ?? null) : null;
}

export function writeAppItem(key: AppKey, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(APP_KEYS[key], value);
  } catch {
    // ignore quota errors
  }
}

export function removeAppItem(key: AppKey): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(APP_KEYS[key]);
  } catch {
    // ignore errors
  }
}

/** Validate parsed value for each module key to avoid propagating corrupted structures. */
export function isValidValueForKey(key: NamespacedKey, raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as unknown;
    switch (key) {
      case "mainState": {
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return false;
        }
        const obj = parsed as Record<string, unknown>;
        return Boolean(
          obj.profile &&
            typeof obj.profile === "object" &&
            Array.isArray(obj.expenses)
        );
      }
      case "groceryList":
      case "organizerTodayScans":
      case "organizerHistory":
        return Array.isArray(parsed);
      case "mealPlan":
        return Boolean(parsed && typeof parsed === "object" && !Array.isArray(parsed));
      case "organizerDailyUsage": {
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return false;
        }
        const obj = parsed as Record<string, unknown>;
        return (
          typeof obj.date === "string" &&
          typeof obj.count === "number" &&
          Number.isFinite(obj.count) &&
          obj.count >= 0
        );
      }
      case "pinLockState": {
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return false;
        }
        const obj = parsed as Record<string, unknown>;
        return (
          typeof obj.failedAttempts === "number" &&
          Number.isFinite(obj.failedAttempts) &&
          obj.failedAttempts >= 0 &&
          typeof obj.cooldownUntil === "number" &&
          Number.isFinite(obj.cooldownUntil) &&
          obj.cooldownUntil >= 0
        );
      }
      default:
        return false;
    }
  } catch {
    return false;
  }
}

function getBackupKey(key: NamespacedKey): string {
  return `${LEGACY_BACKUP_PREFIX}${key}`;
}

/**
 * Backup a legacy raw value and verify exact content equality on read-back.
 * If a backup already exists, verifies it is readable and preserves the original intact.
 */
function safeWriteBackup(key: NamespacedKey, rawValue: string): StorageOpResult {
  const bKey = getBackupKey(key);
  const existing = safeGetItem(bKey);
  if (!existing.ok) {
    return { ok: false, error: `backup_read_failed:${existing.error}` };
  }
  if (existing.value !== null) {
    if (existing.value === rawValue) {
      return { ok: true };
    }
    // Preserve existing backup if non-empty, do not silently clobber
    return { ok: false, error: "backup_conflict_mismatch" };
  }
  const writeRes = writeAndVerifyItem(bKey, rawValue);
  if (!writeRes.ok) {
    return { ok: false, error: `backup_write_failed:${writeRes.error}` };
  }
  return { ok: true };
}

export function readMigrationMeta(): MigrationMeta | null {
  if (typeof window === "undefined") return null;
  const rawRes = safeGetItem(MIGRATION_META_KEY);
  if (!rawRes.ok || !rawRes.value) return null;
  try {
    const parsed = JSON.parse(rawRes.value) as Partial<MigrationMeta>;
    const validStatus: MigrationStatus[] = [
      "not_started",
      "in_progress",
      "completed",
      "failed",
    ];
    if (
      typeof parsed.version !== "number" ||
      !parsed.status ||
      !validStatus.includes(parsed.status)
    ) {
      return null;
    }
    return {
      version: parsed.version,
      status: parsed.status,
      startedAt:
        typeof parsed.startedAt === "string"
          ? parsed.startedAt
          : new Date().toISOString(),
      completedAt:
        typeof parsed.completedAt === "string" ? parsed.completedAt : undefined,
      failedAt: typeof parsed.failedAt === "string" ? parsed.failedAt : undefined,
      failedStep:
        typeof parsed.failedStep === "string" ? parsed.failedStep : undefined,
      lastError: typeof parsed.lastError === "string" ? parsed.lastError : undefined,
      migratedToNormal: Array.isArray(parsed.migratedToNormal)
        ? parsed.migratedToNormal
        : [],
      migratedToDemo: Array.isArray(parsed.migratedToDemo)
        ? parsed.migratedToDemo
        : [],
      quarantinedKeys: Array.isArray(parsed.quarantinedKeys)
        ? parsed.quarantinedKeys
        : [],
      backedUpKeys: Array.isArray(parsed.backedUpKeys)
        ? parsed.backedUpKeys
        : [],
    };
  } catch {
    return null;
  }
}

export function getMigrationStatus(): MigrationStatus {
  const meta = readMigrationMeta();
  if (!meta) return "not_started";
  return meta.status;
}

/**
 * Persist migration metadata and verify exact JSON equality via read-back.
 * Returns meaningful success/failure — never suppresses storage errors.
 */
function writeMigrationMeta(meta: MigrationMeta): StorageOpResult {
  const serialized = JSON.stringify(meta);
  const res = writeAndVerifyItem(MIGRATION_META_KEY, serialized);
  if (!res.ok) {
    return { ok: false, error: `meta_write_failed:${res.error}` };
  }
  return { ok: true };
}

function readLegacyQuarantineStrict(): StorageOpResult<LegacyQuarantineMap> {
  const rawRes = safeGetItem(LEGACY_QUARANTINE_KEY);
  if (!rawRes.ok) {
    return { ok: false, error: `quarantine_read_failed:${rawRes.error}` };
  }
  if (!rawRes.value) {
    return { ok: true, value: {} };
  }
  try {
    const parsed = JSON.parse(rawRes.value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "quarantine_corrupted" };
    }
    return { ok: true, value: parsed as LegacyQuarantineMap };
  } catch (err) {
    return { ok: false, error: `quarantine_parse_failed:${formatStorageError(err)}` };
  }
}

export function getLegacyQuarantine(): LegacyQuarantineMap {
  if (typeof window === "undefined") return {};
  const res = readLegacyQuarantineStrict();
  return res.ok && res.value ? res.value : {};
}

function writeLegacyQuarantine(map: LegacyQuarantineMap): StorageOpResult {
  if (Object.keys(map).length === 0) {
    const delRes = removeAndVerifyItem(LEGACY_QUARANTINE_KEY);
    if (!delRes.ok) {
      return { ok: false, error: `quarantine_clear_failed:${delRes.error}` };
    }
  } else {
    const serialized = JSON.stringify(map);
    const writeRes = writeAndVerifyItem(LEGACY_QUARANTINE_KEY, serialized);
    if (!writeRes.ok) {
      return { ok: false, error: `quarantine_write_failed:${writeRes.error}` };
    }
  }
  try {
    window.dispatchEvent(new CustomEvent(QUARANTINE_CHANGE_EVENT));
  } catch {
    // ignore event dispatch errors in headless environments
  }
  return { ok: true };
}

export function hasLegacyQuarantine(): boolean {
  return Object.keys(getLegacyQuarantine()).length > 0;
}

export function getLegacyBackup(key: NamespacedKey): string | null {
  if (typeof window === "undefined") return null;
  const res = safeGetItem(getBackupKey(key));
  return res.ok ? (res.value ?? null) : null;
}

function pushUnique(list: NamespacedKey[], item: NamespacedKey): void {
  if (!list.includes(item)) list.push(item);
}

/**
 * Versioned, idempotent, fail-safe legacy storage migration.
 *
 * Guarantees:
 *  - Explicit states: not_started -> in_progress -> completed | failed.
 *  - Aborts BEFORE modifying any legacy data if initial `in_progress` meta write/verify fails.
 *  - Every backup, destination, quarantine, and metadata write is read back and verified for EXACT content equality.
 *  - Source legacy keys are deleted ONLY after backup + destination/quarantine verification succeeds, and deletion is verified.
 *  - On ANY failure, marks `failed` (best effort), keeps all source/backup/quarantine data intact, sets `hydrationAllowed: false`, and stays safely retryable.
 *  - Never overwrites valid existing namespaced data.
 */
export function runLegacyStorageMigration(): MigrationReport {
  const nowIso = new Date().toISOString();
  const baseMeta: MigrationMeta = {
    version: STORAGE_SCHEMA_VERSION,
    status: "not_started",
    startedAt: nowIso,
    migratedToNormal: [],
    migratedToDemo: [],
    quarantinedKeys: [],
    backedUpKeys: [],
  };

  if (typeof window === "undefined") {
    return {
      ok: true,
      status: "completed",
      hydrationAllowed: true,
      ran: false,
      recoveredFromPartial: false,
      meta: { ...baseMeta, status: "completed", completedAt: nowIso },
    };
  }

  // Read existing metadata safely (detect storage read failure!)
  const metaRead = safeGetItem(MIGRATION_META_KEY);
  if (!metaRead.ok) {
    const failedMeta: MigrationMeta = {
      ...baseMeta,
      status: "failed",
      failedAt: nowIso,
      failedStep: "read_initial_meta",
      lastError: metaRead.error,
    };
    return {
      ok: false,
      status: "failed",
      hydrationAllowed: false,
      ran: true,
      recoveredFromPartial: false,
      error: metaRead.error,
      failedStep: "read_initial_meta",
      meta: failedMeta,
    };
  }

  const existingMeta = readMigrationMeta();
  if (
    existingMeta &&
    existingMeta.version >= STORAGE_SCHEMA_VERSION &&
    existingMeta.status === "completed"
  ) {
    return {
      ok: true,
      status: "completed",
      hydrationAllowed: true,
      ran: false,
      recoveredFromPartial: false,
      meta: existingMeta,
    };
  }

  const recoveredFromPartial =
    existingMeta !== null &&
    (existingMeta.status === "in_progress" || existingMeta.status === "failed");

  const meta: MigrationMeta = recoveredFromPartial
    ? {
        ...existingMeta,
        version: STORAGE_SCHEMA_VERSION,
        status: "in_progress",
        failedAt: undefined,
        failedStep: undefined,
        lastError: undefined,
      }
    : {
        ...baseMeta,
        status: "in_progress",
      };

  const failMigration = (step: string, error: string): MigrationReport => {
    const failedMeta: MigrationMeta = {
      ...meta,
      status: "failed",
      failedAt: new Date().toISOString(),
      failedStep: step,
      lastError: error,
    };
    // Best effort: persist failed state without masking the real failure
    writeMigrationMeta(failedMeta);
    return {
      ok: false,
      status: "failed",
      hydrationAllowed: false,
      ran: true,
      recoveredFromPartial,
      error,
      failedStep: step,
      meta: failedMeta,
    };
  };

  // STEP 1: Persist and verify initial `in_progress` marker BEFORE touching any legacy data
  const initMetaRes = writeMigrationMeta(meta);
  if (!initMetaRes.ok) {
    return {
      ok: false,
      status: "failed",
      hydrationAllowed: false,
      ran: true,
      recoveredFromPartial,
      error: initMetaRes.error,
      failedStep: "write_initial_meta",
      meta: {
        ...meta,
        status: "failed",
        failedAt: new Date().toISOString(),
        failedStep: "write_initial_meta",
        lastError: initMetaRes.error,
      },
    };
  }

  // Read existing quarantine map strictly (never overwrite unreadable quarantine)
  const qRead = readLegacyQuarantineStrict();
  if (!qRead.ok || !qRead.value) {
    return failMigration("read_quarantine", qRead.error || "quarantine_read_failed");
  }
  const quarantine: LegacyQuarantineMap = { ...qRead.value };

  const quarantineAndRemoveSource = (
    key: NamespacedKey,
    rawValue: string,
    reason: QuarantineReason,
    removeSource: boolean
  ): StorageOpResult => {
    // 1. Backup + exact equality verification
    const bkpRes = safeWriteBackup(key, rawValue);
    if (!bkpRes.ok) return bkpRes;
    pushUnique(meta.backedUpKeys, key);

    // 2. Quarantine write + exact equality verification (never overwrite existing quarantine entry)
    if (!quarantine[key]) {
      quarantine[key] = {
        key,
        legacyStorageKey: STORAGE_KEYS[key].normal,
        rawValue,
        reason,
        detectedAt: nowIso,
      };
    }
    const qWriteRes = writeLegacyQuarantine(quarantine);
    if (!qWriteRes.ok) return qWriteRes;
    pushUnique(meta.quarantinedKeys, key);

    const progressMetaRes = writeMigrationMeta(meta);
    if (!progressMetaRes.ok) return progressMetaRes;

    // 3. Remove legacy source ONLY after backup and quarantine are verified
    if (removeSource) {
      const rmRes = removeAndVerifyItem(STORAGE_KEYS[key].normal);
      if (!rmRes.ok) return { ok: false, error: `source_remove_failed:${rmRes.error}` };
    }
    return { ok: true };
  };

  const migrateDemoAndRemoveSource = (
    key: NamespacedKey,
    rawValue: string,
    removeSource: boolean
  ): StorageOpResult => {
    const demoKey = STORAGE_KEYS[key].demo;

    // 1. Backup + exact equality verification
    const bkpRes = safeWriteBackup(key, rawValue);
    if (!bkpRes.ok) return bkpRes;
    pushUnique(meta.backedUpKeys, key);

    // 2. Read destination; never overwrite existing valid Demo data
    const existingDemoRes = safeGetItem(demoKey);
    if (!existingDemoRes.ok) {
      return { ok: false, error: `demo_read_failed:${existingDemoRes.error}` };
    }

    if (
      !existingDemoRes.value ||
      !isValidValueForKey(key, existingDemoRes.value)
    ) {
      const destWriteRes = writeAndVerifyItem(demoKey, rawValue);
      if (!destWriteRes.ok) {
        return { ok: false, error: `demo_write_failed:${destWriteRes.error}` };
      }
    }

    // 3. Double-check destination before removing source
    const verifyDemo = safeGetItem(demoKey);
    if (
      !verifyDemo.ok ||
      !verifyDemo.value ||
      !isValidValueForKey(key, verifyDemo.value)
    ) {
      return { ok: false, error: "demo_verify_failed" };
    }

    pushUnique(meta.migratedToDemo, key);
    const progressMetaRes = writeMigrationMeta(meta);
    if (!progressMetaRes.ok) return progressMetaRes;

    // 4. Remove legacy source ONLY after backup + destination verified
    if (removeSource) {
      const rmRes = removeAndVerifyItem(STORAGE_KEYS[key].normal);
      if (!rmRes.ok) {
        return { ok: false, error: `source_remove_failed:${rmRes.error}` };
      }
    }
    return { ok: true };
  };

  // Read mainState strictly
  const mainKey = STORAGE_KEYS.mainState.normal;
  const rawMainRes = safeGetItem(mainKey);
  if (!rawMainRes.ok) {
    return failMigration("read_main_state", rawMainRes.error || "main_read_failed");
  }
  const mainBackupRes = safeGetItem(getBackupKey("mainState"));
  if (!mainBackupRes.ok) {
    return failMigration(
      "read_main_backup",
      mainBackupRes.error || "main_backup_read_failed"
    );
  }
  const rawMain = rawMainRes.value ?? null;
  const mainBackup = mainBackupRes.value ?? null;

  let origin: "normal" | "demo" | "ambiguous" | "none" = "none";

  if (rawMain !== null) {
    if (!isValidValueForKey("mainState", rawMain)) {
      origin = "ambiguous";
      const qRes = quarantineAndRemoveSource(
        "mainState",
        rawMain,
        "corrupted_legacy_data",
        true
      );
      if (!qRes.ok) {
        return failMigration("quarantine_main_corrupt", qRes.error || "quarantine_failed");
      }
    } else {
      const parsed = JSON.parse(rawMain) as { isDemoMode?: unknown };
      if (parsed.isDemoMode === false) {
        origin = "normal";
        pushUnique(meta.migratedToNormal, "mainState");
      } else if (parsed.isDemoMode === true) {
        origin = "demo";
        const dRes = migrateDemoAndRemoveSource("mainState", rawMain, true);
        if (!dRes.ok) {
          return failMigration("migrate_main_demo", dRes.error || "demo_migrate_failed");
        }
      } else {
        origin = "ambiguous";
        const qRes = quarantineAndRemoveSource(
          "mainState",
          rawMain,
          "ambiguous_legacy_origin",
          true
        );
        if (!qRes.ok) {
          return failMigration("quarantine_main_ambiguous", qRes.error || "quarantine_failed");
        }
      }
    }
  } else if (recoveredFromPartial) {
    if (meta.migratedToDemo.includes("mainState")) {
      origin = "demo";
      const existingDemoRes = safeGetItem(STORAGE_KEYS.mainState.demo);
      if (!existingDemoRes.ok) {
        return failMigration("recover_demo_read", existingDemoRes.error || "demo_read_failed");
      }
      if (
        (!existingDemoRes.value ||
          !isValidValueForKey("mainState", existingDemoRes.value)) &&
        mainBackup !== null &&
        isValidValueForKey("mainState", mainBackup)
      ) {
        const restoreDemoRes = writeAndVerifyItem(
          STORAGE_KEYS.mainState.demo,
          mainBackup
        );
        if (!restoreDemoRes.ok) {
          return failMigration(
            "recover_demo_restore",
            restoreDemoRes.error || "demo_restore_failed"
          );
        }
      }
    } else if (meta.quarantinedKeys.includes("mainState") || quarantine.mainState) {
      origin = "ambiguous";
    } else if (mainBackup !== null && isValidValueForKey("mainState", mainBackup)) {
      const parsedBackup = JSON.parse(mainBackup) as { isDemoMode?: unknown };
      if (parsedBackup.isDemoMode === true) {
        origin = "demo";
        const dRes = migrateDemoAndRemoveSource("mainState", mainBackup, false);
        if (!dRes.ok) {
          return failMigration("recover_main_demo", dRes.error || "demo_recover_failed");
        }
      } else if (parsedBackup.isDemoMode === false) {
        origin = "normal";
        const restoreRes = writeAndVerifyItem(mainKey, mainBackup);
        if (!restoreRes.ok) {
          return failMigration("recover_main_normal", restoreRes.error || "normal_recover_failed");
        }
        pushUnique(meta.migratedToNormal, "mainState");
      } else {
        origin = "ambiguous";
        const qRes = quarantineAndRemoveSource(
          "mainState",
          mainBackup,
          "ambiguous_legacy_origin",
          false
        );
        if (!qRes.ok) {
          return failMigration(
            "recover_quarantine_main",
            qRes.error || "quarantine_recover_failed"
          );
        }
      }
    }
  }

  // Process satellite keys using verified origin
  for (const key of SATELLITE_KEYS) {
    const rawRes = safeGetItem(STORAGE_KEYS[key].normal);
    if (!rawRes.ok) {
      return failMigration(`read_${key}`, rawRes.error || "satellite_read_failed");
    }
    const raw = rawRes.value ?? null;
    if (raw === null) continue;

    if (!isValidValueForKey(key, raw)) {
      const qRes = quarantineAndRemoveSource(
        key,
        raw,
        "corrupted_legacy_data",
        true
      );
      if (!qRes.ok) {
        return failMigration(`quarantine_${key}_corrupt`, qRes.error || "quarantine_failed");
      }
      continue;
    }

    if (origin === "normal") {
      pushUnique(meta.migratedToNormal, key);
    } else if (origin === "demo") {
      const dRes = migrateDemoAndRemoveSource(key, raw, true);
      if (!dRes.ok) {
        return failMigration(`migrate_${key}_demo`, dRes.error || "demo_migrate_failed");
      }
    } else {
      const qRes = quarantineAndRemoveSource(
        key,
        raw,
        "ambiguous_legacy_origin",
        true
      );
      if (!qRes.ok) {
        return failMigration(`quarantine_${key}_ambiguous`, qRes.error || "quarantine_failed");
      }
    }
  }

  // Persist & verify final `completed` metadata
  const completedMeta: MigrationMeta = {
    ...meta,
    status: "completed",
    completedAt: new Date().toISOString(),
    failedAt: undefined,
    failedStep: undefined,
    lastError: undefined,
  };
  const finalMetaRes = writeMigrationMeta(completedMeta);
  if (!finalMetaRes.ok) {
    return failMigration(
      "write_final_meta",
      finalMetaRes.error || "final_meta_write_failed"
    );
  }

  // Final read-back confirmation that stored metadata truly shows `completed`
  const verifyFinal = readMigrationMeta();
  if (
    !verifyFinal ||
    verifyFinal.version < STORAGE_SCHEMA_VERSION ||
    verifyFinal.status !== "completed"
  ) {
    return failMigration("verify_final_meta", "final_meta_status_mismatch");
  }

  return {
    ok: true,
    status: "completed",
    hydrationAllowed: true,
    ran: true,
    recoveredFromPartial,
    meta: verifyFinal,
  };
}

/**
 * Explicitly resolve a quarantined legacy entry with strict write/verify ordering.
 * Never deletes a backup before destination write AND quarantine update are verified.
 */
export function resolveQuarantinedKey(
  key: NamespacedKey,
  action: "retain_normal" | "discard",
  options?: { overwriteExisting?: boolean }
): { ok: boolean; reason?: string } {
  if (typeof window === "undefined") {
    return { ok: false, reason: "unavailable" };
  }
  const qRead = readLegacyQuarantineStrict();
  if (!qRead.ok || !qRead.value) {
    return { ok: false, reason: qRead.error || "quarantine_read_failed" };
  }
  const quarantine = { ...qRead.value };
  const entry = quarantine[key];
  if (!entry) {
    return { ok: false, reason: "not_found" };
  }

  if (action === "retain_normal") {
    const bkpRead = safeGetItem(getBackupKey(key));
    if (!bkpRead.ok) {
      return { ok: false, reason: `backup_read_failed:${bkpRead.error}` };
    }
    const candidateRaw = bkpRead.value ?? entry.rawValue;
    if (!isValidValueForKey(key, candidateRaw)) {
      return { ok: false, reason: "invalid_data" };
    }
    const normalKey = STORAGE_KEYS[key].normal;
    const existingNormalRes = safeGetItem(normalKey);
    if (!existingNormalRes.ok) {
      return { ok: false, reason: `destination_read_failed:${existingNormalRes.error}` };
    }
    if (
      existingNormalRes.value &&
      isValidValueForKey(key, existingNormalRes.value) &&
      !options?.overwriteExisting
    ) {
      return { ok: false, reason: "existing_normal_data" };
    }

    // Step 1: Write destination and verify EXACT equality
    const destRes = writeAndVerifyItem(normalKey, candidateRaw);
    if (!destRes.ok) {
      return { ok: false, reason: `destination_write_failed:${destRes.error}` };
    }
  }

  // Step 2: Update quarantine map and verify EXACT equality BEFORE touching backup
  delete quarantine[key];
  const qWriteRes = writeLegacyQuarantine(quarantine);
  if (!qWriteRes.ok) {
    return { ok: false, reason: qWriteRes.error || "quarantine_update_failed" };
  }

  // Step 3: Remove backup and verify absence
  const bkpRemoveRes = removeAndVerifyItem(getBackupKey(key));
  if (!bkpRemoveRes.ok) {
    return { ok: false, reason: `backup_cleanup_failed:${bkpRemoveRes.error}` };
  }

  return { ok: true };
}

export function resolveAllQuarantinedEntries(
  action: "retain_normal" | "discard"
): { resolved: NamespacedKey[]; skipped: { key: NamespacedKey; reason: string }[] } {
  const keys = Object.keys(getLegacyQuarantine()) as NamespacedKey[];
  const resolved: NamespacedKey[] = [];
  const skipped: { key: NamespacedKey; reason: string }[] = [];

  for (const key of keys) {
    const res = resolveQuarantinedKey(key, action);
    if (res.ok) {
      resolved.push(key);
    } else {
      skipped.push({ key, reason: res.reason || "failed" });
    }
  }
  return { resolved, skipped };
}

/**
 * Safely clear ONLY Demo Mode keys. Rejects execution if not in Demo Mode.
 * Never touches normal user records, quarantine, backups, or app-wide configuration keys.
 */
export function clearDemoNamespaceOnly(): boolean {
  if (!isDemoModeActive()) {
    return false;
  }
  let allOk = true;
  for (const k of ALL_NAMESPACED_KEYS) {
    const res = removeAndVerifyItem(resolveStorageKey(k, "demo"));
    if (!res.ok) {
      allOk = false;
    }
  }
  return allOk;
}
