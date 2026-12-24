import {
  getActiveStorageMode,
  isValidValueForKey,
  readNamespacedItemStrict,
  runLegacyStorageMigration,
  runOneTimeCleanStart,
  type CleanStartReport,
  type MigrationReport,
  type StorageMode,
} from "@/lib/persistence";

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
