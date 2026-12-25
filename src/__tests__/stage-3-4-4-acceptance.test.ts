import React from "react";
import fs from "fs";
import path from "path";
import vm from "vm";
import { NextRequest } from "next/server";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import {
  CLEAN_START_META_KEY,
  CLEAN_START_VERSION,
  LEGACY_BACKUP_PREFIX,
  LEGACY_QUARANTINE_KEY,
  STORAGE_KEYS,
  readScopedItemStrict,
  writeScopedItemStrict,
  type NamespacedKey,
} from "@/lib/persistence";
import {
  DEMO_STORAGE_CONTEXT,
  UNAUTH_LOCAL_STORAGE_CONTEXT,
  createAccountStorageContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import {
  HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH,
  SESSION_COOKIE_DEV,
  SESSION_COOKIE_PROD,
} from "@/lib/auth/accessGate";
import {
  executeAuthenticatedLogout,
  handleCrossTabAuthSyncEvent,
  type AuthBootstrapPhase,
} from "@/lib/auth/authBootstrap";
import {
  executeEnterDemoMode,
  executeExitDemoMode,
  executeHydrateFromStorage,
  executeLockAndClearWorkspace,
  type StorageBlockedState,
  type WorkspaceTransitionDeps,
} from "@/lib/workspaceTransition";
import { runSafeStartupGateForOperationContext } from "@/lib/startupGate";
import { loadGroceryList, loadMealPlan, saveGroceryList, saveMealPlan } from "@/lib/groceryList";
import {
  getDailyOrganizerUsage,
  getOrganizerHistory,
  getSavedTodayScans,
  getTodayDateKey,
  incrementDailyOrganizerUsage,
  saveOrganizerHistoryItem,
  saveTodayOrganizerScan,
} from "@/lib/organizerLimit";
import { readPinLockState, writePinLockState } from "@/lib/pinLock";
import { createCleanInitialState } from "@/lib/seed";

// ---- Mock store/navigation ONLY for LegacyQuarantineBanner component render test ----
let mockPathname: string | null = "/home";
const mockBannerStore: {
  authPhase: AuthBootstrapPhase;
  storageContext: StorageOperationContext;
} = {
  authPhase: "unauthenticated",
  storageContext: UNAUTH_LOCAL_STORAGE_CONTEXT,
};

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

vi.mock("@/lib/store", () => ({
  useSangini: () => mockBannerStore,
}));

// ---- Mock auth DB / env / sessions for real API route handler tests (ZERO live TiDB!) ----
const mockAuthState = {
  dbConfigured: true,
  oauthConfigured: true,
  redisConfigured: true,
  appOrigin: "https://sangini-app.vercel.app",
  dbThrows: false,
  validationResult: null as
    | null
    | { ok: true; session: { accountId: string; googleEmail: string; registrationStatus: "pending_mobile" | "active" } }
    | { ok: false; reason: "invalid" | "expired" | "account_disabled" },
  revokeThrows: false,
  revokedTokens: [] as string[],
};

vi.mock("@/lib/auth/env", () => ({
  getAuthConfigStatus: () => ({
    oauthConfigured: mockAuthState.oauthConfigured,
    databaseConfigured: mockAuthState.dbConfigured,
    redisConfigured: mockAuthState.redisConfigured,
  }),
  getAppOrigin: () => mockAuthState.appOrigin,
  getDatabaseUrl: () => (mockAuthState.dbConfigured ? "mysql://mock-only/sangini_identity" : null),
}));

vi.mock("@/lib/auth/db", () => ({
  getIdentityDb: () => {
    if (mockAuthState.dbThrows) throw new Error("tidb_unreachable");
    return { mockDb: true };
  },
}));

vi.mock("@/lib/auth/sessions", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/sessions")>(
    "@/lib/auth/sessions"
  );
  return {
    ...actual,
    validateAuthSession: async () => {
      if (mockAuthState.dbThrows) throw new Error("tidb_query_failed");
      return mockAuthState.validationResult ?? { ok: false, reason: "invalid" };
    },
    revokeAuthSessionByToken: async (_db: unknown, token: string) => {
      if (mockAuthState.revokeThrows || mockAuthState.dbThrows) {
        throw new Error("tidb_revoke_failed");
      }
      mockAuthState.revokedTokens.push(token);
    },
  };
});

import { LegacyQuarantineBanner } from "@/components/LegacyQuarantineBanner";
import OfflinePage from "@/app/offline/page";
import { GET as authMeGET } from "@/app/api/auth/me/route";
import { POST as authLogoutPOST } from "@/app/api/auth/logout/route";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => Array.from(map.keys())[i] ?? null,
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
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      onLine: true,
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

const COMPLETED_CLEAN_START = JSON.stringify({
  version: CLEAN_START_VERSION,
  status: "completed",
  startedAt: "2026-12-25T10:00:00.000Z",
  completedAt: "2026-12-25T10:00:01.000Z",
  removedKeys: [],
});

const ALL_SEVEN_MODULES: NamespacedKey[] = [
  "mainState",
  "groceryList",
  "mealPlan",
  "organizerDailyUsage",
  "organizerTodayScans",
  "organizerHistory",
  "pinLockState",
];

function makeTransitionDeps() {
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
    runStartupGate: runSafeStartupGateForOperationContext,
    readDemoMainState: () => readScopedItemStrict("mainState", DEMO_STORAGE_CONTEXT),
    writeDemoMainState: (v) => writeScopedItemStrict("mainState", DEMO_STORAGE_CONTEXT, v),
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
  return { state, epochRef, storageContextRef, deps };
}

describe("Stage 3.4.4 — All 7 Modules A/B/Demo/Legacy Isolation", () => {
  let ls: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    ls = createMemoryStorage();
    installBrowserMocks(ls);
    ls.map.set(CLEAN_START_META_KEY, COMPLETED_CLEAN_START);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("isolates all 7 personal storage modules between Account A, Account B, Demo, and legacy keys", async () => {
    const accA = createAccountStorageContext("acc_accept_A");
    const accB = createAccountStorageContext("acc_accept_B");
    const today = getTodayDateKey();

    // Pre-existing unscoped legacy records across all 7 modules
    for (const key of ALL_SEVEN_MODULES) {
      ls.map.set(STORAGE_KEYS[key].normal, `LEGACY_${key}`);
    }
    ls.map.set(LEGACY_QUARANTINE_KEY, "LEGACY_QUARANTINE_KEEP");
    ls.map.set(`${LEGACY_BACKUP_PREFIX}mainState`, "LEGACY_BACKUP_KEEP");

    // Account A writes to all 7 modules
    const stateA = createCleanInitialState();
    stateA.profile.name = "Account A User";
    expect(writeScopedItemStrict("mainState", accA, JSON.stringify(stateA)).ok).toBe(true);
    saveGroceryList(accA, [{ id: "gA", name: "A Ghee", quantity: "500g", purchased: false }]);
    saveMealPlan(accA, { [`${today}-lunch`]: { dateKey: today, mealTime: "lunch", dishId: "dA", dishName: "Undhiyu" } });
    incrementDailyOrganizerUsage(accA);
    saveTodayOrganizerScan(accA, {
      id: "scanA",
      createdAt: "2026-12-25T10:00:00.000Z",
      photoDataUrl: "data:image/png;base64,AAA=",
      detectedSpace: "Kitchen A",
      detectedItems: ["Jars"],
      steps: ["Sort"],
      suggestedProducts: [],
    });
    saveOrganizerHistoryItem(accA, {
      id: "histA",
      createdAt: "2026-12-25T10:00:00.000Z",
      beforeImage: "a1",
      afterImage: "a2",
      detectedSpace: "Kitchen A",
      detectedItems: ["Jars"],
      steps: ["Sort"],
      suggestedProducts: [],
      isRealAi: false,
    });
    writePinLockState(accA, { failedAttempts: 2, cooldownUntil: 0 });

    // Confirm EXACT sangini_acct_<accountId>_* key prefixes in localStorage
    for (const key of ALL_SEVEN_MODULES) {
      const expectedKey = `sangini_acct_acc_accept_A_${STORAGE_KEYS[key].normal}`;
      expect(ls.map.has(expectedKey), `Missing key ${expectedKey}`).toBe(true);
    }

    // Account B starts completely clean on ALL 7 modules (never sees A or legacy!)
    const h = makeTransitionDeps();
    await executeHydrateFromStorage(h.deps, accA);
    expect(h.state.current.profile.name).toBe("Account A User");
    expect(h.storageContextRef.current).toEqual(accA);

    // Switch A -> B: executeLockAndClearWorkspace MUST immediately clear storageContextRef too!
    executeLockAndClearWorkspace(h.deps);
    expect(h.storageContextRef.current).toEqual(UNAUTH_LOCAL_STORAGE_CONTEXT);
    expect(h.state.hydrated).toBe(false);
    expect(h.state.persistenceAllowed).toBe(false);
    expect(h.state.current.profile.name).toBe("");

    await executeHydrateFromStorage(h.deps, accB);
    expect(h.state.current.profile.name).toBe("");
    expect(loadGroceryList(accB)).toEqual([]);
    expect(loadMealPlan(accB)).toEqual({});
    expect(getDailyOrganizerUsage(accB)).toEqual({ date: today, count: 0 });
    expect(getSavedTodayScans(accB)).toEqual([]);
    expect(getOrganizerHistory(accB)).toEqual([]);
    expect(readPinLockState(accB)).toEqual({ failedAttempts: 0, cooldownUntil: 0 });

    // Account B writes its own data to all 7 modules
    const stateB = createCleanInitialState();
    stateB.profile.name = "Account B User";
    expect(writeScopedItemStrict("mainState", accB, JSON.stringify(stateB)).ok).toBe(true);
    saveGroceryList(accB, [{ id: "gB", name: "B Sugar", quantity: "1kg", purchased: false }]);
    saveMealPlan(accB, { [`${today}-dinner`]: { dateKey: today, mealTime: "dinner", dishId: "dB", dishName: "Khichdi" } });
    incrementDailyOrganizerUsage(accB);
    incrementDailyOrganizerUsage(accB);
    saveTodayOrganizerScan(accB, {
      id: "scanB",
      createdAt: "2026-12-25T11:00:00.000Z",
      photoDataUrl: "data:image/png;base64,BBB=",
      detectedSpace: "Pantry B",
      detectedItems: ["Tins"],
      steps: ["Label"],
      suggestedProducts: [],
    });
    saveOrganizerHistoryItem(accB, {
      id: "histB",
      createdAt: "2026-12-25T11:00:00.000Z",
      beforeImage: "b1",
      afterImage: "b2",
      detectedSpace: "Pantry B",
      detectedItems: ["Tins"],
      steps: ["Label"],
      suggestedProducts: [],
      isRealAi: false,
    });
    writePinLockState(accB, { failedAttempts: 4, cooldownUntil: 0 });

    // Switch B -> A: A's exact records restored across ALL 7 modules
    executeLockAndClearWorkspace(h.deps);
    expect(h.storageContextRef.current).toEqual(UNAUTH_LOCAL_STORAGE_CONTEXT);
    await executeHydrateFromStorage(h.deps, accA);
    expect(h.state.current.profile.name).toBe("Account A User");
    expect(loadGroceryList(accA).map((i) => i.name)).toEqual(["A Ghee"]);
    expect(Object.values(loadMealPlan(accA)).map((m) => m.dishName)).toEqual(["Undhiyu"]);
    expect(getDailyOrganizerUsage(accA).count).toBe(1);
    expect(getSavedTodayScans(accA).map((s) => s.id)).toEqual(["scanA"]);
    expect(getOrganizerHistory(accA).map((o) => o.id)).toEqual(["histA"]);
    expect(readPinLockState(accA).failedAttempts).toBe(2);

    // Every single unscoped legacy record + quarantine + backup remains untouched
    for (const key of ALL_SEVEN_MODULES) {
      expect(ls.map.get(STORAGE_KEYS[key].normal)).toBe(`LEGACY_${key}`);
    }
    expect(ls.map.get(LEGACY_QUARANTINE_KEY)).toBe("LEGACY_QUARANTINE_KEEP");
    expect(ls.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe("LEGACY_BACKUP_KEEP");
  });

  it("rejects invalid/forged account IDs across all 7 satellite/scoped helpers", () => {
    const badContexts = [
      null,
      undefined,
      { kind: "account", accountId: "" },
      { kind: "account", accountId: "../escape" },
      { kind: "account", accountId: "bad id" },
      { kind: "account", accountId: "a" },
    ] as unknown as StorageOperationContext[];

    for (const bad of badContexts) {
      expect(readScopedItemStrict("mainState", bad)).toEqual({
        ok: false,
        error: "invalid_account_scope",
      });
      expect(() => loadGroceryList(bad)).toThrow("invalid_account_scope");
      expect(() => loadMealPlan(bad)).toThrow("invalid_account_scope");
      expect(() => getDailyOrganizerUsage(bad)).toThrow("invalid_account_scope");
      expect(() => getSavedTodayScans(bad)).toThrow("invalid_account_scope");
      expect(() => getOrganizerHistory(bad)).toThrow("invalid_account_scope");
      expect(() => readPinLockState(bad)).toThrow("invalid_account_scope");
    }
  });

  it("discards stale rejected startup reads and stale exitDemoMode results", async () => {
    const accA = createAccountStorageContext("acc_race_A");
    const accB = createAccountStorageContext("acc_race_B");
    const stateB = createCleanInitialState();
    stateB.profile.name = "Fresh B";
    writeScopedItemStrict("mainState", accB, JSON.stringify(stateB));

    let rejectA!: (err: Error) => void;
    const deferredRejectA = new Promise<never>((_res, rej) => {
      rejectA = rej;
    });

    const h = makeTransitionDeps();
    h.deps.runStartupGate = async (ctx) => {
      if (ctx.kind === "account" && ctx.accountId === "acc_race_A") {
        return deferredRejectA;
      }
      return runSafeStartupGateForOperationContext(ctx);
    };

    const pendingA = executeHydrateFromStorage(h.deps, accA);
    executeLockAndClearWorkspace(h.deps);
    await executeHydrateFromStorage(h.deps, accB);
    expect(h.state.current.profile.name).toBe("Fresh B");
    expect(h.state.blocked).toBeNull();

    // Late rejection of A must NOT lock or display error on B
    rejectA(new Error("delayed_A_failure"));
    expect(await pendingA).toEqual({ applied: false, reason: "stale" });
    expect(h.state.current.profile.name).toBe("Fresh B");
    expect(h.state.blocked).toBeNull();

    // Cross-tab AUTH_LOGOUT & SESSION_EXPIRED lock immediately and ignore forged fields
    for (const type of ["AUTH_LOGOUT", "SESSION_EXPIRED", "ACCOUNT_CHANGED"] as const) {
      let locked = false;
      let revalidated = false;
      const handled = handleCrossTabAuthSyncEvent({
        rawMessage: { type, ts: Date.now(), accountId: "forged_attacker" },
        lockAndClear: () => {
          executeLockAndClearWorkspace(h.deps);
          locked = !h.state.hydrated && h.storageContextRef.current.kind === "unauth_local";
        },
        revalidateOnline: () => {
          revalidated = true;
        },
      });
      expect(handled).toBe(true);
      expect(locked).toBe(true);
      expect(revalidated).toBe(true);
    }

    // Delayed exitDemoMode superseded by enterDemoMode stays in Demo
    let resolveExit!: () => void;
    h.deps.runStartupGate = async () => {
      await new Promise<void>((r) => {
        resolveExit = r;
      });
      return runSafeStartupGateForOperationContext(accB);
    };
    const pendingExit = executeExitDemoMode(h.deps, accB);
    executeEnterDemoMode(h.deps);
    expect(h.state.isDemoMode).toBe(true);
    resolveExit();
    expect(await pendingExit).toEqual({ applied: false, reason: "stale" });
    expect(h.state.isDemoMode).toBe(true);
    expect(h.storageContextRef.current).toEqual(DEMO_STORAGE_CONTEXT);
  });
});

describe("Stage 3.4.4 — Actual Service Worker Execution (node:vm)", () => {
  function loadServiceWorkerHarness() {
    const listeners = new Map<string, Array<(ev: unknown) => void>>();
    const cacheStore = new Map<string, Map<string, Response>>();
    const fetchedCalls: Array<{ url: string; init?: RequestInit }> = [];
    let networkOnline = true;

    const getCache = async (name: string) => {
      if (!cacheStore.has(name)) cacheStore.set(name, new Map());
      const bucket = cacheStore.get(name)!;
      return {
        put: async (req: Request | string, res: Response) => {
          const url = typeof req === "string" ? req : req.url;
          bucket.set(url, res);
        },
        match: async (req: Request | string) => {
          const url = typeof req === "string" ? req : req.url;
          const abs = url.startsWith("http") ? url : `https://sangini.test${url}`;
          const found = bucket.get(abs) ?? bucket.get(url);
          return found ? found.clone() : undefined;
        },
        keys: async () => Array.from(bucket.keys()).map((u) => new Request(u)),
        delete: async (req: Request | string) => {
          const url = typeof req === "string" ? req : req.url;
          return bucket.delete(url);
        },
      };
    };

    const selfMock = {
      location: { origin: "https://sangini.test" },
      addEventListener: (type: string, fn: (ev: unknown) => void) => {
        const list = listeners.get(type) ?? [];
        list.push(fn);
        listeners.set(type, list);
      },
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
    };

    const sandbox = {
      self: selfMock,
      URL,
      Request,
      Response,
      Headers,
      caches: {
        open: getCache,
        keys: async () => Array.from(cacheStore.keys()),
        delete: async (name: string) => cacheStore.delete(name),
      },
      fetch: async (req: Request | string, init?: RequestInit) => {
        const url = typeof req === "string" ? req : req.url;
        fetchedCalls.push({ url, init });
        if (!networkOnline) {
          throw new TypeError("Failed to fetch");
        }
        return new Response("<html>LIVE</html>", { status: 200 });
      },
    };

    const swCode = fs.readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");
    vm.runInNewContext(swCode, sandbox, { filename: "public/sw.js" });

    const trigger = async (
      type: string,
      event: Record<string, unknown>
    ): Promise<Response | null> => {
      const waitPromises: Promise<unknown>[] = [];
      let responded: Promise<Response> | null = null;
      const ev = {
        ...event,
        waitUntil: (p: Promise<unknown>) => {
          waitPromises.push(p);
        },
        respondWith: (p: Promise<Response>) => {
          responded = p;
        },
      };
      for (const fn of listeners.get(type) ?? []) {
        fn(ev);
      }
      await Promise.all(waitPromises);
      return responded ? await (responded as Promise<Response>) : null;
    };

    return {
      cacheStore,
      fetchedCalls,
      setOnline: (v: boolean) => {
        networkOnline = v;
      },
      trigger,
    };
  }

  it("blocks offline /home & /auth fallback, never caches /api/*, deletes old caches, and purges stray HTML", async () => {
    const sw = loadServiceWorkerHarness();

    // Seed old cache v1 and current cache v2 with /offline + stray /home + static JS
    const v1 = new Map<string, Response>([["https://sangini.test/home", new Response("old")]]);
    const v2 = new Map<string, Response>([
      ["https://sangini.test/offline", new Response("OFFLINE_FALLBACK", { status: 200 })],
      ["https://sangini.test/home", new Response("STRAY_HOME_HTML", { status: 200 })],
      ["https://sangini.test/_next/static/app.js", new Response("JS", { status: 200 })],
    ]);
    sw.cacheStore.set("sangini-pwa-v1", v1);
    sw.cacheStore.set("sangini-pwa-v2", v2);

    // 1. activate removes obsolete sangini-pwa-v1, keeps v2
    await sw.trigger("activate", {});
    expect(sw.cacheStore.has("sangini-pwa-v1")).toBe(false);
    expect(sw.cacheStore.has("sangini-pwa-v2")).toBe(true);

    // 2. Offline /api/auth/me returns 503 synthetic offline JSON (cache: no-store)
    sw.setOnline(false);
    const apiRes = await sw.trigger("fetch", {
      request: new Request("https://sangini.test/api/auth/me", { method: "GET" }),
    });
    expect(apiRes?.status).toBe(503);
    expect(await apiRes?.json()).toMatchObject({ offline: true, fallback: true });
    expect(sw.fetchedCalls.at(-1)?.init?.cache).toBe("no-store");

    // 3. Non-GET request (POST /api/auth/logout) is NOT intercepted
    const postRes = await sw.trigger("fetch", {
      request: new Request("https://sangini.test/api/auth/logout", { method: "POST" }),
    });
    expect(postRes).toBeNull();

    // 4. Offline navigation to /home or /auth NEVER serves stray cached /home — always /offline!
    for (const pathName of ["/home", "/hisab", "/auth"]) {
      const navRes = await sw.trigger("fetch", {
        request: {
          url: `https://sangini.test${pathName}`,
          method: "GET",
          mode: "navigate",
        },
      });
      expect(await navRes?.text()).toBe("OFFLINE_FALLBACK");
      expect(sw.fetchedCalls.at(-1)?.init?.cache).toBe("no-store");
    }

    // 5. PURGE_HTML_CACHE deletes stray /home while preserving /offline and static JS
    await sw.trigger("message", { data: { type: "PURGE_HTML_CACHE" } });
    expect(v2.has("https://sangini.test/home")).toBe(false);
    expect(v2.has("https://sangini.test/offline")).toBe(true);
    expect(v2.has("https://sangini.test/_next/static/app.js")).toBe(true);
  });
});

describe("Stage 3.4.4 — Auth API Failure Handling (Mocked DB, Zero Live TiDB)", () => {
  beforeEach(() => {
    mockAuthState.dbConfigured = true;
    mockAuthState.oauthConfigured = true;
    mockAuthState.redisConfigured = true;
    mockAuthState.appOrigin = "https://sangini-app.vercel.app";
    mockAuthState.dbThrows = false;
    mockAuthState.revokeThrows = false;
    mockAuthState.validationResult = null;
    mockAuthState.revokedTokens = [];
  });

  it("GET /api/auth/me handles valid, expired, disabled, and TiDB-down safely with no-store", async () => {
    const validToken = "t".repeat(40);
    const makeMeReq = () =>
      new NextRequest("https://sangini-app.vercel.app/api/auth/me", {
        headers: { cookie: `${SESSION_COOKIE_DEV}=${validToken}` },
      });

    // Valid active session -> workspaceAccessEnabled is true after Stage 3.5.3 activation
    mockAuthState.validationResult = {
      ok: true,
      session: {
        accountId: "acc_me_ok",
        googleEmail: "ok@example.com",
        registrationStatus: "active",
      },
    };
    const okRes = await authMeGET(makeMeReq());
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("cache-control")).toBe("no-store");
    expect(await okRes.json()).toMatchObject({
      authenticated: true,
      accountId: "acc_me_ok",
      registrationStatus: "active",
      workspaceAccessEnabled: true,
      releaseGate: "enabled",
    });
    expect(HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH).toBe(true);

    // Valid pending_mobile session -> workspaceAccessEnabled MUST remain false!
    mockAuthState.validationResult = {
      ok: true,
      session: {
        accountId: "acc_me_pm",
        googleEmail: "pm@example.com",
        registrationStatus: "pending_mobile",
      },
    };
    const pmRes = await authMeGET(makeMeReq());
    expect(pmRes.status).toBe(200);
    expect(await pmRes.json()).toMatchObject({
      authenticated: true,
      accountId: "acc_me_pm",
      registrationStatus: "pending_mobile",
      workspaceAccessEnabled: false,
      releaseGate: "stage_3_4_required",
    });

    // Expired/invalid session -> clears both cookie names
    mockAuthState.validationResult = { ok: false, reason: "expired" };
    const expRes = await authMeGET(makeMeReq());
    expect(expRes.status).toBe(200);
    expect(await expRes.json()).toMatchObject({ authenticated: false });
    expect(expRes.cookies.get(SESSION_COOKIE_PROD)?.maxAge).toBe(0);
    expect(expRes.cookies.get(SESSION_COOKIE_DEV)?.maxAge).toBe(0);

    // Disabled account -> 403 and clears both cookies
    mockAuthState.validationResult = { ok: false, reason: "account_disabled" };
    const disRes = await authMeGET(makeMeReq());
    expect(disRes.status).toBe(403);
    expect(disRes.cookies.get(SESSION_COOKIE_PROD)?.maxAge).toBe(0);
    expect(disRes.cookies.get(SESSION_COOKIE_DEV)?.maxAge).toBe(0);

    // TiDB unavailable -> 503 service_unavailable, does NOT clear cookies
    mockAuthState.dbThrows = true;
    const dbRes = await authMeGET(makeMeReq());
    expect(dbRes.status).toBe(503);
    expect(await dbRes.json()).toMatchObject({
      authenticated: false,
      error: "service_unavailable",
    });
    expect(dbRes.cookies.get(SESSION_COOKIE_DEV)).toBeUndefined();
  });

  it("POST /api/auth/logout preserves cookies on TiDB failure and clears both on success", async () => {
    const validToken = "l".repeat(40);
    const makeLogoutReq = () =>
      new NextRequest("https://sangini-app.vercel.app/api/auth/logout", {
        method: "POST",
        headers: {
          origin: "https://sangini-app.vercel.app",
          cookie: `${SESSION_COOKIE_DEV}=${validToken}`,
        },
      });

    // DB failure -> 503, revoked: false, keeps cookie for retry
    mockAuthState.revokeThrows = true;
    const failRes = await authLogoutPOST(makeLogoutReq());
    expect(failRes.status).toBe(503);
    expect(await failRes.json()).toEqual({
      ok: false,
      revoked: false,
      error: "revocation_failed",
    });
    expect(failRes.cookies.get(SESSION_COOKIE_DEV)).toBeUndefined();

    // Retry succeeds -> 200, revoked: true, clears both cookie names
    mockAuthState.revokeThrows = false;
    const okRes = await authLogoutPOST(makeLogoutReq());
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({
      ok: true,
      revoked: true,
      authenticated: false,
    });
    expect(okRes.cookies.get(SESSION_COOKIE_PROD)?.maxAge).toBe(0);
    expect(okRes.cookies.get(SESSION_COOKIE_DEV)?.maxAge).toBe(0);
    expect(mockAuthState.revokedTokens).toEqual([validToken]);
  });

  it("LegacyQuarantineBanner does not mutate or delete quarantined localStorage records when hidden", () => {
    const ls = createMemoryStorage();
    installBrowserMocks(ls);
    const rawQuarantine = JSON.stringify({
      mainState: {
        key: "mainState",
        legacyStorageKey: STORAGE_KEYS.mainState.normal,
        rawValue: '{"old":true}',
        reason: "ambiguous_legacy_origin",
        detectedAt: "2026-12-25T10:00:00.000Z",
      },
    });
    ls.map.set(LEGACY_QUARANTINE_KEY, rawQuarantine);

    for (const [p, phase, ctx] of [
      ["/auth", "unauthenticated", UNAUTH_LOCAL_STORAGE_CONTEXT],
      ["/offline", "unauthenticated", UNAUTH_LOCAL_STORAGE_CONTEXT],
      ["/home", "checking", UNAUTH_LOCAL_STORAGE_CONTEXT],
      ["/home", "session_error", UNAUTH_LOCAL_STORAGE_CONTEXT],
      ["/home", "authenticated_blocked", UNAUTH_LOCAL_STORAGE_CONTEXT],
      ["/home", "authenticated_ready", createAccountStorageContext("acc_q_test")],
      ["/home", "offline_existing_session", createAccountStorageContext("acc_q_test")],
      ["/home", "unauthenticated", DEMO_STORAGE_CONTEXT],
    ] as const) {
      mockPathname = p;
      mockBannerStore.authPhase = phase;
      mockBannerStore.storageContext = ctx;
      expect(renderToStaticMarkup(React.createElement(LegacyQuarantineBanner))).toBe("");
      expect(ls.map.get(LEGACY_QUARANTINE_KEY)).toBe(rawQuarantine);
    }
  });

  it("OfflinePage removes misleading household links and explains internet requirement in Gujarati", () => {
    const html = renderToStaticMarkup(React.createElement(OfflinePage));
    expect(html).toContain("તમે અત્યારે ઑફલાઇન છો");
    expect(html).toContain("તમારું ખાતું ચકાસવા અને સંગીની ખોલવા માટે ઇન્ટરનેટ કનેક્શન જરૂરી છે");
    expect(html).toContain("ફરી પ્રયાસ કરો");
    expect(html).not.toContain('href="/home"');
    expect(html).not.toContain('href="/rasoi"');
    expect(html).not.toContain('href="/hisab"');
  });
});
