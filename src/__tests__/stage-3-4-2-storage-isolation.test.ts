import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  DEMO_STORAGE_CONTEXT,
  UNAUTH_LOCAL_STORAGE_CONTEXT,
  createAccountStorageContext,
  isSameStorageContext,
  validatePersonalStorageContext,
  validateStorageOperationContext,
  type PersonalStorageContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import {
  CLEAN_START_META_KEY,
  CLEAN_START_VERSION,
  LEGACY_BACKUP_PREFIX,
  LEGACY_QUARANTINE_KEY,
  MIGRATION_META_KEY,
  STORAGE_KEYS,
  clearDemoContextOnly,
  getCleanStartTargetKeys,
  readPersonalItemStrict,
  readScopedItem,
  removeScopedItem,
  removeScopedItemStrict,
  resolvePersonalStorageKeyResult,
  resolveStorageOperationKeyResult,
  runOneTimeCleanStart,
  verifyCleanStartSafetyStateOnly,
  writeNamespacedItem,
  writeScopedItem,
  writeScopedItemStrict,
  type NamespacedKey,
} from "@/lib/persistence";
import {
  runSafeStartupGateForContext,
  runSafeStartupGateForOperationContext,
  type OperationStartupGateResult,
} from "@/lib/startupGate";
import {
  executeEnterDemoMode,
  executeExitDemoMode,
  executeHydrateFromStorage,
  type StorageBlockedState,
  type WorkspaceTransitionDeps,
} from "@/lib/workspaceTransition";
import {
  loadGroceryList,
  loadMealPlan,
  saveGroceryList,
  saveMealPlan,
} from "@/lib/groceryList";
import {
  deleteOrganizerHistoryItem,
  getDailyOrganizerUsage,
  getOrganizerHistory,
  getSavedTodayScans,
  incrementDailyOrganizerUsage,
  markDailyLimitReached,
  resetRealScanLimit,
  saveOrganizerHistoryItem,
  saveTodayOrganizerScan,
} from "@/lib/organizerLimit";
import {
  clearPinLockState,
  executePinRecovery,
  readPinLockState,
  writePinLockState,
} from "@/lib/pinLock";
import { createCleanInitialState } from "@/lib/seed";
import { HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH } from "@/lib/auth/accessGate";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
  };
}

function installBrowserMocks(ls: ReturnType<typeof createMemoryStorage>) {
  const ss = createMemoryStorage();
  (globalThis as unknown as Record<string, unknown>).window = {
    localStorage: ls,
    sessionStorage: ss,
    dispatchEvent: () => true,
  };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      locks: {
        request: async <T>(
          _name: string,
          _opts: { mode: string },
          cb: () => Promise<T>
        ) => cb(),
      },
    },
  });
}

describe("Stage 3.4.2 — Explicit PersonalStorageContext & Satellite Isolation", () => {
  let ls: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    ls = createMemoryStorage();
    installBrowserMocks(ls);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("1. resolves all seven personal STORAGE_KEYS strictly inside the validated account namespace", () => {
    const accA = createAccountStorageContext("acc_alpha_001");
    const keys = Object.keys(STORAGE_KEYS) as NamespacedKey[];
    expect(keys).toHaveLength(7);

    for (const key of keys) {
      expect(resolvePersonalStorageKeyResult(key, accA)).toEqual({
        ok: true,
        storageKey: `sangini_acct_acc_alpha_001_${STORAGE_KEYS[key].normal}`,
      });
      expect(resolvePersonalStorageKeyResult(key, DEMO_STORAGE_CONTEXT)).toEqual({
        ok: true,
        storageKey: STORAGE_KEYS[key].demo,
      });
      expect(resolveStorageOperationKeyResult(key, UNAUTH_LOCAL_STORAGE_CONTEXT)).toEqual({
        ok: true,
        storageKey: STORAGE_KEYS[key].normal,
      });
    }
  });

  it("2–3 & 14. invalid, missing, blank, and malformed contexts fail closed and never touch unscoped keys or return empty success", () => {
    const badContexts: unknown[] = [
      undefined,
      null,
      {},
      { kind: "unknown" },
      { kind: "account", accountId: "" },
      { kind: "account", accountId: "   " },
      { kind: "account", accountId: "ab" },
      { kind: "account", accountId: "../evil" },
      { kind: "account", accountId: "acc with space" },
      { kind: "account", accountId: "a".repeat(65) },
    ];

    ls.map.set(STORAGE_KEYS.mainState.normal, "LEGACY_MAIN");
    ls.map.set(STORAGE_KEYS.groceryList.normal, JSON.stringify([{ id: "L", name: "Salt", quantity: "1", purchased: false }]));
    ls.map.set(STORAGE_KEYS.pinLockState.normal, JSON.stringify({ failedAttempts: 2, cooldownUntil: 0 }));

    for (const bad of badContexts) {
      expect(validatePersonalStorageContext(bad as PersonalStorageContext)).toEqual({
        ok: false,
        error: "invalid_account_scope",
      });
      expect(validateStorageOperationContext(bad as StorageOperationContext)).toEqual({
        ok: false,
        error: "invalid_account_scope",
      });
      expect(resolvePersonalStorageKeyResult("mainState", bad as PersonalStorageContext)).toEqual({
        ok: false,
        error: "invalid_account_scope",
      });
      expect(readPersonalItemStrict("mainState", bad as PersonalStorageContext)).toEqual({
        ok: false,
        error: "invalid_account_scope",
      });
      expect(writeScopedItem("mainState", bad as StorageOperationContext, "CLOBBER")).toBe(false);
      expect(removeScopedItem("mainState", bad as StorageOperationContext)).toBe(false);

      // Satellite helpers throw instead of returning empty arrays/objects or falling back
      expect(() => loadGroceryList(bad as StorageOperationContext)).toThrow("invalid_account_scope");
      expect(() => saveGroceryList(bad as StorageOperationContext, [])).toThrow("invalid_account_scope");
      expect(() => loadMealPlan(bad as StorageOperationContext)).toThrow("invalid_account_scope");
      expect(() => saveMealPlan(bad as StorageOperationContext, {})).toThrow("invalid_account_scope");
      expect(() => getDailyOrganizerUsage(bad as StorageOperationContext)).toThrow("invalid_account_scope");
      expect(() => getSavedTodayScans(bad as StorageOperationContext)).toThrow("invalid_account_scope");
      expect(() => getOrganizerHistory(bad as StorageOperationContext)).toThrow("invalid_account_scope");
      expect(() => readPinLockState(bad as StorageOperationContext)).toThrow("invalid_account_scope");
      expect(() => writePinLockState(bad as StorageOperationContext, { failedAttempts: 0, cooldownUntil: 0 })).toThrow("invalid_account_scope");
      expect(() => clearPinLockState(bad as StorageOperationContext)).toThrow("invalid_account_scope");
    }

    // PersonalStorageContext strictly rejects unauth_local too
    expect(validatePersonalStorageContext(UNAUTH_LOCAL_STORAGE_CONTEXT as PersonalStorageContext)).toEqual({
      ok: false,
      error: "invalid_account_scope",
    });
    expect(() => createAccountStorageContext("../bad")).toThrow("invalid_account_scope");

    // Unscoped legacy records remain completely intact
    expect(ls.map.get(STORAGE_KEYS.mainState.normal)).toBe("LEGACY_MAIN");
    expect(ls.map.get(STORAGE_KEYS.groceryList.normal)).toContain("Salt");
    expect(ls.map.get(STORAGE_KEYS.pinLockState.normal)).toContain('"failedAttempts":2');
  });

  it("4–13. isolates Account A, Account B, Demo, Legacy across grocery, meal plan, organizer, PIN lock & PIN recovery", () => {
    const accA = createAccountStorageContext("acc_alpha_001");
    const accB = createAccountStorageContext("acc_beta_002");

    expect(isSameStorageContext(accA, accB)).toBe(false);
    expect(isSameStorageContext(accA, { kind: "account", accountId: "acc_alpha_001" })).toBe(true);
    expect(isSameStorageContext(DEMO_STORAGE_CONTEXT, accA)).toBe(false);

    // Seed legacy unscoped records
    writeNamespacedItem("mainState", "LEGACY_MAIN", "normal");
    saveGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT, [
      { id: "leg", name: "Legacy Salt", quantity: "1", purchased: false },
    ]);

    // Write Account A across all 7 keys
    const stateA = createCleanInitialState();
    stateA.profile.name = "Asha";
    writeScopedItem("mainState", accA, JSON.stringify(stateA));
    saveGroceryList(accA, [{ id: "ga", name: "Asha Oil", quantity: "1L", purchased: false }]);
    saveMealPlan(accA, {
      "2026-12-25_lunch": { dateKey: "2026-12-25", mealTime: "lunch", dishId: "d1", dishName: "Undhiyu" },
    });
    incrementDailyOrganizerUsage(accA);
    saveTodayOrganizerScan(accA, {
      id: "scan-a",
      createdAt: "2026-12-25T10:00:00Z",
      photoDataUrl: "data:image/png;base64,AAA",
      detectedSpace: "Asha Kitchen",
      detectedItems: ["Dabba"],
      steps: ["s1", "s2", "s3"],
      suggestedProducts: [],
    });
    saveOrganizerHistoryItem(accA, {
      id: "hist-a",
      createdAt: "2026-12-25T10:00:00Z",
      beforeImage: "ba",
      afterImage: "aa",
      detectedSpace: "Asha Shelf",
      detectedItems: ["Jar"],
      steps: ["s1", "s2", "s3"],
      suggestedProducts: [],
      isRealAi: false,
    });
    writePinLockState(accA, { failedAttempts: 3, cooldownUntil: 0 });

    // Account B starts completely empty — zero bleed from A or legacy
    expect(readScopedItem("mainState", accB)).toBeNull();
    expect(loadGroceryList(accB)).toEqual([]);
    expect(loadMealPlan(accB)).toEqual({});
    expect(getDailyOrganizerUsage(accB).count).toBe(0);
    expect(getSavedTodayScans(accB)).toEqual([]);
    expect(getOrganizerHistory(accB)).toEqual([]);
    expect(readPinLockState(accB).failedAttempts).toBe(0);

    // Account B writes distinct data
    writeScopedItem("mainState", accB, JSON.stringify({ ...createCleanInitialState(), tag: "B" }));
    saveGroceryList(accB, [{ id: "gb", name: "Bela Tea", quantity: "500g", purchased: false }]);
    markDailyLimitReached(accB);
    writePinLockState(accB, { failedAttempts: 1, cooldownUntil: 0 });

    // Demo Mode writes strictly demo keys
    saveGroceryList(DEMO_STORAGE_CONTEXT, [{ id: "gd", name: "Demo Sugar", quantity: "1kg", purchased: false }]);
    expect(ls.map.get(STORAGE_KEYS.groceryList.demo)).toContain("Demo Sugar");

    // Organizer delete/reset operate strictly inside target account
    resetRealScanLimit(accB);
    expect(getDailyOrganizerUsage(accB).count).toBe(0);
    expect(getDailyOrganizerUsage(accA).count).toBe(1);
    deleteOrganizerHistoryItem(accB, "hist-a");
    expect(getOrganizerHistory(accA)).toHaveLength(1);

    // Returning to Account A restores exact A data
    expect(JSON.parse(readScopedItem("mainState", accA)!).profile.name).toBe("Asha");
    expect(loadGroceryList(accA).map((i) => i.name)).toEqual(["Asha Oil"]);
    expect(loadMealPlan(accA)["2026-12-25_lunch"]?.dishName).toBe("Undhiyu");
    expect(getSavedTodayScans(accA).map((s) => s.detectedSpace)).toEqual(["Asha Kitchen"]);
    expect(getOrganizerHistory(accA).map((h) => h.detectedSpace)).toEqual(["Asha Shelf"]);
    expect(readPinLockState(accA).failedAttempts).toBe(3);

    // Demo cleanup rejects non-demo contexts and leaves A, B, and legacy intact
    expect(clearDemoContextOnly(accA)).toBe(false);
    expect(clearDemoContextOnly(DEMO_STORAGE_CONTEXT)).toBe(true);
    expect(loadGroceryList(DEMO_STORAGE_CONTEXT)).toEqual([]);
    expect(loadGroceryList(accA).map((i) => i.name)).toEqual(["Asha Oil"]);
    expect(loadGroceryList(accB).map((i) => i.name)).toEqual(["Bela Tea"]);
    expect(loadGroceryList(UNAUTH_LOCAL_STORAGE_CONTEXT).map((i) => i.name)).toEqual(["Legacy Salt"]);

    // PIN recovery for Account A clears ONLY Account A's mainState & pinLockState
    expect(removeScopedItem("mainState", accA)).toBe(true);
    clearPinLockState(accA);
    expect(readScopedItem("mainState", accA)).toBeNull();
    expect(readPinLockState(accA).failedAttempts).toBe(0);
    // Account B and legacy untouched!
    expect(JSON.parse(readScopedItem("mainState", accB)!).tag).toBe("B");
    expect(readPinLockState(accB).failedAttempts).toBe(1);
    expect(ls.map.get(STORAGE_KEYS.mainState.normal)).toBe("LEGACY_MAIN");
  });

  it("15. startup gate rejects invalid account scope BEFORE any localStorage read", async () => {
    const getSpy = vi.spyOn(ls, "getItem");
    const badGate = await runSafeStartupGateForContext({
      kind: "account",
      accountId: "../escape",
    });
    expect(badGate.hydrationAllowed).toBe(false);
    expect(badGate.persistenceAllowed).toBe(false);
    expect(badGate.error).toBe("invalid_account_scope");
    expect(getSpy).not.toHaveBeenCalled();

    // Valid account isolation on startup
    ls.map.set(
      CLEAN_START_META_KEY,
      JSON.stringify({
        version: CLEAN_START_VERSION,
        status: "completed",
        startedAt: "2026-12-25T10:00:00.000Z",
        completedAt: "2026-12-25T10:00:01.000Z",
        removedKeys: [],
      })
    );
    const accA = createAccountStorageContext("acc_gate_a");
    const accB = createAccountStorageContext("acc_gate_b");
    const stateA = createCleanInitialState();
    stateA.profile.name = "Meena";
    writeScopedItem("mainState", accA, JSON.stringify(stateA));
    ls.map.set(STORAGE_KEYS.mainState.normal, JSON.stringify(createCleanInitialState()));

    const gateA = await runSafeStartupGateForContext(accA);
    expect(gateA.hydrationAllowed).toBe(true);
    expect(JSON.parse(gateA.rawMainState!).profile.name).toBe("Meena");

    const gateB = await runSafeStartupGateForContext(accB);
    expect(gateB.hydrationAllowed).toBe(true);
    expect(gateB.rawMainState).toBeNull();
  });

  it("16. clean-start deletion never targets or removes account-scoped keys", async () => {
    const targets = getCleanStartTargetKeys();
    expect(targets.some((t) => t.startsWith("sangini_acct_"))).toBe(false);

    const accKeep = createAccountStorageContext("acc_keep_001");
    writeScopedItem("mainState", accKeep, "ACCOUNT_DATA_MUST_SURVIVE");
    ls.map.set(STORAGE_KEYS.mainState.normal, "OLD_UNSCOPED");

    const report = await runOneTimeCleanStart();
    expect(report.ok).toBe(true);
    expect(report.status).toBe("completed");
    expect(ls.map.get(STORAGE_KEYS.mainState.normal)).toBeUndefined();
    expect(readScopedItem("mainState", accKeep)).toBe("ACCOUNT_DATA_MUST_SURVIVE");
  });

  it("18. POST /api/auth/logout fails closed in production when APP_ORIGIN is missing and succeeds for valid configured origin", async () => {
    const { POST } = await import("@/app/api/auth/logout/route");

    // Missing APP_ORIGIN in production -> 503 (never trusts req.nextUrl.origin)
    delete process.env.APP_ORIGIN;
    vi.stubEnv("NODE_ENV", "production");
    const missingOriginRes = await POST(
      new NextRequest("https://sangini-app.vercel.app/api/auth/logout", {
        method: "POST",
        headers: { origin: "https://sangini-app.vercel.app" },
      })
    );
    expect(missingOriginRes.status).toBe(503);
    expect(missingOriginRes.headers.get("cache-control")).toBe("no-store");
    expect(await missingOriginRes.json()).toEqual({
      ok: false,
      revoked: false,
      error: "service_unavailable",
    });

    // Valid configured APP_ORIGIN (no cookie) -> 200 revoked & clears cookies
    process.env.APP_ORIGIN = "https://sangini-app.vercel.app";
    const okRes = await POST(
      new NextRequest("https://sangini-app.vercel.app/api/auth/logout", {
        method: "POST",
        headers: { origin: "https://sangini-app.vercel.app" },
      })
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toBe("no-store");
    expect(await okRes.json()).toEqual({
      ok: true,
      revoked: true,
      authenticated: false,
    });
  });

  it("reflects Stage 3.5.3 controlled household access activation", () => {
    expect(HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH).toBe(true);
  });

  it("Round 1 (1–6): account and Demo startup NEVER invoke legacy migration or destructive clean-start and leave legacy/quarantine/backups unchanged", async () => {
    const accA = createAccountStorageContext("acc_round1_a");
    const legacyState = JSON.stringify({ ...createCleanInitialState(), marker: "LEGACY" });
    const quarantineVal = JSON.stringify({
      mainState: {
        key: "mainState",
        legacyStorageKey: STORAGE_KEYS.mainState.normal,
        rawValue: "AMBIGUOUS",
        reason: "ambiguous_legacy_origin",
        detectedAt: "2026-12-25T10:00:00.000Z",
      },
    });

    const seedLegacyArtifacts = () => {
      ls.map.set(STORAGE_KEYS.mainState.normal, legacyState);
      ls.map.set(STORAGE_KEYS.groceryList.normal, "LEGACY_GROCERY");
      ls.map.set(LEGACY_QUARANTINE_KEY, quarantineVal);
      ls.map.set(`${LEGACY_BACKUP_PREFIX}mainState`, "LEGACY_BACKUP");
      ls.map.set(MIGRATION_META_KEY, "LEGACY_MIGRATION_META");
    };

    // Case A: clean-start metadata ABSENT -> blocks account & Demo startup without deleting legacy records!
    seedLegacyArtifacts();
    const lockSpy = vi.spyOn(navigator.locks, "request");
    const accBlocked = await runSafeStartupGateForContext(accA);
    const demoBlocked = await runSafeStartupGateForContext(DEMO_STORAGE_CONTEXT);
    expect(accBlocked.hydrationAllowed).toBe(false);
    expect(accBlocked.error).toBe("clean_start_not_completed");
    expect(demoBlocked.hydrationAllowed).toBe(false);
    expect(demoBlocked.error).toBe("clean_start_not_completed");
    expect(lockSpy).not.toHaveBeenCalled();
    expect(ls.map.get(STORAGE_KEYS.mainState.normal)).toBe(legacyState);
    expect(ls.map.get(LEGACY_QUARANTINE_KEY)).toBe(quarantineVal);
    expect(ls.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe("LEGACY_BACKUP");
    expect(ls.map.get(MIGRATION_META_KEY)).toBe("LEGACY_MIGRATION_META");

    // Case B: clean-start metadata CORRUPT -> blocks account & Demo startup without deleting legacy records!
    ls.map.set(CLEAN_START_META_KEY, "{broken-json");
    const accCorrupt = await runSafeStartupGateForContext(accA);
    const demoCorrupt = await runSafeStartupGateForContext(DEMO_STORAGE_CONTEXT);
    expect(accCorrupt.hydrationAllowed).toBe(false);
    expect(demoCorrupt.hydrationAllowed).toBe(false);
    expect(ls.map.get(STORAGE_KEYS.mainState.normal)).toBe(legacyState);
    expect(ls.map.get(LEGACY_QUARANTINE_KEY)).toBe(quarantineVal);
    expect(ls.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe("LEGACY_BACKUP");
    expect(ls.map.get(MIGRATION_META_KEY)).toBe("LEGACY_MIGRATION_META");

    // Case C: clean-start metadata COMPLETED -> account & Demo succeed via READ-ONLY check; zero migration/deletion!
    ls.map.set(
      CLEAN_START_META_KEY,
      JSON.stringify({
        version: CLEAN_START_VERSION,
        status: "completed",
        startedAt: "2026-12-25T10:00:00.000Z",
        completedAt: "2026-12-25T10:00:01.000Z",
        removedKeys: [],
      })
    );
    const setSpy = vi.spyOn(ls, "setItem");
    const rmSpy = vi.spyOn(ls, "removeItem");
    expect(verifyCleanStartSafetyStateOnly().hydrationAllowed).toBe(true);

    const accOk = await runSafeStartupGateForOperationContext(accA);
    const demoOk = await runSafeStartupGateForOperationContext(DEMO_STORAGE_CONTEXT);
    expect(accOk.hydrationAllowed).toBe(true);
    expect(accOk.migration.ran).toBe(false);
    expect(accOk.cleanStart.ran).toBe(false);
    expect(demoOk.hydrationAllowed).toBe(true);
    expect(demoOk.migration.ran).toBe(false);
    expect(demoOk.cleanStart.ran).toBe(false);

    // Zero writes, zero deletes, zero lock acquisitions, all legacy artifacts untouched!
    expect(setSpy).not.toHaveBeenCalled();
    expect(rmSpy).not.toHaveBeenCalled();
    expect(lockSpy).not.toHaveBeenCalled();
    expect(ls.map.get(STORAGE_KEYS.mainState.normal)).toBe(legacyState);
    expect(ls.map.get(STORAGE_KEYS.groceryList.normal)).toBe("LEGACY_GROCERY");
    expect(ls.map.get(LEGACY_QUARANTINE_KEY)).toBe(quarantineVal);
    expect(ls.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe("LEGACY_BACKUP");
    expect(ls.map.get(MIGRATION_META_KEY)).toBe("LEGACY_MIGRATION_META");
  });

  it("Round 1 (9–10): localStorage read/write/remove failures propagate honestly and invalid context fails even during SSR", () => {
    const accA = createAccountStorageContext("acc_err_001");

    // 1. Read failure propagates instead of returning [] / {} / zero usage
    vi.spyOn(ls, "getItem").mockImplementation(() => {
      throw new Error("STORAGE_DENIED");
    });
    expect(() => loadGroceryList(accA)).toThrow("STORAGE_DENIED");
    expect(() => loadMealPlan(accA)).toThrow("STORAGE_DENIED");
    expect(() => getDailyOrganizerUsage(accA)).toThrow("STORAGE_DENIED");
    expect(() => getOrganizerHistory(accA)).toThrow("STORAGE_DENIED");
    expect(() => readPinLockState(accA)).toThrow("STORAGE_DENIED");
    vi.restoreAllMocks();

    // 2. Write failure propagates instead of silently ignoring
    vi.spyOn(ls, "setItem").mockImplementation(() => {
      throw new Error("QUOTA_EXCEEDED");
    });
    expect(writeScopedItemStrict("mainState", accA, "X").ok).toBe(false);
    expect(() =>
      saveGroceryList(accA, [{ id: "1", name: "Oil", quantity: "1", purchased: false }])
    ).toThrow("QUOTA_EXCEEDED");
    expect(() => saveMealPlan(accA, {})).toThrow("QUOTA_EXCEEDED");
    expect(() => incrementDailyOrganizerUsage(accA)).toThrow("QUOTA_EXCEEDED");
    expect(() =>
      writePinLockState(accA, { failedAttempts: 1, cooldownUntil: 0 })
    ).toThrow("QUOTA_EXCEEDED");
    vi.restoreAllMocks();

    // 3. Remove failure propagates
    vi.spyOn(ls, "removeItem").mockImplementation(() => {
      throw new Error("REMOVE_DENIED");
    });
    expect(removeScopedItemStrict("mainState", accA).ok).toBe(false);
    expect(() => clearPinLockState(accA)).toThrow("REMOVE_DENIED");
    vi.restoreAllMocks();

    // 4. Invalid context fails closed even when `window` is undefined (SSR/server-side)
    const origWindow = (globalThis as unknown as Record<string, unknown>).window;
    delete (globalThis as unknown as Record<string, unknown>).window;
    try {
      const badCtx = { kind: "account", accountId: "../ssr" } as PersonalStorageContext;
      expect(readPersonalItemStrict("mainState", badCtx)).toEqual({
        ok: false,
        error: "invalid_account_scope",
      });
      expect(writeScopedItemStrict("mainState", badCtx, "X")).toEqual({
        ok: false,
        error: "invalid_account_scope",
      });
      expect(removeScopedItemStrict("mainState", badCtx)).toEqual({
        ok: false,
        error: "invalid_account_scope",
      });

      // Round 2: Valid account, Demo, and unauth_local writes/removes MUST fail honestly in SSR
      for (const validCtx of [
        accA,
        DEMO_STORAGE_CONTEXT,
        UNAUTH_LOCAL_STORAGE_CONTEXT,
      ]) {
        expect(writeScopedItemStrict("mainState", validCtx, "X")).toEqual({
          ok: false,
          error: "storage_unavailable",
        });
        expect(removeScopedItemStrict("mainState", validCtx)).toEqual({
          ok: false,
          error: "storage_unavailable",
        });
      }
    } finally {
      (globalThis as unknown as Record<string, unknown>).window = origWindow;
    }
  });

  it("Round 2: actual production executeHydrateFromStorage, executeEnterDemoMode, and executeExitDemoMode block stale transitions", async () => {
    const deferred = <T,>() => {
      let resolve!: (v: T) => void;
      let reject!: (e: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };

    const makeGateResult = (
      rawMainState: string | null,
      context: StorageOperationContext = UNAUTH_LOCAL_STORAGE_CONTEXT
    ): OperationStartupGateResult => ({
      hydrationAllowed: true,
      persistenceAllowed: true,
      mode: context.kind === "demo" ? "demo" : "normal",
      context,
      cleanStart: {
        ok: true,
        status: "completed",
        hydrationAllowed: true,
        ran: false,
        recoveredFromPartial: false,
        removedKeys: [],
        meta: {
          version: CLEAN_START_VERSION,
          status: "completed",
          startedAt: "2026-12-25T10:00:00.000Z",
          completedAt: "2026-12-25T10:00:01.000Z",
          removedKeys: [],
        },
      },
      migration: {
        ok: true,
        status: "completed",
        hydrationAllowed: true,
        ran: false,
        recoveredFromPartial: false,
        meta: {
          version: 2,
          status: "completed",
          startedAt: "2026-12-25T10:00:00.000Z",
          completedAt: "2026-12-25T10:00:01.000Z",
          migratedToNormal: [],
          migratedToDemo: [],
          quarantinedKeys: [],
          backedUpKeys: [],
        },
      },
      rawMainState,
    });

    const makeHarness = (
      runStartupGate: (ctx: StorageOperationContext) => Promise<OperationStartupGateResult>
    ) => {
      const state = {
        current: createCleanInitialState(),
        isDemoMode: false,
        isLocked: false,
        persistenceAllowed: false,
        hydrated: false,
        blocked: null as StorageBlockedState | null,
        mode: "normal" as "normal" | "demo",
      };
      const epochRef = { current: 0 };
      const storageContextRef: { current: StorageOperationContext } = {
        current: UNAUTH_LOCAL_STORAGE_CONTEXT,
      };
      const deps: WorkspaceTransitionDeps = {
        epochRef,
        storageContextRef,
        setActiveStorageMode: (m) => {
          state.mode = m;
        },
        isDemoModeActive: () => state.mode === "demo",
        readAppItem: () => "1",
        writeAppItem: () => undefined,
        runStartupGate,
        readDemoMainState: () => ({ ok: true, value: null }),
        writeDemoMainState: () => ({ ok: true }),
        replaceExpenses: () => undefined,
        setVendors: () => undefined,
        setState: (next) => {
          state.current = next;
        },
        setIsDemoMode: (v) => {
          state.isDemoMode = v;
        },
        setIsLocked: (v) => {
          state.isLocked = v;
        },
        setPersistenceAllowed: (v) => {
          state.persistenceAllowed = v;
        },
        setHydrated: (v) => {
          state.hydrated = v;
        },
        setStorageBlocked: (v) => {
          state.blocked = v;
        },
      };
      return { state, storageContextRef, deps };
    };

    const legacyState = createCleanInitialState();
    legacyState.profile.name = "LEGACY_OWNER";

    // Race 1: Pending hydrateFromStorage() resolves AFTER enterDemoMode() -> Demo workspace preserved!
    const hydrateGate = deferred<OperationStartupGateResult>();
    const h1 = makeHarness(() => hydrateGate.promise);
    const hydratePromise = executeHydrateFromStorage(h1.deps);
    executeEnterDemoMode(h1.deps);
    expect(h1.state.isDemoMode).toBe(true);
    expect(h1.storageContextRef.current).toEqual(DEMO_STORAGE_CONTEXT);
    const demoNameAfterEnter = h1.state.current.profile.name;

    hydrateGate.resolve(makeGateResult(JSON.stringify(legacyState)));
    const h1Outcome = await hydratePromise;
    expect(h1Outcome).toEqual({ applied: false, reason: "stale" });
    expect(h1.state.isDemoMode).toBe(true);
    expect(h1.storageContextRef.current).toEqual(DEMO_STORAGE_CONTEXT);
    expect(h1.state.current.profile.name).toBe(demoNameAfterEnter);
    expect(h1.state.blocked).toBeNull();

    // Race 2: Pending exitDemoMode() resolves AFTER re-entering Demo Mode -> Demo workspace preserved!
    const exitGate = deferred<OperationStartupGateResult>();
    const h2 = makeHarness(() => exitGate.promise);
    executeEnterDemoMode(h2.deps);
    const exitPromise = executeExitDemoMode(h2.deps);
    // User re-enters Demo Mode while exit startup gate is still pending
    executeEnterDemoMode(h2.deps);
    const reEnteredName = h2.state.current.profile.name;

    exitGate.resolve(makeGateResult(JSON.stringify(legacyState)));
    const h2Outcome = await exitPromise;
    expect(h2Outcome).toEqual({ applied: false, reason: "stale" });
    expect(h2.state.isDemoMode).toBe(true);
    expect(h2.storageContextRef.current).toEqual(DEMO_STORAGE_CONTEXT);
    expect(h2.state.current.profile.name).toBe(reEnteredName);
    expect(h2.state.blocked).toBeNull();

    // Race 3: Stale rejection CANNOT set error or blocked state on the newer Demo workspace!
    const rejectGate = deferred<OperationStartupGateResult>();
    const h3 = makeHarness(() => rejectGate.promise);
    const staleRejectPromise = executeHydrateFromStorage(h3.deps);
    executeEnterDemoMode(h3.deps);
    rejectGate.reject(new Error("STALE_STORAGE_CRASH"));
    const h3Outcome = await staleRejectPromise;
    expect(h3Outcome).toEqual({ applied: false, reason: "stale" });
    expect(h3.state.isDemoMode).toBe(true);
    expect(h3.state.blocked).toBeNull();

    // Case 4: Current (non-stale) hydrateFromStorage() completes cleanly!
    const h4 = makeHarness(async () =>
      makeGateResult(JSON.stringify(legacyState))
    );
    const h4Outcome = await executeHydrateFromStorage(h4.deps);
    expect(h4Outcome.applied).toBe(true);
    expect(h4.state.hydrated).toBe(true);
    expect(h4.state.persistenceAllowed).toBe(true);
    expect(h4.state.isDemoMode).toBe(false);
    expect(h4.state.current.profile.name).toBe("LEGACY_OWNER");
  });

  it("Round 3: executeEnterDemoMode keeps context, isDemoMode, persistence, and blocked state consistent on read/write failures", () => {
    const makeFailureHarness = (overrides: Partial<WorkspaceTransitionDeps>) => {
      const prior = createCleanInitialState();
      prior.profile.name = "PRIOR_PERSONAL_NAME";
      prior.expenses = [
        {
          id: "e-prior",
          title: "Prior Expense",
          amount: 500,
          category: "Veggies",
          date: "2026-12-25",
          source: "manual",
        },
      ];
      const tracker = {
        state: prior,
        expenses: prior.expenses,
        vendors: prior.vendors,
        isDemoMode: false,
        isLocked: true,
        persistenceAllowed: true,
        hydrated: true,
        blocked: null as StorageBlockedState | null,
        mode: "normal" as "normal" | "demo",
      };
      const epochRef = { current: 1 };
      const storageContextRef: { current: StorageOperationContext } = {
        current: UNAUTH_LOCAL_STORAGE_CONTEXT,
      };
      const deps: WorkspaceTransitionDeps = {
        epochRef,
        storageContextRef,
        setActiveStorageMode: (m) => {
          tracker.mode = m;
        },
        isDemoModeActive: () => tracker.mode === "demo",
        readAppItem: () => "1",
        writeAppItem: () => undefined,
        runStartupGate: async () => {
          throw new Error("should_not_run");
        },
        readDemoMainState: () => ({ ok: true, value: null }),
        writeDemoMainState: () => ({ ok: true }),
        replaceExpenses: (e) => {
          tracker.expenses = e;
        },
        setVendors: (v) => {
          tracker.vendors = v;
        },
        setState: (s) => {
          tracker.state = s;
        },
        setIsDemoMode: (v) => {
          tracker.isDemoMode = v;
        },
        setIsLocked: (v) => {
          tracker.isLocked = v;
        },
        setPersistenceAllowed: (v) => {
          tracker.persistenceAllowed = v;
        },
        setHydrated: (v) => {
          tracker.hydrated = v;
        },
        setStorageBlocked: (b) => {
          tracker.blocked = b;
        },
        ...overrides,
      };
      return { tracker, epochRef, storageContextRef, deps };
    };

    // Case 1: Demo state read failure
    const hReadFail = makeFailureHarness({
      readDemoMainState: () => ({ ok: false, error: "DEMO_READ_DENIED" }),
    });
    executeEnterDemoMode(hReadFail.deps);
    expect(hReadFail.epochRef.current).toBe(2);
    expect(hReadFail.storageContextRef.current).toEqual(DEMO_STORAGE_CONTEXT);
    expect(hReadFail.tracker.isDemoMode).toBe(true);
    expect(hReadFail.tracker.mode).toBe("demo");
    expect(hReadFail.tracker.persistenceAllowed).toBe(false);
    expect(hReadFail.tracker.hydrated).toBe(false);
    expect(hReadFail.tracker.isLocked).toBe(false);
    expect(hReadFail.tracker.blocked).toEqual({
      status: "failed",
      error: "DEMO_READ_DENIED",
    });
    // Previous workspace data MUST NOT remain displayed in memory
    expect(hReadFail.tracker.state.profile.name).toBe("");
    expect(hReadFail.tracker.expenses).toEqual([]);
    expect(hReadFail.tracker.state.isDemoMode).toBe(true);

    // Case 2: Initial Demo state write failure
    const hWriteFail = makeFailureHarness({
      readDemoMainState: () => ({ ok: true, value: null }),
      writeDemoMainState: () => ({ ok: false, error: "DEMO_QUOTA_EXCEEDED" }),
    });
    executeEnterDemoMode(hWriteFail.deps);
    expect(hWriteFail.epochRef.current).toBe(2);
    expect(hWriteFail.storageContextRef.current).toEqual(DEMO_STORAGE_CONTEXT);
    expect(hWriteFail.tracker.isDemoMode).toBe(true);
    expect(hWriteFail.tracker.mode).toBe("demo");
    expect(hWriteFail.tracker.persistenceAllowed).toBe(false);
    expect(hWriteFail.tracker.hydrated).toBe(false);
    expect(hWriteFail.tracker.isLocked).toBe(false);
    expect(hWriteFail.tracker.blocked).toEqual({
      status: "failed",
      error: "DEMO_QUOTA_EXCEEDED",
    });
    expect(hWriteFail.tracker.state.profile.name).toBe("");
    expect(hWriteFail.tracker.expenses).toEqual([]);
    expect(hWriteFail.tracker.state.isDemoMode).toBe(true);

    // Case 3: Success path restores hydrated & persistenceAllowed cleanly with no blocked error
    const hOk = makeFailureHarness({
      readDemoMainState: () => ({ ok: true, value: null }),
      writeDemoMainState: () => ({ ok: true }),
    });
    executeEnterDemoMode(hOk.deps);
    expect(hOk.storageContextRef.current).toEqual(DEMO_STORAGE_CONTEXT);
    expect(hOk.tracker.isDemoMode).toBe(true);
    expect(hOk.tracker.persistenceAllowed).toBe(true);
    expect(hOk.tracker.hydrated).toBe(true);
    expect(hOk.tracker.blocked).toBeNull();
  });

  it("Round 1 (12): executePinRecovery (actual PinLockOverlay path) is strictly namespace-isolated", () => {
    const accA = createAccountStorageContext("acc_pin_a");
    const accB = createAccountStorageContext("acc_pin_b");
    writeScopedItem("mainState", accA, "MAIN_A");
    writePinLockState(accA, { failedAttempts: 4, cooldownUntil: 0 });
    writeScopedItem("mainState", accB, "MAIN_B");
    writePinLockState(accB, { failedAttempts: 2, cooldownUntil: 0 });
    writeScopedItem("mainState", UNAUTH_LOCAL_STORAGE_CONTEXT, "LEGACY_MAIN");
    writeScopedItem("mainState", DEMO_STORAGE_CONTEXT, "DEMO_MAIN");
    ls.map.set(LEGACY_QUARANTINE_KEY, "KEEP_QUARANTINE");
    ls.map.set(`${LEGACY_BACKUP_PREFIX}mainState`, "KEEP_BACKUP");

    // 1. Invalid context -> refuses deletion completely
    const badRes = executePinRecovery({ kind: "account", accountId: "../bad" });
    expect(badRes).toEqual({ ok: false, error: "invalid_account_scope" });
    expect(readScopedItem("mainState", accA)).toBe("MAIN_A");
    expect(readScopedItem("mainState", UNAUTH_LOCAL_STORAGE_CONTEXT)).toBe("LEGACY_MAIN");

    // 2. Account A recovery -> clears ONLY Account A's mainState & pinLockState
    const accRes = executePinRecovery(accA);
    expect(accRes).toEqual({ ok: true, scope: "account" });
    expect(readScopedItem("mainState", accA)).toBeNull();
    expect(readPinLockState(accA).failedAttempts).toBe(0);
    // Everything else survives untouched!
    expect(readScopedItem("mainState", accB)).toBe("MAIN_B");
    expect(readPinLockState(accB).failedAttempts).toBe(2);
    expect(readScopedItem("mainState", UNAUTH_LOCAL_STORAGE_CONTEXT)).toBe("LEGACY_MAIN");
    expect(readScopedItem("mainState", DEMO_STORAGE_CONTEXT)).toBe("DEMO_MAIN");
    expect(ls.map.get(LEGACY_QUARANTINE_KEY)).toBe("KEEP_QUARANTINE");
    expect(ls.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe("KEEP_BACKUP");

    // 3. Demo recovery -> invokes demo reset only (leaves Account B & legacy untouched)
    const demoResetFn = vi.fn(() => clearDemoContextOnly(DEMO_STORAGE_CONTEXT));
    const demoRes = executePinRecovery(DEMO_STORAGE_CONTEXT, { onResetDemo: demoResetFn });
    expect(demoRes).toEqual({ ok: true, scope: "demo" });
    expect(demoResetFn).toHaveBeenCalledTimes(1);
    expect(readScopedItem("mainState", DEMO_STORAGE_CONTEXT)).toBeNull();
    expect(readScopedItem("mainState", accB)).toBe("MAIN_B");
    expect(readScopedItem("mainState", UNAUTH_LOCAL_STORAGE_CONTEXT)).toBe("LEGACY_MAIN");
  });
});
