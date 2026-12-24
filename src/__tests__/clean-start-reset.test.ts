import { describe, it, expect, beforeEach } from "vitest";
import {
  APP_KEYS,
  CLEAN_START_LOCK_KEY,
  CLEAN_START_LOCK_TTL_MS,
  CLEAN_START_META_KEY,
  CLEAN_START_VERSION,
  getCleanStartTargetKeys,
  LEGACY_BACKUP_PREFIX,
  LEGACY_QUARANTINE_KEY,
  MIGRATION_META_KEY,
  normalizeAccountScope,
  readCleanStartMeta,
  readCleanStartMetaStrict,
  readNamespacedItem,
  readNamespacedItemStrict,
  removeNamespacedItem,
  resolveStorageKey,
  resolveStorageKeyResult,
  runOneTimeCleanStart,
  setActiveStorageMode,
  STORAGE_KEYS,
  writeNamespacedItem,
} from "@/lib/persistence";
import { runSafeStartupGate } from "@/lib/startupGate";
import { createCleanInitialState, createSeedState } from "@/lib/seed";

function createFaultyStorage() {
  const map = new Map<string, string>();
  const hooks = {
    onGet: null as ((k: string) => void) | null,
    onSet: null as ((k: string, v: string) => void) | null,
    onRemove: null as ((k: string) => void) | null,
    skipRemove: null as ((k: string) => boolean) | null,
  };
  return {
    map,
    hooks,
    storage: {
      getItem: (k: string) => {
        hooks.onGet?.(k);
        return map.has(k) ? map.get(k)! : null;
      },
      setItem: (k: string, v: string) => {
        hooks.onSet?.(k, v);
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
      hooks.skipRemove = null;
    },
  };
}

describe("Stage 1 — Versioned one-time clean start & future account namespace isolation", () => {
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
  });

  it("removes ALL explicit obsolete Sangini user/demo/legacy keys while preserving unrelated & app config keys", () => {
    const targets = getCleanStartTargetKeys();
    for (const k of targets) {
      fs.map.set(k, JSON.stringify({ old: true, key: k }));
    }
    // Unrelated browser/third-party keys + app-wide non-personal config
    fs.map.set("unrelated_site_pref", "dark-mode");
    fs.map.set("analytics_opt_out", "1");
    fs.map.set(APP_KEYS.firstVisitTs, "1700000000000");
    fs.map.set(APP_KEYS.feedbackDismissedUntil, "1700090000000");

    const report = runOneTimeCleanStart();
    expect(report.ok).toBe(true);
    expect(report.status).toBe("completed");
    expect(report.hydrationAllowed).toBe(true);
    expect(report.ran).toBe(true);
    expect(report.removedKeys.length).toBe(targets.length);

    for (const k of targets) {
      expect(fs.map.get(k)).toBeUndefined();
    }
    // Unrelated & app config preserved untouched
    expect(fs.map.get("unrelated_site_pref")).toBe("dark-mode");
    expect(fs.map.get("analytics_opt_out")).toBe("1");
    expect(fs.map.get(APP_KEYS.firstVisitTs)).toBe("1700000000000");
    expect(fs.map.get(APP_KEYS.feedbackDismissedUntil)).toBe("1700090000000");
  });

  it("runs only once: newly created user data is NEVER deleted on subsequent launches", () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, JSON.stringify({ old: true }));
    const first = runOneTimeCleanStart();
    expect(first.ok).toBe(true);
    expect(first.ran).toBe(true);

    // User creates fresh personal records after clean start
    const fresh = createCleanInitialState();
    fresh.profile.name = "Asha";
    fresh.profile.city = "Rajkot";
    fresh.profile.onboarded = true;
    writeNamespacedItem("mainState", JSON.stringify(fresh), "normal");
    writeNamespacedItem(
      "groceryList",
      JSON.stringify([{ id: "g1", name: "Rice", quantity: "1kg", purchased: false }]),
      "normal"
    );

    const second = runOneTimeCleanStart();
    expect(second.ok).toBe(true);
    expect(second.ran).toBe(false);
    expect(JSON.parse(readNamespacedItem("mainState", "normal")!).profile.name).toBe("Asha");
    expect(JSON.parse(readNamespacedItem("groceryList", "normal")!)).toHaveLength(1);
  });

  it("aborts BEFORE deleting any key if initial in_progress marker cannot be saved", () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");
    fs.map.set(STORAGE_KEYS.groceryList.normal, "OLD_GROCERY");
    fs.hooks.onSet = (k) => {
      if (k === CLEAN_START_META_KEY) throw new Error("QuotaExceededError");
    };

    const report = runOneTimeCleanStart();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe("OLD_MAIN");
    expect(fs.map.get(STORAGE_KEYS.groceryList.normal)).toBe("OLD_GROCERY");
  });

  it("fails safely and blocks hydration if key removal fails verification, then retries cleanly", () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");
    fs.map.set(STORAGE_KEYS.mealPlan.normal, "OLD_MEAL");
    fs.hooks.skipRemove = (k) => k === STORAGE_KEYS.mealPlan.normal;

    const failed = runOneTimeCleanStart();
    expect(failed.ok).toBe(false);
    expect(failed.status).toBe("failed");
    expect(failed.hydrationAllowed).toBe(false);
    expect(failed.failedKey).toBe(STORAGE_KEYS.mealPlan.normal);
    expect(fs.map.get(STORAGE_KEYS.mealPlan.normal)).toBe("OLD_MEAL");
    expect(readCleanStartMeta()?.status).toBe("failed");

    // Startup gate MUST block hydration while clean start is incomplete
    const blockedGate = runSafeStartupGate("normal");
    expect(blockedGate.hydrationAllowed).toBe(false);
    expect(blockedGate.persistenceAllowed).toBe(false);

    // Retry after fault clears completes cleanly
    fs.resetFaults();
    const retried = runSafeStartupGate("normal");
    expect(retried.hydrationAllowed).toBe(true);
    expect(retried.persistenceAllowed).toBe(true);
    expect(retried.cleanStart.status).toBe("completed");
    expect(retried.cleanStart.recoveredFromPartial).toBe(true);
    expect(fs.map.get(STORAGE_KEYS.mealPlan.normal)).toBeUndefined();
  });

  it("fails safely if final completed marker cannot be saved", () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");
    fs.hooks.onSet = (k, v) => {
      if (k === CLEAN_START_META_KEY && v.includes('"status":"completed"')) {
        throw new Error("final write failed");
      }
    };

    const report = runOneTimeCleanStart();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(readCleanStartMeta()?.status).not.toBe("completed");
  });

  it("recovers cleanly from an interrupted in_progress clean start", () => {
    fs.map.set(
      CLEAN_START_META_KEY,
      JSON.stringify({
        version: CLEAN_START_VERSION,
        status: "in_progress",
        startedAt: "2026-12-24T00:00:00.000Z",
        removedKeys: [STORAGE_KEYS.mainState.normal],
      })
    );
    fs.map.set(STORAGE_KEYS.mainState.demo, "OLD_DEMO");
    fs.map.set(MIGRATION_META_KEY, '{"old":true}');
    fs.map.set(LEGACY_QUARANTINE_KEY, '{"old":true}');
    fs.map.set(`${LEGACY_BACKUP_PREFIX}mainState`, '{"old":true}');

    const report = runOneTimeCleanStart();
    expect(report.ok).toBe(true);
    expect(report.recoveredFromPartial).toBe(true);
    expect(report.status).toBe("completed");
    expect(fs.map.get(STORAGE_KEYS.mainState.demo)).toBeUndefined();
    expect(fs.map.get(MIGRATION_META_KEY)).toBeUndefined();
    expect(fs.map.get(LEGACY_QUARANTINE_KEY)).toBeUndefined();
    expect(fs.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBeUndefined();
  });

  it("blocks startup safely on storage read failure without deleting or overwriting data", () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "PROTECTED");
    fs.hooks.onGet = (k) => {
      if (k === CLEAN_START_META_KEY) throw new Error("SecurityError");
    };

    const gate = runSafeStartupGate("normal");
    expect(gate.hydrationAllowed).toBe(false);
    expect(gate.persistenceAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe("PROTECTED");
  });

  it("clean initial state contains zero fictional records and defaults to Gujarati", () => {
    const clean = createCleanInitialState();
    expect(clean.profile.name).toBe("");
    expect(clean.profile.city).toBe("");
    expect(clean.profile.language).toBe("gu");
    expect(clean.familyMembers).toEqual([]);
    expect(clean.expenses).toEqual([]);
    expect(clean.vendors).toEqual([]);
    expect(clean.homeStaff).toEqual([]);
    expect(clean.maidAttendance).toEqual([]);
    expect(clean.mealHistory ?? []).toEqual([]);
    expect(clean.isDemoMode).toBe(false);

    // Demo Mode remains completely separate
    const demo = createSeedState();
    expect(demo.expenses.length).toBeGreaterThan(0);
    expect(clean.expenses).toEqual([]);
  });

  it("prepares account-specific local namespaces without fake IDs or Demo Mode crossover", () => {
    expect(normalizeAccountScope(undefined)).toBeNull();
    expect(normalizeAccountScope("")).toBeNull();
    expect(normalizeAccountScope("a")).toBeNull();
    expect(normalizeAccountScope("bad/id space")).toBeNull();
    expect(normalizeAccountScope("usr_12345")).toBe("usr_12345");

    // Unscoped Normal preserves existing key name
    expect(resolveStorageKey("mainState", "normal")).toBe(STORAGE_KEYS.mainState.normal);
    // Scoped accounts are strictly isolated from each other and from unscoped Normal
    const acctA = resolveStorageKey("mainState", "normal", "acct_alpha");
    const acctB = resolveStorageKey("mainState", "normal", "acct_beta");
    expect(acctA).not.toBe(acctB);
    expect(acctA).not.toBe(STORAGE_KEYS.mainState.normal);
    expect(acctA).toBe(`sangini_acct_acct_alpha_${STORAGE_KEYS.mainState.normal}`);

    // Demo Mode ALWAYS ignores accountId so Demo data can never collide with real accounts
    expect(resolveStorageKey("mainState", "demo", "acct_alpha")).toBe(STORAGE_KEYS.mainState.demo);

    setActiveStorageMode("normal");
    writeNamespacedItem("groceryList", "A_ITEMS", "normal", "acct_alpha");
    writeNamespacedItem("groceryList", "B_ITEMS", "normal", "acct_beta");
    writeNamespacedItem("groceryList", "LOCAL_ITEMS", "normal");
    writeNamespacedItem("groceryList", "DEMO_ITEMS", "demo");
    expect(readNamespacedItem("groceryList", "normal", "acct_alpha")).toBe("A_ITEMS");
    expect(readNamespacedItem("groceryList", "normal", "acct_beta")).toBe("B_ITEMS");
    expect(readNamespacedItem("groceryList", "normal")).toBe("LOCAL_ITEMS");
    expect(readNamespacedItem("groceryList", "demo")).toBe("DEMO_ITEMS");
  });

  it("Stage 1.1 (1): fails closed on corrupted clean-start metadata without overwriting marker or deleting personal data", () => {
    const cases: { label: string; raw: string }[] = [
      { label: "invalid JSON", raw: "{broken-json" },
      { label: "empty string", raw: "   " },
      { label: "array instead of object", raw: "[]" },
      {
        label: "invalid status",
        raw: JSON.stringify({
          version: 1,
          status: "done_ish",
          startedAt: "2026-12-24T00:00:00.000Z",
          removedKeys: [],
        }),
      },
      {
        label: "missing version",
        raw: JSON.stringify({
          status: "completed",
          startedAt: "2026-12-24T00:00:00.000Z",
          completedAt: "2026-12-24T00:00:00.000Z",
          removedKeys: [],
        }),
      },
      {
        label: "invalid version (0)",
        raw: JSON.stringify({
          version: 0,
          status: "completed",
          startedAt: "2026-12-24T00:00:00.000Z",
          completedAt: "2026-12-24T00:00:00.000Z",
          removedKeys: [],
        }),
      },
      {
        label: "completed with malformed removedKeys (non-array)",
        raw: JSON.stringify({
          version: 1,
          status: "completed",
          startedAt: "2026-12-24T00:00:00.000Z",
          completedAt: "2026-12-24T00:00:00.000Z",
          removedKeys: "all",
        }),
      },
      {
        label: "completed with malformed removedKeys (non-string item)",
        raw: JSON.stringify({
          version: 1,
          status: "completed",
          startedAt: "2026-12-24T00:00:00.000Z",
          completedAt: "2026-12-24T00:00:00.000Z",
          removedKeys: [123],
        }),
      },
      {
        label: "completed missing completedAt",
        raw: JSON.stringify({
          version: 1,
          status: "completed",
          startedAt: "2026-12-24T00:00:00.000Z",
          removedKeys: [],
        }),
      },
      {
        label: "invalid startedAt timestamp",
        raw: JSON.stringify({
          version: 1,
          status: "in_progress",
          startedAt: "not-a-date",
          removedKeys: [],
        }),
      },
    ];

    for (const c of cases) {
      fs.map.clear();
      fs.map.set(STORAGE_KEYS.mainState.normal, "PERSONAL_DATA_KEEP_SAFE");
      fs.map.set(CLEAN_START_META_KEY, c.raw);

      const strict = readCleanStartMetaStrict();
      expect(strict.state, c.label).toBe("corrupt");

      const report = runOneTimeCleanStart();
      expect(report.ok, c.label).toBe(false);
      expect(report.hydrationAllowed, c.label).toBe(false);
      expect(report.ran, c.label).toBe(false);
      // Marker must NOT be silently overwritten with in_progress
      expect(fs.map.get(CLEAN_START_META_KEY), c.label).toBe(c.raw);
      // Personal data must NOT be deleted
      expect(fs.map.get(STORAGE_KEYS.mainState.normal), c.label).toBe(
        "PERSONAL_DATA_KEEP_SAFE"
      );

      // Startup gate must block hydration & persistence
      const gate = runSafeStartupGate("normal");
      expect(gate.hydrationAllowed, c.label).toBe(false);
      expect(gate.persistenceAllowed, c.label).toBe(false);
    }
  });

  it("Stage 1.1 (2): invalid explicitly supplied account IDs fail closed and never touch unscoped Normal storage", () => {
    setActiveStorageMode("normal");
    fs.map.set(STORAGE_KEYS.mainState.normal, "UNSCOPED_PERSONAL");
    fs.map.set(STORAGE_KEYS.groceryList.normal, "UNSCOPED_GROCERY");

    const invalidIds = ["", "   ", "ab", "bad/id", "has space", "x".repeat(65)];
    for (const badId of invalidIds) {
      expect(resolveStorageKeyResult("mainState", "normal", badId)).toEqual({
        ok: false,
        error: "invalid_account_scope",
      });
      expect(() => resolveStorageKey("mainState", "normal", badId)).toThrow(
        "invalid_account_scope"
      );
      expect(readNamespacedItemStrict("mainState", "normal", badId)).toEqual({
        ok: false,
        error: "invalid_account_scope",
      });
      expect(readNamespacedItem("mainState", "normal", badId)).toBeNull();
      expect(writeNamespacedItem("mainState", "OVERWRITE", "normal", badId)).toBe(false);
      expect(removeNamespacedItem("groceryList", "normal", badId)).toBe(false);
    }

    // Unscoped personal keys remain 100% untouched
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe("UNSCOPED_PERSONAL");
    expect(fs.map.get(STORAGE_KEYS.groceryList.normal)).toBe("UNSCOPED_GROCERY");

    // Genuinely absent accountId (undefined / null) still preserves pre-auth Normal behavior
    expect(readNamespacedItem("mainState", "normal")).toBe("UNSCOPED_PERSONAL");
    expect(readNamespacedItem("mainState", "normal", null)).toBe("UNSCOPED_PERSONAL");

    // Demo Mode remains completely isolated regardless of accountId
    expect(resolveStorageKeyResult("mainState", "demo", "bad/id")).toEqual({
      ok: true,
      storageKey: STORAGE_KEYS.mainState.demo,
    });
  });

  it("Stage 1.1 (3): cross-tab lock prevents concurrent clean-start and recovers after stale lease expiry", () => {
    const t0 = 1_700_000_000_000;
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");
    // Simulate tab_A holding an active unexpired lease
    fs.map.set(
      CLEAN_START_LOCK_KEY,
      JSON.stringify({
        ownerId: "tab_A",
        acquiredAt: t0,
        expiresAt: t0 + CLEAN_START_LOCK_TTL_MS,
      })
    );

    // tab_B attempts to start while tab_A holds lock => blocked, deletes nothing, blocks hydration
    const tabB = runOneTimeCleanStart({ ownerId: "tab_B", nowMs: t0 + 1_000 });
    expect(tabB.ok).toBe(false);
    expect(tabB.status).toBe("in_progress");
    expect(tabB.hydrationAllowed).toBe(false);
    expect(tabB.ran).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe("OLD_MAIN");

    // Once tab_A's lease expires (stale crash recovery), tab_B completes safely
    const recovered = runOneTimeCleanStart({
      ownerId: "tab_B",
      nowMs: t0 + CLEAN_START_LOCK_TTL_MS + 500,
    });
    expect(recovered.ok).toBe(true);
    expect(recovered.status).toBe("completed");
    expect(recovered.hydrationAllowed).toBe(true);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBeUndefined();
    expect(fs.map.get(CLEAN_START_LOCK_KEY)).toBeUndefined();
  });

  it("Stage 1.1 (3): stale in_progress operation cannot overwrite a valid completed marker written by another tab", () => {
    const completedMarker = JSON.stringify({
      version: CLEAN_START_VERSION,
      status: "completed",
      startedAt: "2026-12-24T00:00:00.000Z",
      completedAt: "2026-12-24T00:00:05.000Z",
      removedKeys: [STORAGE_KEYS.mainState.normal],
    });
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");

    // Simulate another tab finishing & writing valid completed right after tab_A starts removing
    let injectedCompleted = false;
    fs.hooks.onRemove = (k) => {
      if (k === STORAGE_KEYS.mainState.normal && !injectedCompleted) {
        injectedCompleted = true;
        fs.map.set(CLEAN_START_META_KEY, completedMarker);
      }
    };

    const report = runOneTimeCleanStart({ ownerId: "tab_A" });
    expect(report.ok).toBe(true);
    expect(report.status).toBe("completed");
    // Exact completed marker from the winning tab preserved intact (never overwritten with in_progress)
    expect(fs.map.get(CLEAN_START_META_KEY)).toBe(completedMarker);
  });
});
