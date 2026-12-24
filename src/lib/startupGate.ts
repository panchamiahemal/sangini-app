import {
  getActiveStorageMode,
  isValidValueForKey,
  readNamespacedItemStrict,
  runLegacyStorageMigration,
  type MigrationReport,
  type StorageMode,
} from "@/lib/persistence";

export interface StartupGateResult {
  hydrationAllowed: boolean;
  persistenceAllowed: boolean;
  mode: StorageMode;
  migration: MigrationReport;
  rawMainState: string | null;
  error?: string;
}

/**
 * Strict startup sequence guarding hydration and persistence:
 * 1. Run legacy migration.
 * 2. Verify migration succeeded (`status === "completed"` and `hydrationAllowed === true`).
 * 3. Only after verified completion, read active Normal/Demo namespace strictly.
 * 4. If migration failed OR storage read failed OR stored Normal record is corrupted,
 *    BLOCK hydration and persistence so clean defaults never overwrite personal data.
 */
export function runSafeStartupGate(explicitMode?: StorageMode): StartupGateResult {
  const mode = explicitMode ?? getActiveStorageMode();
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
      migration,
      rawMainState: null,
      error:
        migration.error ||
        `migration_${migration.status}`,
    };
  }

  const readRes = readNamespacedItemStrict("mainState", mode);
  if (!readRes.ok) {
    return {
      hydrationAllowed: false,
      persistenceAllowed: false,
      mode,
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
      migration,
      rawMainState: null,
      error: "state_corrupted",
    };
  }

  return {
    hydrationAllowed: true,
    persistenceAllowed: true,
    mode,
    migration,
    rawMainState: raw,
  };
}
