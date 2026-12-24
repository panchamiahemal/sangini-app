import { describe, it, expect, beforeEach } from "vitest";
import {
  CLEAN_START_META_KEY,
  CLEAN_START_VERSION,
  clearDemoNamespaceOnly,
  getLegacyBackup,
  getLegacyQuarantine,
  LEGACY_BACKUP_PREFIX,
  LEGACY_QUARANTINE_KEY,
  MIGRATION_META_KEY,
  readMigrationMeta,
  readNamespacedItem,
  resolveQuarantinedKey,
  runLegacyStorageMigration,
  setActiveStorageMode,
  STORAGE_KEYS,
  STORAGE_SCHEMA_VERSION,
} from "@/lib/persistence";
import { runSafeStartupGate } from "@/lib/startupGate";
import { createCleanInitialState, createSeedState } from "@/lib/seed";

type FaultHook = (key: string, value?: string) => void;
type TransformHook = (key: string, value: string | null) => string | null;

function createFaultyStorage() {
  const map = new Map<string, string>();
  const hooks = {
    onGet: null as FaultHook | null,
    onSet: null as FaultHook | null,
    onRemove: null as FaultHook | null,
    transformGet: null as TransformHook | null,
    skipRemove: null as ((key: string) => boolean) | null,
    skipSet: null as ((key: string) => boolean) | null,
  };

  return {
    map,
    hooks,
    storage: {
      getItem: (k: string) => {
        hooks.onGet?.(k);
        const val = map.has(k) ? map.get(k)! : null;
        return hooks.transformGet ? hooks.transformGet(k, val) : val;
      },
      setItem: (k: string, v: string) => {
        hooks.onSet?.(k, v);
        if (hooks.skipSet?.(k)) return;
        map.set(k, v);
      },
      removeItem: (k: string) => {
        hooks.onRemove?.(k);
        if (hooks.skipRemove?.(k)) return;
        map.delete(k);
      },
      clear: () => map.clear(),
    },
    resetFaults: () => {
      hooks.onGet = null;
      hooks.onSet = null;
      hooks.onRemove = null;
      hooks.transformGet = null;
      hooks.skipRemove = null;
      hooks.skipSet = null;
    },
  };
}

function makeQuotaError(): Error {
  const err = new Error("Storage quota exceeded");
  err.name = "QuotaExceededError";
  return err;
}

function createWebLocksMock() {
  let queue: Promise<void> = Promise.resolve();
  return {
    request: async <T,>(
      _name: string,
      _opts: { mode?: "exclusive" | "shared" },
      cb: () => Promise<T>
    ): Promise<T> => {
      let release!: () => void;
      const prev = queue;
      queue = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;
      try {
        return await cb();
      } finally {
        release();
      }
    },
  };
}

describe("Phase 2.1.3 — Migration failure injection & recovery", () => {
  let fs: ReturnType<typeof createFaultyStorage>;
  let session: ReturnType<typeof createFaultyStorage>;

  beforeEach(() => {
    fs = createFaultyStorage();
    session = createFaultyStorage();
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage: fs.storage,
      sessionStorage: session.storage,
      dispatchEvent: () => true,
    };
    Object.defineProperty(globalThis, "navigator", {
      value: { locks: createWebLocksMock() },
      configurable: true,
    });
    // Simulate post-clean-start state when testing retained migration/quarantine safeguards
    fs.map.set(
      CLEAN_START_META_KEY,
      JSON.stringify({
        version: CLEAN_START_VERSION,
        status: "completed",
        startedAt: "2026-12-24T00:00:00.000Z",
        completedAt: "2026-12-24T00:00:00.000Z",
        removedKeys: [],
      })
    );
  });

  const makeAmbiguousMain = () =>
    JSON.stringify({
      profile: { name: "Legacy User", city: "Surat", language: "gu" },
      expenses: [{ id: "e1", title: "Milk", amount: 60 }],
    });

  const makeDemoMain = () =>
    JSON.stringify({ ...createSeedState(), isDemoMode: true });

  const makeNormalMain = (name = "Personal User") => {
    const s = createCleanInitialState();
    s.profile.name = name;
    s.profile.city = "Rajkot";
    s.profile.onboarded = true;
    return JSON.stringify(s);
  };

  it("1. backup write failure keeps source intact and blocks hydration", () => {
    const raw = makeAmbiguousMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, raw);
    fs.hooks.onSet = (k) => {
      if (k === `${LEGACY_BACKUP_PREFIX}mainState`) throw new Error("disk error");
    };

    const report = runLegacyStorageMigration();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(raw);
    expect(fs.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBeUndefined();
    expect(readMigrationMeta()?.status).toBe("failed");
  });

  it("2. backup read-back mismatch preserves source and fails safely", () => {
    const raw = makeAmbiguousMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, raw);
    fs.hooks.transformGet = (k, v) =>
      k === `${LEGACY_BACKUP_PREFIX}mainState` && v !== null ? `${v}CORRUPT` : v;

    const report = runLegacyStorageMigration();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(raw);
    expect(getLegacyQuarantine().mainState).toBeUndefined();
  });

  it("3. quarantine write failure preserves source and backup and blocks hydration", () => {
    const raw = makeAmbiguousMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, raw);
    fs.hooks.onSet = (k) => {
      if (k === LEGACY_QUARANTINE_KEY) throw new Error("quarantine write failed");
    };

    const report = runLegacyStorageMigration();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(raw);
    expect(fs.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe(raw);
  });

  it("4. quarantine read-back mismatch preserves source and backup", () => {
    const raw = makeAmbiguousMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, raw);
    fs.hooks.transformGet = (k, v) =>
      k === LEGACY_QUARANTINE_KEY && v !== null ? "{}" : v;

    const report = runLegacyStorageMigration();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(raw);
    expect(fs.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe(raw);
  });

  it("5. destination namespace write failure keeps source and backup intact", () => {
    const demoRaw = makeDemoMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, demoRaw);
    fs.hooks.onSet = (k) => {
      if (k === STORAGE_KEYS.mainState.demo) throw new Error("demo write fail");
    };

    const report = runLegacyStorageMigration();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(demoRaw);
    expect(fs.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe(demoRaw);
    expect(fs.map.get(STORAGE_KEYS.mainState.demo)).toBeUndefined();
  });

  it("6. destination read-back mismatch keeps source and backup intact", () => {
    const demoRaw = makeDemoMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, demoRaw);
    let wroteDemo = false;
    fs.hooks.onSet = (k) => {
      if (k === STORAGE_KEYS.mainState.demo) wroteDemo = true;
    };
    fs.hooks.transformGet = (k, v) =>
      k === STORAGE_KEYS.mainState.demo && wroteDemo ? "{broken" : v;

    const report = runLegacyStorageMigration();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(demoRaw);
    expect(fs.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe(demoRaw);
  });

  it("7. source removal failure keeps backup and destination and marks failed", () => {
    const demoRaw = makeDemoMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, demoRaw);
    fs.hooks.skipRemove = (k) => k === STORAGE_KEYS.mainState.normal;

    const report = runLegacyStorageMigration();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(demoRaw);
    expect(fs.map.get(STORAGE_KEYS.mainState.demo)).toBe(demoRaw);
    expect(fs.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe(demoRaw);
    expect(readMigrationMeta()?.status).toBe("failed");
  });

  it("8. initial metadata write failure aborts BEFORE modifying any legacy data", () => {
    const raw = makeAmbiguousMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, raw);
    fs.hooks.onSet = (k) => {
      if (k === MIGRATION_META_KEY) throw new Error("meta init failed");
    };

    const report = runLegacyStorageMigration();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.failedStep).toBe("write_initial_meta");
    expect(report.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(raw);
    expect(fs.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBeUndefined();
    expect(fs.map.get(LEGACY_QUARANTINE_KEY)).toBeUndefined();
  });

  it("9. final completed metadata write failure leaves migration unsuccessful", () => {
    const raw = makeNormalMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, raw);
    fs.hooks.onSet = (k, v) => {
      if (k === MIGRATION_META_KEY && v?.includes('"status":"completed"')) {
        throw new Error("final meta write failed");
      }
    };

    const report = runLegacyStorageMigration();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(raw);
    expect(readMigrationMeta()?.status).not.toBe("completed");
  });

  it("10. QuotaExceededError preserves original data and stays retryable", () => {
    const raw = makeAmbiguousMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, raw);
    fs.hooks.onSet = (k) => {
      if (k === `${LEGACY_BACKUP_PREFIX}mainState`) throw makeQuotaError();
    };

    const failed = runLegacyStorageMigration();
    expect(failed.ok).toBe(false);
    expect(failed.error).toContain("QuotaExceededError");
    expect(failed.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(raw);

    // Retry after freeing quota succeeds cleanly
    fs.resetFaults();
    const retried = runLegacyStorageMigration();
    expect(retried.ok).toBe(true);
    expect(retried.status).toBe("completed");
    expect(retried.hydrationAllowed).toBe(true);
    expect(getLegacyQuarantine().mainState?.rawValue).toBe(raw);
  });

  it("11. storage read failure blocks migration and hydration without overwriting data", async () => {
    const raw = makeNormalMain("Protected User");
    fs.map.set(STORAGE_KEYS.mainState.normal, raw);
    fs.hooks.onGet = (k) => {
      if (k === STORAGE_KEYS.mainState.normal) throw new Error("read denied");
    };

    const gate = await runSafeStartupGate("normal");
    expect(gate.hydrationAllowed).toBe(false);
    expect(gate.persistenceAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(raw);
  });

  it("12-16. interruption after backup, destination, quarantine, and before source removal recover safely on restart", () => {
    // 12: Interruption right after backup creation
    const ambRaw = makeAmbiguousMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, ambRaw);
    fs.map.set(`${LEGACY_BACKUP_PREFIX}mainState`, ambRaw);
    fs.map.set(
      MIGRATION_META_KEY,
      JSON.stringify({
        version: STORAGE_SCHEMA_VERSION,
        status: "in_progress",
        startedAt: "2026-12-24T00:00:00.000Z",
        migratedToNormal: [],
        migratedToDemo: [],
        quarantinedKeys: [],
        backedUpKeys: ["mainState"],
      })
    );
    const r12 = runLegacyStorageMigration();
    expect(r12.ok).toBe(true);
    expect(r12.recoveredFromPartial).toBe(true);
    expect(getLegacyQuarantine().mainState?.rawValue).toBe(ambRaw);
    expect(readNamespacedItem("mainState", "normal")).toBeNull();

    // 13 & 15: Interruption after destination creation, before source removal
    fs.map.clear();
    const demoRaw = makeDemoMain();
    fs.map.set(STORAGE_KEYS.mainState.normal, demoRaw);
    fs.map.set(STORAGE_KEYS.mainState.demo, demoRaw);
    fs.map.set(`${LEGACY_BACKUP_PREFIX}mainState`, demoRaw);
    fs.map.set(
      MIGRATION_META_KEY,
      JSON.stringify({
        version: STORAGE_SCHEMA_VERSION,
        status: "in_progress",
        startedAt: "2026-12-24T00:00:00.000Z",
        migratedToNormal: [],
        migratedToDemo: ["mainState"],
        quarantinedKeys: [],
        backedUpKeys: ["mainState"],
      })
    );
    const r13 = runLegacyStorageMigration();
    expect(r13.ok).toBe(true);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBeUndefined();
    expect(fs.map.get(STORAGE_KEYS.mainState.demo)).toBe(demoRaw);

    // 14: Interruption after quarantine creation, before final completed marker
    fs.map.clear();
    fs.map.set(`${LEGACY_BACKUP_PREFIX}mainState`, ambRaw);
    fs.map.set(
      LEGACY_QUARANTINE_KEY,
      JSON.stringify({
        mainState: {
          key: "mainState",
          legacyStorageKey: STORAGE_KEYS.mainState.normal,
          rawValue: ambRaw,
          reason: "ambiguous_legacy_origin",
          detectedAt: "2026-12-24T00:00:00.000Z",
        },
      })
    );
    fs.map.set(
      MIGRATION_META_KEY,
      JSON.stringify({
        version: STORAGE_SCHEMA_VERSION,
        status: "in_progress",
        startedAt: "2026-12-24T00:00:00.000Z",
        migratedToNormal: [],
        migratedToDemo: [],
        quarantinedKeys: ["mainState"],
        backedUpKeys: ["mainState"],
      })
    );
    const r14 = runLegacyStorageMigration();
    expect(r14.ok).toBe(true);
    expect(r14.status).toBe("completed");
    expect(getLegacyQuarantine().mainState?.rawValue).toBe(ambRaw);
    expect(readNamespacedItem("mainState", "normal")).toBeNull();
  });

  it("17 & 18. retry after failed migration preserves existing valid personal data untouched", async () => {
    const personal = makeNormalMain("Rekha Mehta");
    fs.map.set(STORAGE_KEYS.mainState.normal, personal);
    fs.hooks.onSet = (k) => {
      if (k === MIGRATION_META_KEY) throw new Error("temp glitch");
    };
    expect(runLegacyStorageMigration().ok).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(personal);

    fs.resetFaults();
    const retry = await runSafeStartupGate("normal");
    expect(retry.hydrationAllowed).toBe(true);
    expect(JSON.parse(retry.rawMainState!).profile.name).toBe("Rekha Mehta");
  });

  it("19. Normal Mode cannot hydrate ambiguous legacy data while migration is failed", async () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, makeAmbiguousMain());
    fs.hooks.onSet = (k) => {
      if (k === LEGACY_QUARANTINE_KEY) throw new Error("fail quarantine");
    };

    const gate = await runSafeStartupGate("normal");
    expect(gate.hydrationAllowed).toBe(false);
    expect(gate.persistenceAllowed).toBe(false);
    expect(gate.rawMainState).toBeNull();
  });

  it("20. Demo Mode cannot overwrite or clear Normal Mode records", () => {
    const personal = makeNormalMain("Sonal Dave");
    fs.map.set(STORAGE_KEYS.mainState.normal, personal);
    fs.map.set(STORAGE_KEYS.mainState.demo, makeDemoMain());

    setActiveStorageMode("demo");
    expect(clearDemoNamespaceOnly()).toBe(true);
    expect(fs.map.get(STORAGE_KEYS.mainState.demo)).toBeUndefined();
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(personal);

    // Outside Demo Mode, clearDemoNamespaceOnly rejects
    setActiveStorageMode("normal");
    expect(clearDemoNamespaceOnly()).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe(personal);
  });

  it("21. resolveQuarantinedKey never deletes the only valid backup when destination write fails", () => {
    const validGrocery = JSON.stringify([
      { id: "g1", name: "Wheat", quantity: "5kg", purchased: false },
    ]);
    fs.map.set(STORAGE_KEYS.groceryList.normal, validGrocery);
    const mig = runLegacyStorageMigration();
    expect(mig.ok).toBe(true);
    expect(getLegacyQuarantine().groceryList).toBeTruthy();

    // Inject destination write failure during explicit retain_normal
    fs.hooks.onSet = (k) => {
      if (k === STORAGE_KEYS.groceryList.normal) throw new Error("dest fail");
    };
    const res = resolveQuarantinedKey("groceryList", "retain_normal");
    expect(res.ok).toBe(false);
    expect(getLegacyBackup("groceryList")).toBe(validGrocery);
    expect(getLegacyQuarantine().groceryList?.rawValue).toBe(validGrocery);
    expect(fs.map.get(STORAGE_KEYS.groceryList.normal)).toBeUndefined();

    // Also inject quarantine update failure after destination succeeds => backup still intact
    fs.resetFaults();
    fs.hooks.onRemove = (k) => {
      if (k === LEGACY_QUARANTINE_KEY) throw new Error("q delete fail");
    };
    const res2 = resolveQuarantinedKey("groceryList", "retain_normal");
    expect(res2.ok).toBe(false);
    expect(getLegacyBackup("groceryList")).toBe(validGrocery);
    expect(fs.map.get(STORAGE_KEYS.groceryList.normal)).toBe(validGrocery);
  });
});
