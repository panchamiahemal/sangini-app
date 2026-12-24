import { describe, it, expect, beforeEach } from "vitest";
import {
  APP_KEYS,
  CLEAN_START_LOCK_NAME,
  CLEAN_START_META_KEY,
  CLEAN_START_VERSION,
  getCleanStartTargetKeys,
  isValidIsoTimestamp,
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

/**
 * Faithful in-memory FIFO exclusive Web Locks API model.
 * Tracks concurrency invariants (`activeHolders`, `maxConcurrentHolders`, `requests`).
 */
function createExclusiveWebLocks() {
  let queue: Promise<void> = Promise.resolve();
  let activeHolders = 0;
  let maxConcurrentHolders = 0;
  const requestedNames: string[] = [];
  const requestedModes: string[] = [];
  const events: string[] = [];

  return {
    get activeHolders() {
      return activeHolders;
    },
    get maxConcurrentHolders() {
      return maxConcurrentHolders;
    },
    requestedNames,
    requestedModes,
    events,
    locks: {
      request: async <T,>(
        name: string,
        opts: { mode?: "exclusive" | "shared" },
        cb: () => Promise<T>
      ): Promise<T> => {
        requestedNames.push(name);
        requestedModes.push(opts?.mode || "exclusive");
        events.push(`queued:${name}`);

        let release!: () => void;
        const prev = queue;
        queue = new Promise<void>((resolve) => {
          release = resolve;
        });
        await prev;

        activeHolders += 1;
        if (activeHolders > maxConcurrentHolders) {
          maxConcurrentHolders = activeHolders;
        }
        events.push(`acquired:${name}`);
        try {
          return await cb();
        } finally {
          activeHolders -= 1;
          events.push(`released:${name}`);
          release();
        }
      },
    },
  };
}

function setNavigatorLocks(locks: unknown) {
  Object.defineProperty(globalThis, "navigator", {
    value: locks === undefined ? {} : { locks },
    configurable: true,
  });
}

describe("Stage 1.2 — Web Locks clean start, strict ISO-8601 & fail-closed scoping", () => {
  let fs: ReturnType<typeof createFaultyStorage>;
  let session: ReturnType<typeof createFaultyStorage>;
  let webLocks: ReturnType<typeof createExclusiveWebLocks>;

  beforeEach(() => {
    fs = createFaultyStorage();
    session = createFaultyStorage();
    webLocks = createExclusiveWebLocks();
    (globalThis as unknown as Record<string, unknown>).window = {
      localStorage: fs.storage,
      sessionStorage: session.storage,
      dispatchEvent: () => true,
    };
    setNavigatorLocks(webLocks.locks);
  });

  it("removes ALL explicit obsolete Sangini user/demo/legacy keys while preserving unrelated & app config keys", async () => {
    const targets = getCleanStartTargetKeys();
    for (const k of targets) {
      fs.map.set(k, JSON.stringify({ old: true, key: k }));
    }
    fs.map.set("unrelated_site_pref", "dark-mode");
    fs.map.set("analytics_opt_out", "1");
    fs.map.set(APP_KEYS.firstVisitTs, "1700000000000");
    fs.map.set(APP_KEYS.feedbackDismissedUntil, "1700090000000");

    const report = await runOneTimeCleanStart();
    expect(report.ok).toBe(true);
    expect(report.status).toBe("completed");
    expect(report.hydrationAllowed).toBe(true);
    expect(report.ran).toBe(true);
    expect(report.removedKeys.length).toBe(targets.length);
    expect(webLocks.requestedNames).toEqual([CLEAN_START_LOCK_NAME]);
    expect(webLocks.requestedModes).toEqual(["exclusive"]);
    expect(webLocks.activeHolders).toBe(0);

    for (const k of targets) {
      expect(fs.map.get(k)).toBeUndefined();
    }
    expect(fs.map.get("unrelated_site_pref")).toBe("dark-mode");
    expect(fs.map.get("analytics_opt_out")).toBe("1");
    expect(fs.map.get(APP_KEYS.firstVisitTs)).toBe("1700000000000");
    expect(fs.map.get(APP_KEYS.feedbackDismissedUntil)).toBe("1700090000000");
  });

  it("runs only once: newly created user data is NEVER deleted on subsequent launches", async () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, JSON.stringify({ old: true }));
    const first = await runOneTimeCleanStart();
    expect(first.ok).toBe(true);
    expect(first.ran).toBe(true);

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

    const second = await runOneTimeCleanStart();
    expect(second.ok).toBe(true);
    expect(second.ran).toBe(false);
    expect(JSON.parse(readNamespacedItem("mainState", "normal")!).profile.name).toBe("Asha");
    expect(JSON.parse(readNamespacedItem("groceryList", "normal")!)).toHaveLength(1);
  });

  it("aborts BEFORE deleting any key if initial in_progress marker cannot be saved and releases lock", async () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");
    fs.map.set(STORAGE_KEYS.groceryList.normal, "OLD_GROCERY");
    fs.hooks.onSet = (k) => {
      if (k === CLEAN_START_META_KEY) throw new Error("QuotaExceededError");
    };

    const report = await runOneTimeCleanStart();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(webLocks.activeHolders).toBe(0);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe("OLD_MAIN");
    expect(fs.map.get(STORAGE_KEYS.groceryList.normal)).toBe("OLD_GROCERY");
  });

  it("fails safely, releases lock after failure, and retries cleanly after fault clears", async () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");
    fs.map.set(STORAGE_KEYS.mealPlan.normal, "OLD_MEAL");
    fs.hooks.skipRemove = (k) => k === STORAGE_KEYS.mealPlan.normal;

    const failed = await runOneTimeCleanStart();
    expect(failed.ok).toBe(false);
    expect(failed.status).toBe("failed");
    expect(failed.hydrationAllowed).toBe(false);
    expect(failed.failedKey).toBe(STORAGE_KEYS.mealPlan.normal);
    expect(webLocks.activeHolders).toBe(0); // lock MUST be released after failure
    expect(fs.map.get(STORAGE_KEYS.mealPlan.normal)).toBe("OLD_MEAL");
    expect(readCleanStartMeta()?.status).toBe("failed");

    const blockedGate = await runSafeStartupGate("normal");
    expect(blockedGate.hydrationAllowed).toBe(false);
    expect(blockedGate.persistenceAllowed).toBe(false);

    fs.resetFaults();
    const retried = await runSafeStartupGate("normal");
    expect(retried.hydrationAllowed).toBe(true);
    expect(retried.persistenceAllowed).toBe(true);
    expect(retried.cleanStart.status).toBe("completed");
    expect(retried.cleanStart.recoveredFromPartial).toBe(true);
    expect(webLocks.activeHolders).toBe(0);
    expect(fs.map.get(STORAGE_KEYS.mealPlan.normal)).toBeUndefined();
  });

  it("fails safely if final completed marker cannot be saved", async () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");
    fs.hooks.onSet = (k, v) => {
      if (k === CLEAN_START_META_KEY && v.includes('"status":"completed"')) {
        throw new Error("final write failed");
      }
    };

    const report = await runOneTimeCleanStart();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(webLocks.activeHolders).toBe(0);
    expect(readCleanStartMeta()?.status).not.toBe("completed");
  });

  it("recovers cleanly from an interrupted in_progress clean start", async () => {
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

    const report = await runOneTimeCleanStart();
    expect(report.ok).toBe(true);
    expect(report.recoveredFromPartial).toBe(true);
    expect(report.status).toBe("completed");
    expect(fs.map.get(STORAGE_KEYS.mainState.demo)).toBeUndefined();
    expect(fs.map.get(MIGRATION_META_KEY)).toBeUndefined();
    expect(fs.map.get(LEGACY_QUARANTINE_KEY)).toBeUndefined();
    expect(fs.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBeUndefined();
  });

  it("blocks startup safely on storage read failure without deleting or overwriting data", async () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "PROTECTED");
    fs.hooks.onGet = (k) => {
      if (k === CLEAN_START_META_KEY) throw new Error("SecurityError");
    };

    const gate = await runSafeStartupGate("normal");
    expect(gate.hydrationAllowed).toBe(false);
    expect(gate.persistenceAllowed).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe("PROTECTED");
    expect(webLocks.activeHolders).toBe(0);
  });

  it("Stage 1.2: strict ISO-8601 validation rejects loose Date.parse-accepted strings", () => {
    expect(isValidIsoTimestamp("2026-12-24T15:30:00.123Z")).toBe(true);
    expect(isValidIsoTimestamp("2026-12-24T15:30:00Z")).toBe(true);

    const invalidDates = [
      "2026",
      "2026-12-24",
      "December 24, 2026",
      "12/24/2026",
      "2026-02-30T00:00:00.000Z", // impossible calendar day
      "2026-13-01T00:00:00.000Z",
      "2026-12-24T12:00:00", // missing timezone Z
      "2026-12-24 12:00:00Z", // space instead of T
      "foo 2026",
      "not-a-date",
      "",
    ];
    for (const bad of invalidDates) {
      expect(isValidIsoTimestamp(bad), `should reject "${bad}"`).toBe(false);
    }
  });

  it("Stage 1.2: two competing clean-start calls serialize exclusively via Web Locks (max concurrency = 1)", async () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");
    fs.map.set(STORAGE_KEYS.groceryList.normal, "OLD_GROCERY");

    const [r1, r2] = await Promise.all([
      runOneTimeCleanStart(),
      runOneTimeCleanStart(),
    ]);

    expect(webLocks.maxConcurrentHolders).toBe(1);
    expect(webLocks.activeHolders).toBe(0);
    expect(webLocks.requestedNames).toEqual([
      CLEAN_START_LOCK_NAME,
      CLEAN_START_LOCK_NAME,
    ]);
    // Exactly one executed the reset; the second waited and observed completed
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect([r1.ran, r2.ran].filter(Boolean).length).toBe(1);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBeUndefined();
    expect(fs.map.get(STORAGE_KEYS.groceryList.normal)).toBeUndefined();
  });

  it("Stage 1.2: second tab waits behind an active lock holder and performs NO deletion or hydration until released", async () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");
    let releaseFirst!: () => void;
    let tab2Resolved = false;

    const firstHolder = webLocks.locks.request(
      CLEAN_START_LOCK_NAME,
      { mode: "exclusive" },
      async () => {
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
        });
      }
    );

    const tab2Promise = runOneTimeCleanStart().then((res) => {
      tab2Resolved = true;
      return res;
    });

    await new Promise((r) => setTimeout(r, 20));
    // While first holder owns exclusive lock, tab 2 MUST still be waiting with zero deletions
    expect(tab2Resolved).toBe(false);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe("OLD_MAIN");

    releaseFirst();
    await firstHolder;
    const tab2Result = await tab2Promise;

    expect(tab2Resolved).toBe(true);
    expect(tab2Result.ok).toBe(true);
    expect(tab2Result.status).toBe("completed");
    expect(webLocks.maxConcurrentHolders).toBe(1);
    expect(webLocks.activeHolders).toBe(0);
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBeUndefined();
  });

  it("Stage 1.2: unsupported Web Locks API fails closed, deletes nothing, and blocks hydration (no localStorage fallback)", async () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "PERSONAL_DATA");
    setNavigatorLocks(undefined);

    const report = await runOneTimeCleanStart();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(report.error).toBe("web_locks_unavailable");
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe("PERSONAL_DATA");
    expect(fs.map.get(CLEAN_START_META_KEY)).toBeUndefined();

    const gate = await runSafeStartupGate("normal");
    expect(gate.hydrationAllowed).toBe(false);
    expect(gate.persistenceAllowed).toBe(false);
  });

  it("Stage 1.2: rejected Web Lock acquisition fails closed and blocks hydration", async () => {
    fs.map.set(STORAGE_KEYS.mainState.normal, "PERSONAL_DATA");
    setNavigatorLocks({
      request: async () => {
        throw new Error("Lock denied");
      },
    });

    const report = await runOneTimeCleanStart();
    expect(report.ok).toBe(false);
    expect(report.status).toBe("failed");
    expect(report.hydrationAllowed).toBe(false);
    expect(report.error).toContain("web_locks_failed");
    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe("PERSONAL_DATA");
  });

  it("fails closed on corrupted clean-start metadata without overwriting marker or deleting personal data", async () => {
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
        label: "loose Date.parse-accepted startedAt (2026-12-24)",
        raw: JSON.stringify({
          version: 1,
          status: "in_progress",
          startedAt: "2026-12-24",
          removedKeys: [],
        }),
      },
      {
        label: "impossible calendar date in completedAt",
        raw: JSON.stringify({
          version: 1,
          status: "completed",
          startedAt: "2026-12-24T00:00:00.000Z",
          completedAt: "2026-02-30T00:00:00.000Z",
          removedKeys: [],
        }),
      },
    ];

    for (const c of cases) {
      fs.map.clear();
      fs.map.set(STORAGE_KEYS.mainState.normal, "PERSONAL_DATA_KEEP_SAFE");
      fs.map.set(CLEAN_START_META_KEY, c.raw);

      expect(readCleanStartMetaStrict().state, c.label).toBe("corrupt");

      const report = await runOneTimeCleanStart();
      expect(report.ok, c.label).toBe(false);
      expect(report.hydrationAllowed, c.label).toBe(false);
      expect(report.ran, c.label).toBe(false);
      expect(fs.map.get(CLEAN_START_META_KEY), c.label).toBe(c.raw);
      expect(fs.map.get(STORAGE_KEYS.mainState.normal), c.label).toBe(
        "PERSONAL_DATA_KEEP_SAFE"
      );

      const gate = await runSafeStartupGate("normal");
      expect(gate.hydrationAllowed, c.label).toBe(false);
      expect(gate.persistenceAllowed, c.label).toBe(false);
    }
  });

  it("stale in_progress operation cannot overwrite a valid completed marker written externally", async () => {
    const completedMarker = JSON.stringify({
      version: CLEAN_START_VERSION,
      status: "completed",
      startedAt: "2026-12-24T00:00:00.000Z",
      completedAt: "2026-12-24T00:00:05.000Z",
      removedKeys: [STORAGE_KEYS.mainState.normal],
    });
    fs.map.set(STORAGE_KEYS.mainState.normal, "OLD_MAIN");

    let injected = false;
    fs.hooks.onRemove = (k) => {
      if (k === STORAGE_KEYS.mainState.normal && !injected) {
        injected = true;
        fs.map.set(CLEAN_START_META_KEY, completedMarker);
      }
    };

    const report = await runOneTimeCleanStart();
    expect(report.ok).toBe(true);
    expect(report.status).toBe("completed");
    expect(fs.map.get(CLEAN_START_META_KEY)).toBe(completedMarker);
  });

  it("invalid explicitly supplied account IDs fail closed and never touch unscoped Normal storage", () => {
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

    expect(fs.map.get(STORAGE_KEYS.mainState.normal)).toBe("UNSCOPED_PERSONAL");
    expect(fs.map.get(STORAGE_KEYS.groceryList.normal)).toBe("UNSCOPED_GROCERY");
    expect(readNamespacedItem("mainState", "normal")).toBe("UNSCOPED_PERSONAL");
    expect(readNamespacedItem("mainState", "normal", null)).toBe("UNSCOPED_PERSONAL");
    expect(resolveStorageKeyResult("mainState", "demo", "bad/id")).toEqual({
      ok: true,
      storageKey: STORAGE_KEYS.mainState.demo,
    });
  });

  it("clean initial state contains zero fictional records and defaults to Gujarati", () => {
    expect(normalizeAccountScope("usr_12345")).toBe("usr_12345");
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

    const demo = createSeedState();
    expect(demo.expenses.length).toBeGreaterThan(0);
  });
});
