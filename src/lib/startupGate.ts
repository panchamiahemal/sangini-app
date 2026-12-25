import {
  getActiveStorageMode,
  isValidValueForKey,
  readNamespacedItemStrict,
  readPersonalItemStrict,
  readScopedItemStrict,
  runLegacyStorageMigration,
  runOneTimeCleanStart,
  verifyCleanStartSafetyStateOnly,
  type CleanStartReport,
  type MigrationReport,
  type StorageMode,
} from "@/lib/persistence";
import {
  UNAUTH_LOCAL_STORAGE_CONTEXT,
  validatePersonalStorageContext,
  validateStorageOperationContext,
  type PersonalStorageContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";

export interface StartupGateResult {
  hydrationAllowed: boolean;
  persistenceAllowed: boolean;
  mode: StorageMode;
  cleanStart: CleanStartReport;
  migration: MigrationReport;
  rawMainState: string | null;
  error?: string;
}

/**
 * Strict startup sequence guarding hydration and persistence:
 * 1. Run one-time versioned clean start (removes obsolete Sangini-owned user/test/demo/legacy keys once).
 * 2. Verify clean start completed (`status === "completed"` and `hydrationAllowed === true`).
 * 3. Run retained schema/migration safeguard check and verify `completed`.
 * 4. Only after verified completion, read active Normal/Demo namespace strictly.
 * 5. If ANY step fails or remains `in_progress`, BLOCK hydration and persistence
 *    so clean defaults never overwrite recoverable data.
 */
export async function runSafeStartupGate(
  explicitMode?: StorageMode
): Promise<StartupGateResult> {
  const mode = explicitMode ?? getActiveStorageMode();
  const cleanStart = await runOneTimeCleanStart();

  if (
    !cleanStart.ok ||
    cleanStart.status !== "completed" ||
    !cleanStart.hydrationAllowed
  ) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode,
      cleanStart,
      migration: {
        ok: false,
        status: "not_started",
        hydrationAllowed: false,
        ran: false,
        recoveredFromPartial: false,
        meta: {
          version: 2,
          status: "not_started",
          startedAt: new Date().toISOString(),
          migratedToNormal: [],
          migratedToDemo: [],
          quarantinedKeys: [],
          backedUpKeys: [],
        },
      },
      rawMainState: null,
      error: cleanStart.error || `clean_start_${cleanStart.status}`,
    };
  }

  const migration = runLegacyStorageMigration();

  if (
    !migration.ok ||
    migration.status !== "completed" ||
    !migration.hydrationAllowed
  ) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode,
      cleanStart,
      migration,
      rawMainState: null,
      error: migration.error || `migration_${migration.status}`,
    };
  }

  const readRes = readNamespacedItemStrict("mainState", mode);
  if (!readRes.ok) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode,
      cleanStart,
      migration,
      rawMainState: null,
      error: `state_read_failed:${readRes.error}`,
    };
  }

  const raw = readRes.value ?? null;
  if (raw !== null && !isValidValueForKey("mainState", raw)) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode,
      cleanStart,
      migration,
      rawMainState: null,
      error: "state_corrupted",
    };
  }

  return {
    hydrationAllowed: true,
    persistenceAllowed: true,
    mode,
    cleanStart,
    migration,
    rawMainState: raw,
  };
}

export interface ContextStartupGateResult extends StartupGateResult {
  context: PersonalStorageContext | null;
}

export interface OperationStartupGateResult extends StartupGateResult {
  context: StorageOperationContext | null;
}

function makeSkippedMigrationReport(status: "completed" | "not_started"): MigrationReport {
  const nowIso = new Date().toISOString();
  return {
    ok: status === "completed",
    status,
    hydrationAllowed: status === "completed",
    ran: false,
    recoveredFromPartial: false,
    meta: {
      version: 2,
      status,
      startedAt: nowIso,
      completedAt: status === "completed" ? nowIso : undefined,
      migratedToNormal: [],
      migratedToDemo: [],
      quarantinedKeys: [],
      backedUpKeys: [],
    },
  };
}

/**
 * Stage 3.4.2 explicit account/demo-scoped startup gate.
 * - Strictly requires a valid `PersonalStorageContext` (`{ kind: "demo" }` or
 *   `{ kind: "account"; accountId }`).
 * - NEVER invokes `runOneTimeCleanStart()` (destructive cleanup) or `runLegacyStorageMigration()`.
 * - Verifies clean-start safety metadata READ-ONLY; fails closed if absent, corrupt, unreadable,
 *   or incomplete without touching any unscoped legacy, Demo, quarantine, or backup records.
 * - Reads exclusively the validated Demo or `sangini_acct_<id>_*` key.
 */
export async function runSafeStartupGateForContext(
  ctx: PersonalStorageContext | null | undefined
): Promise<ContextStartupGateResult> {
  const validated = validatePersonalStorageContext(ctx);
  if (!validated.ok) {
    const nowIso = new Date().toISOString();
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode: "normal",
      context: null,
      cleanStart: {
        ok: false,
        status: "failed",
        hydrationAllowed: false,
        ran: false,
        recoveredFromPartial: false,
        removedKeys: [],
        error: validated.error,
        meta: {
          version: 1,
          status: "failed",
          startedAt: nowIso,
          failedAt: nowIso,
          lastError: validated.error,
          removedKeys: [],
        },
      },
      migration: makeSkippedMigrationReport("not_started"),
      rawMainState: null,
      error: validated.error,
    };
  }

  const validCtx = validated.context;
  const mode: StorageMode = validCtx.kind === "demo" ? "demo" : "normal";

  // Strictly READ-ONLY safety verification (NO destructive clean-start, NO legacy migration!)
  const cleanStart = verifyCleanStartSafetyStateOnly();
  if (
    !cleanStart.ok ||
    cleanStart.status !== "completed" ||
    !cleanStart.hydrationAllowed
  ) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode,
      context: validCtx,
      cleanStart,
      migration: makeSkippedMigrationReport("not_started"),
      rawMainState: null,
      error: cleanStart.error || `clean_start_${cleanStart.status}`,
    };
  }

  // Strictly read ONLY the validated Demo or `sangini_acct_<id>_*` key (never unscoped normal!)
  const readRes = readPersonalItemStrict("mainState", validCtx);
  if (!readRes.ok) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode,
      context: validCtx,
      cleanStart,
      migration: makeSkippedMigrationReport("completed"),
      rawMainState: null,
      error: `state_read_failed:${readRes.error}`,
    };
  }

  const raw = readRes.value ?? null;
  if (raw !== null && !isValidValueForKey("mainState", raw)) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode,
      context: validCtx,
      cleanStart,
      migration: makeSkippedMigrationReport("completed"),
      rawMainState: null,
      error: "state_corrupted",
    };
  }

  return {
    hydrationAllowed: true,
    persistenceAllowed: true,
    mode,
    context: validCtx,
    cleanStart,
    migration: makeSkippedMigrationReport("completed"),
    rawMainState: raw,
  };
}

/**
 * Explicit startup gate for `SanginiProvider` across all contexts:
 * - `account` / `demo`: delegates strictly to non-destructive `runSafeStartupGateForContext(ctx)`
 *   (NEVER triggers legacy migration or destructive clean-start!).
 * - `unauth_local`: explicitly runs the Stage 1 clean-start + legacy migration flow for the
 *   pre-auth prototype only.
 */
export async function runSafeStartupGateForOperationContext(
  ctx: StorageOperationContext | null | undefined
): Promise<OperationStartupGateResult> {
  const validated = validateStorageOperationContext(ctx);
  if (!validated.ok) {
    const res = await runSafeStartupGateForContext(
      ctx as PersonalStorageContext | null | undefined
    );
    return { ...res, context: null };
  }

  const validCtx = validated.context;
  if (validCtx.kind === "account" || validCtx.kind === "demo") {
    return runSafeStartupGateForContext(validCtx);
  }

  // Explicit `unauth_local` pre-auth prototype ONLY
  const cleanStart = await runOneTimeCleanStart();
  if (
    !cleanStart.ok ||
    cleanStart.status !== "completed" ||
    !cleanStart.hydrationAllowed
  ) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode: "normal",
      context: UNAUTH_LOCAL_STORAGE_CONTEXT,
      cleanStart,
      migration: makeSkippedMigrationReport("not_started"),
      rawMainState: null,
      error: cleanStart.error || `clean_start_${cleanStart.status}`,
    };
  }

  const migration = runLegacyStorageMigration();
  if (
    !migration.ok ||
    migration.status !== "completed" ||
    !migration.hydrationAllowed
  ) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode: "normal",
      context: UNAUTH_LOCAL_STORAGE_CONTEXT,
      cleanStart,
      migration,
      rawMainState: null,
      error: migration.error || `migration_${migration.status}`,
    };
  }

  const readRes = readScopedItemStrict("mainState", UNAUTH_LOCAL_STORAGE_CONTEXT);
  if (!readRes.ok) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode: "normal",
      context: UNAUTH_LOCAL_STORAGE_CONTEXT,
      cleanStart,
      migration,
      rawMainState: null,
      error: `state_read_failed:${readRes.error}`,
    };
  }

  const raw = readRes.value ?? null;
  if (raw !== null && !isValidValueForKey("mainState", raw)) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode: "normal",
      context: UNAUTH_LOCAL_STORAGE_CONTEXT,
      cleanStart,
      migration,
      rawMainState: null,
      error: "state_corrupted",
    };
  }

  return {
    hydrationAllowed: true,
    persistenceAllowed: true,
    mode: "normal",
    context: UNAUTH_LOCAL_STORAGE_CONTEXT,
    cleanStart,
    migration,
    rawMainState: raw,
  };
}
