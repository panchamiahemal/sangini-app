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
  STORAGE_KEYS,
  clearDemoContextOnly,
  getCleanStartTargetKeys,
  readPersonalItemStrict,
  readScopedItem,
  removeScopedItem,
  resolvePersonalStorageKeyResult,
  resolveStorageOperationKeyResult,
  runOneTimeCleanStart,
  writeNamespacedItem,
  writeScopedItem,
  type NamespacedKey,
} from "@/lib/persistence";
import { runSafeStartupGateForContext } from "@/lib/startupGate";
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

  it("keeps Stage 3.4 release gate strictly CLOSED", () => {
    expect(HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH).toBe(false);
  });
});
