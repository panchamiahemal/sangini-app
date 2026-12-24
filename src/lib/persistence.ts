/**
 * Central mode-aware persistence layer.
 * Isolates all user-specific localStorage records between Normal and Demo modes,
 * handles versioned legacy migration with backup & quarantine, and wraps app-wide keys.
 */

export type StorageMode = "normal" | "demo";

export const ACTIVE_MODE_KEY = "sangini_active_mode";
export const MODE_CHANGE_EVENT = "sangini-mode-changed";

export const STORAGE_SCHEMA_VERSION = 2;
export const MIGRATION_META_KEY = "sangini_storage_migration_v2";
export const LEGACY_QUARANTINE_KEY = "sangini_legacy_quarantine_v2";
export const LEGACY_BACKUP_PREFIX = "sangini_legacy_backup_v2_";
export const QUARANTINE_CHANGE_EVENT = "sangini-quarantine-changed";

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

export interface MigrationMeta {
  version: number;
  status: "in_progress" | "completed";
  startedAt: string;
  completedAt?: string;
  migratedToNormal: NamespacedKey[];
  migratedToDemo: NamespacedKey[];
  quarantinedKeys: NamespacedKey[];
  backedUpKeys: NamespacedKey[];
}

export interface MigrationReport {
  ran: boolean;
  recoveredFromPartial: boolean;
  meta: MigrationMeta;
}

const ALL_NAMESPACED_KEYS: NamespacedKey[] = Object.keys(
  STORAGE_KEYS
) as NamespacedKey[];

const SATELLITE_KEYS: NamespacedKey[] = ALL_NAMESPACED_KEYS.filter(
  (k) => k !== "mainState"
);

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

export function resolveStorageKey(
  key: NamespacedKey,
  explicitMode?: StorageMode
): string {
  const mode = explicitMode ?? getActiveStorageMode();
  return STORAGE_KEYS[key][mode];
}

export function readNamespacedItem(
  key: NamespacedKey,
  explicitMode?: StorageMode
): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(resolveStorageKey(key, explicitMode));
  } catch {
    return null;
  }
}

export function writeNamespacedItem(
  key: NamespacedKey,
  value: string,
  explicitMode?: StorageMode
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(resolveStorageKey(key, explicitMode), value);
  } catch {
    // ignore quota errors
  }
}

export function removeNamespacedItem(
  key: NamespacedKey,
  explicitMode?: StorageMode
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(resolveStorageKey(key, explicitMode));
  } catch {
    // ignore errors
  }
}

export function readAppItem(key: AppKey): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(APP_KEYS[key]);
  } catch {
    return null;
  }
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

function safeWriteBackup(key: NamespacedKey, rawValue: string): boolean {
  try {
    const bKey = getBackupKey(key);
    if (window.localStorage.getItem(bKey) === null) {
      window.localStorage.setItem(bKey, rawValue);
    }
    return window.localStorage.getItem(bKey) !== null;
  } catch {
    return false;
  }
}

function readMigrationMeta(): MigrationMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MIGRATION_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MigrationMeta>;
    if (
      typeof parsed.version !== "number" ||
      (parsed.status !== "in_progress" && parsed.status !== "completed")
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

function writeMigrationMeta(meta: MigrationMeta): void {
  try {
    window.localStorage.setItem(MIGRATION_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore quota errors
  }
}

export function getLegacyQuarantine(): LegacyQuarantineMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LEGACY_QUARANTINE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as LegacyQuarantineMap)
      : {};
  } catch {
    return {};
  }
}

function writeLegacyQuarantine(map: LegacyQuarantineMap): boolean {
  try {
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(LEGACY_QUARANTINE_KEY);
    } else {
      window.localStorage.setItem(LEGACY_QUARANTINE_KEY, JSON.stringify(map));
    }
    window.dispatchEvent(new CustomEvent(QUARANTINE_CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

export function hasLegacyQuarantine(): boolean {
  return Object.keys(getLegacyQuarantine()).length > 0;
}

export function getLegacyBackup(key: NamespacedKey): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(getBackupKey(key));
  } catch {
    return null;
  }
}

function pushUnique(list: NamespacedKey[], item: NamespacedKey): void {
  if (!list.includes(item)) list.push(item);
}

/**
 * Versioned, idempotent legacy migration.
 *
 * Classification policy:
 *  - `mainState` with explicit `isDemoMode === false` => reliably Normal Mode (preserved in place).
 *  - `mainState` with explicit `isDemoMode === true` => reliably Demo Mode (moved to demo namespace without overwriting existing valid demo data).
 *  - `mainState` missing `isDemoMode` (pre-isolation format) or corrupted => backed up & moved to quarantine.
 *  - Satellite keys follow `mainState`'s verified classification; when origin is ambiguous or data is corrupted, they are backed up & quarantined.
 *  - Backups are preserved until migration/quarantine write is verified.
 *  - Re-running after completion is a strict no-op; interrupted `in_progress` migrations recover safely.
 */
export function runLegacyStorageMigration(): MigrationReport {
  const nowIso = new Date().toISOString();
  const emptyMeta: MigrationMeta = {
    version: STORAGE_SCHEMA_VERSION,
    status: "completed",
    startedAt: nowIso,
    completedAt: nowIso,
    migratedToNormal: [],
    migratedToDemo: [],
    quarantinedKeys: [],
    backedUpKeys: [],
  };

  if (typeof window === "undefined") {
    return { ran: false, recoveredFromPartial: false, meta: emptyMeta };
  }

  const existingMeta = readMigrationMeta();
  if (
    existingMeta &&
    existingMeta.version >= STORAGE_SCHEMA_VERSION &&
    existingMeta.status === "completed"
  ) {
    return { ran: false, recoveredFromPartial: false, meta: existingMeta };
  }

  const recoveredFromPartial =
    existingMeta !== null && existingMeta.status === "in_progress";

  const meta: MigrationMeta = recoveredFromPartial
    ? { ...existingMeta, version: STORAGE_SCHEMA_VERSION, status: "in_progress" }
    : {
        version: STORAGE_SCHEMA_VERSION,
        status: "in_progress",
        startedAt: nowIso,
        migratedToNormal: [],
        migratedToDemo: [],
        quarantinedKeys: [],
        backedUpKeys: [],
      };
  writeMigrationMeta(meta);

  const quarantine: LegacyQuarantineMap = { ...getLegacyQuarantine() };
  let quarantineDirty = false;

  const quarantineEntry = (
    key: NamespacedKey,
    rawValue: string,
    reason: QuarantineReason
  ): boolean => {
    const backupOk = safeWriteBackup(key, rawValue);
    if (!backupOk) return false;
    pushUnique(meta.backedUpKeys, key);

    // Never overwrite an existing quarantined record for the same key
    if (!quarantine[key]) {
      quarantine[key] = {
        key,
        legacyStorageKey: STORAGE_KEYS[key].normal,
        rawValue,
        reason,
        detectedAt: nowIso,
      };
      quarantineDirty = true;
    }
    const persisted = writeLegacyQuarantine(quarantine);
    if (!persisted) return false;

    pushUnique(meta.quarantinedKeys, key);
    writeMigrationMeta(meta);
    return true;
  };

  // Determine mainState origin (also consult backup if recovering from partial migration)
  const mainKey = STORAGE_KEYS.mainState.normal;
  const demoMainKey = STORAGE_KEYS.mainState.demo;
  const rawMain = window.localStorage.getItem(mainKey);
  const mainBackup = getLegacyBackup("mainState");

  let origin: "normal" | "demo" | "ambiguous" | "none" = "none";

  if (rawMain !== null) {
    if (!isValidValueForKey("mainState", rawMain)) {
      origin = "ambiguous";
      if (quarantineEntry("mainState", rawMain, "corrupted_legacy_data")) {
        window.localStorage.removeItem(mainKey);
      }
    } else {
      const parsed = JSON.parse(rawMain) as { isDemoMode?: unknown };
      if (parsed.isDemoMode === false) {
        origin = "normal";
        pushUnique(meta.migratedToNormal, "mainState");
      } else if (parsed.isDemoMode === true) {
        origin = "demo";
        if (safeWriteBackup("mainState", rawMain)) {
          pushUnique(meta.backedUpKeys, "mainState");
          const existingDemo = window.localStorage.getItem(demoMainKey);
          if (!existingDemo || !isValidValueForKey("mainState", existingDemo)) {
            window.localStorage.setItem(demoMainKey, rawMain);
          }
          // Verify demo record exists before removing demo payload from normal key
          const verifiedDemo = window.localStorage.getItem(demoMainKey);
          if (verifiedDemo && isValidValueForKey("mainState", verifiedDemo)) {
            window.localStorage.removeItem(mainKey);
            pushUnique(meta.migratedToDemo, "mainState");
          }
        }
      } else {
        // Legacy pre-Phase-2.1 record without explicit isDemoMode marker
        origin = "ambiguous";
        if (quarantineEntry("mainState", rawMain, "ambiguous_legacy_origin")) {
          window.localStorage.removeItem(mainKey);
        }
      }
    }
  } else if (recoveredFromPartial) {
    // Check if an earlier partial run already classified mainState
    if (meta.migratedToDemo.includes("mainState")) {
      origin = "demo";
      const existingDemo = window.localStorage.getItem(demoMainKey);
      if (
        (!existingDemo || !isValidValueForKey("mainState", existingDemo)) &&
        mainBackup !== null &&
        isValidValueForKey("mainState", mainBackup)
      ) {
        window.localStorage.setItem(demoMainKey, mainBackup);
      }
    } else if (meta.quarantinedKeys.includes("mainState") || quarantine.mainState) {
      origin = "ambiguous";
    } else if (mainBackup !== null && isValidValueForKey("mainState", mainBackup)) {
      const parsedBackup = JSON.parse(mainBackup) as { isDemoMode?: unknown };
      if (parsedBackup.isDemoMode === true) {
        origin = "demo";
        const existingDemo = window.localStorage.getItem(demoMainKey);
        if (!existingDemo || !isValidValueForKey("mainState", existingDemo)) {
          window.localStorage.setItem(demoMainKey, mainBackup);
        }
        pushUnique(meta.migratedToDemo, "mainState");
      } else if (parsedBackup.isDemoMode === false) {
        origin = "normal";
        window.localStorage.setItem(mainKey, mainBackup);
        pushUnique(meta.migratedToNormal, "mainState");
      } else {
        origin = "ambiguous";
      }
    }
  }

  writeMigrationMeta(meta);

  // Process satellite keys using the classified origin
  for (const key of SATELLITE_KEYS) {
    const normalKey = STORAGE_KEYS[key].normal;
    const demoKey = STORAGE_KEYS[key].demo;
    const raw = window.localStorage.getItem(normalKey);
    if (raw === null) continue;

    if (!isValidValueForKey(key, raw)) {
      if (quarantineEntry(key, raw, "corrupted_legacy_data")) {
        window.localStorage.removeItem(normalKey);
      }
      continue;
    }

    if (origin === "normal") {
      // Verified Phase 2.1.1+ normal account — preserve data untouched
      pushUnique(meta.migratedToNormal, key);
    } else if (origin === "demo") {
      if (safeWriteBackup(key, raw)) {
        pushUnique(meta.backedUpKeys, key);
        const existingDemo = window.localStorage.getItem(demoKey);
        if (!existingDemo || !isValidValueForKey(key, existingDemo)) {
          window.localStorage.setItem(demoKey, raw);
        }
        const verifiedDemo = window.localStorage.getItem(demoKey);
        if (verifiedDemo && isValidValueForKey(key, verifiedDemo)) {
          window.localStorage.removeItem(normalKey);
          pushUnique(meta.migratedToDemo, key);
        }
      }
    } else {
      // origin is "ambiguous" or "none": cannot prove these satellite keys belong to Normal Mode
      if (quarantineEntry(key, raw, "ambiguous_legacy_origin")) {
        window.localStorage.removeItem(normalKey);
      }
    }
  }

  if (quarantineDirty) {
    writeLegacyQuarantine(quarantine);
  }

  meta.status = "completed";
  meta.completedAt = new Date().toISOString();
  writeMigrationMeta(meta);

  return { ran: true, recoveredFromPartial, meta };
}

/**
 * Explicitly resolve a quarantined legacy entry.
 * When retaining into Normal Mode, existing valid Normal data is NEVER overwritten
 * unless `overwriteExisting` is explicitly set to true.
 */
export function resolveQuarantinedKey(
  key: NamespacedKey,
  action: "retain_normal" | "discard",
  options?: { overwriteExisting?: boolean }
): { ok: boolean; reason?: string } {
  if (typeof window === "undefined") {
    return { ok: false, reason: "unavailable" };
  }
  const quarantine = getLegacyQuarantine();
  const entry = quarantine[key];
  if (!entry) {
    return { ok: false, reason: "not_found" };
  }

  if (action === "retain_normal") {
    const candidateRaw = getLegacyBackup(key) ?? entry.rawValue;
    if (!isValidValueForKey(key, candidateRaw)) {
      return { ok: false, reason: "invalid_data" };
    }
    const existingNormal = window.localStorage.getItem(STORAGE_KEYS[key].normal);
    if (
      existingNormal &&
      isValidValueForKey(key, existingNormal) &&
      !options?.overwriteExisting
    ) {
      return { ok: false, reason: "existing_normal_data" };
    }
    window.localStorage.setItem(STORAGE_KEYS[key].normal, candidateRaw);
  }

  delete quarantine[key];
  writeLegacyQuarantine(quarantine);
  try {
    window.localStorage.removeItem(getBackupKey(key));
  } catch {
    // ignore
  }
  return { ok: true };
}

export function resolveAllQuarantinedEntries(
  action: "retain_normal" | "discard"
): { resolved: NamespacedKey[]; skipped: NamespacedKey[] } {
  const keys = Object.keys(getLegacyQuarantine()) as NamespacedKey[];
  const resolved: NamespacedKey[] = [];
  const skipped: NamespacedKey[] = [];

  for (const key of keys) {
    const res = resolveQuarantinedKey(key, action);
    if (res.ok) {
      resolved.push(key);
    } else {
      skipped.push(key);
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
  for (const k of ALL_NAMESPACED_KEYS) {
    removeNamespacedItem(k, "demo");
  }
  return true;
}
