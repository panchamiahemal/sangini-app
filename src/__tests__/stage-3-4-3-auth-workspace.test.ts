import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import {
  classifyAuthMeResponse,
  executeAuthenticatedLogout,
  fetchAuthSessionState,
} from "@/lib/auth/authBootstrap";
import {
  HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH,
  canAccessHouseholdWorkspace,
  evaluateHouseholdApiGate,
  evaluateHouseholdRouteGate,
} from "@/lib/auth/accessGate";
import {
  DEMO_STORAGE_CONTEXT,
  UNAUTH_LOCAL_STORAGE_CONTEXT,
  createAccountStorageContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import {
  CLEAN_START_META_KEY,
  CLEAN_START_VERSION,
  LEGACY_BACKUP_PREFIX,
  LEGACY_QUARANTINE_KEY,
  STORAGE_KEYS,
  readScopedItem,
  writeScopedItem,
} from "@/lib/persistence";
import { runSafeStartupGateForOperationContext } from "@/lib/startupGate";
import {
  executeEnterDemoMode,
  executeExitDemoMode,
  executeHydrateFromStorage,
  executeLockAndClearWorkspace,
  type StorageBlockedState,
  type WorkspaceTransitionDeps,
} from "@/lib/workspaceTransition";
import {
  loadGroceryList,
  saveGroceryList,
} from "@/lib/groceryList";
import {
  executePinRecovery,
  readPinLockState,
  writePinLockState,
} from "@/lib/pinLock";
import { createCleanInitialState } from "@/lib/seed";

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

describe("Stage 3.4.3 — Auth Bootstrap State Machine", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("selects exact account context only when active, valid accountId, and gate enabled", () => {
    const snap = classifyAuthMeResponse({
      status: 200,
      releaseGateEnabled: true,
      body: {
        authenticated: true,
        accountId: "acc_user_1234",
        email: "user@example.com",
        registrationStatus: "active",
        workspaceAccessEnabled: true,
      },
    });
    expect(snap).toEqual({
      phase: "authenticated_ready",
      accountId: "acc_user_1234",
      email: "user@example.com",
      registrationStatus: "active",
      storageContext: { kind: "account", accountId: "acc_user_1234" },
    });
  });

  it("respects closed release gate and pending_mobile without exposing household data", () => {
    // Current production gate is FALSE
    expect(HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH).toBe(false);
    expect(canAccessHouseholdWorkspace("active")).toBe(false);

    const gateClosedSnap = classifyAuthMeResponse({
      status: 200,
      body: {
        authenticated: true,
        accountId: "acc_user_1234",
        email: "user@example.com",
        registrationStatus: "active",
        workspaceAccessEnabled: true, // even if server payload claimed true, hard gate wins!
      },
    });
    expect(gateClosedSnap).toEqual({
      phase: "authenticated_blocked",
      accountId: "acc_user_1234",
      email: "user@example.com",
      registrationStatus: "active",
      reason: "release_gate_closed",
    });

    const pendingSnap = classifyAuthMeResponse({
      status: 200,
      releaseGateEnabled: true,
      body: {
        authenticated: true,
        accountId: "acc_user_1234",
        registrationStatus: "pending_mobile",
        workspaceAccessEnabled: false,
      },
    });
    expect(pendingSnap).toEqual({
      phase: "authenticated_blocked",
      accountId: "acc_user_1234",
      email: undefined,
      registrationStatus: "pending_mobile",
      reason: "pending_mobile",
    });

    const serverFalseSnap = classifyAuthMeResponse({
      status: 200,
      releaseGateEnabled: true,
      body: {
        authenticated: true,
        accountId: "acc_user_1234",
        registrationStatus: "active",
        workspaceAccessEnabled: false,
      },
    });
    expect(serverFalseSnap.phase).toBe("authenticated_blocked");
  });

  it("returns unauthenticated only on clean 200 authenticated:false", () => {
    expect(
      classifyAuthMeResponse({
        status: 200,
        body: { authenticated: false, workspaceAccessEnabled: false },
      })
    ).toEqual({ phase: "unauthenticated" });
  });

  it("fails closed to session_error on invalid/missing accountId, 503, 500, 403, network error, and malformed JSON", async () => {
    // Missing / invalid accountId
    for (const badId of [undefined, null, "", "ab", "../escape", "bad id"]) {
      const snap = classifyAuthMeResponse({
        status: 200,
        releaseGateEnabled: true,
        body: {
          authenticated: true,
          accountId: badId,
          registrationStatus: "active",
          workspaceAccessEnabled: true,
        },
      });
      expect(snap).toEqual({
        phase: "session_error",
        error: "invalid_account_scope",
        status: 200,
      });
    }

    // HTTP 503, 500, 403, 200 with error field, malformed shape
    expect(
      classifyAuthMeResponse({ status: 503, body: { error: "service_unavailable" } }).phase
    ).toBe("session_error");
    expect(classifyAuthMeResponse({ status: 500, body: null }).phase).toBe("session_error");
    expect(classifyAuthMeResponse({ status: 403, body: null }).phase).toBe("session_error");
    expect(
      classifyAuthMeResponse({
        status: 200,
        body: { authenticated: false, error: "service_unavailable" },
      }).phase
    ).toBe("session_error");
    expect(classifyAuthMeResponse({ status: 200, body: "not-object" }).phase).toBe(
      "session_error"
    );

    // Verify fetchAuthSessionState uses cache:"no-store" + credentials:"same-origin"
    const fetchSpy = vi.fn(async () =>
      new Response(JSON.stringify({ authenticated: false }), { status: 200 })
    );
    await fetchAuthSessionState({ fetchImpl: fetchSpy as unknown as typeof fetch });
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/auth/me",
      expect.objectContaining({
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      })
    );

    // Fresh offline load / synthetic SW offline response MUST fail closed (never grant access!)
    const swOfflineFetch = vi.fn(async () =>
      new Response(JSON.stringify({ offline: true, fallback: true }), { status: 503 })
    );
    expect(
      await fetchAuthSessionState({ fetchImpl: swOfflineFetch as unknown as typeof fetch })
    ).toEqual({ phase: "session_error", error: "offline", status: undefined });

    // Network throw on fresh load -> session_error (never unauthenticated)
    const netThrowFetch = vi.fn(async () => {
      throw new Error("Failed to fetch");
    });
    expect(
      await fetchAuthSessionState({ fetchImpl: netThrowFetch as unknown as typeof fetch })
    ).toEqual({ phase: "session_error", error: "Failed to fetch", status: undefined });

    // Malformed JSON -> session_error
    const badJsonFetch = vi.fn(async () => new Response("<html>bad</html>", { status: 200 }));
    expect(
      await fetchAuthSessionState({ fetchImpl: badJsonFetch as unknown as typeof fetch })
    ).toEqual({ phase: "session_error", error: "malformed_auth_response", status: 200 });
  });

  it("restricts offline_existing_session exclusively to a previously validated in-memory account", async () => {
    const accA = { kind: "account" as const, accountId: "acc_online_a" };
    const netThrow = vi.fn(async () => {
      throw new Error("offline");
    });

    const existing = await fetchAuthSessionState({
      fetchImpl: netThrow as unknown as typeof fetch,
      hasExistingVerifiedSession: true,
      existingSession: {
        accountId: "acc_online_a",
        email: "a@example.com",
        storageContext: accA,
      },
    });
    expect(existing).toEqual({
      phase: "offline_existing_session",
      accountId: "acc_online_a",
      email: "a@example.com",
      registrationStatus: "active",
      storageContext: accA,
      error: "offline",
    });

    // Fresh load / no existing verified session -> MUST fail closed!
    const freshOffline = await fetchAuthSessionState({
      fetchImpl: netThrow as unknown as typeof fetch,
      hasExistingVerifiedSession: false,
      existingSession: null,
    });
    expect(freshOffline.phase).toBe("session_error");
  });
});

describe("Stage 3.4.3 — Account Switching, Stale Races, Legacy Protection & Logout", () => {
  let ls: ReturnType<typeof createMemoryStorage>;

  beforeEach(() => {
    ls = createMemoryStorage();
    installBrowserMocks(ls);
    ls.map.set(CLEAN_START_META_KEY, COMPLETED_CLEAN_START);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const makeDeps = () => {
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
    return { state, epochRef, storageContextRef, deps };
  };

  it("isolates Account A -> B -> A, preserves untouched legacy/quarantine/backups, and restores exact A data", async () => {
    const accA = createAccountStorageContext("acc_alpha_001");
    const accB = createAccountStorageContext("acc_beta_002");

    // Seed legacy unscoped records, quarantine & backup
    const legacyMain = JSON.stringify({ ...createCleanInitialState(), marker: "LEGACY" });
    ls.map.set(STORAGE_KEYS.mainState.normal, legacyMain);
    ls.map.set(LEGACY_QUARANTINE_KEY, "KEEP_QUARANTINE");
    ls.map.set(`${LEGACY_BACKUP_PREFIX}mainState`, "KEEP_BACKUP");

    // Account A saves isolated data
    const stateA = createCleanInitialState();
    stateA.profile.name = "Asha";
    writeScopedItem("mainState", accA, JSON.stringify(stateA));
    saveGroceryList(accA, [{ id: "g-a", name: "Asha Dal", quantity: "1kg", purchased: false }]);
    writePinLockState(accA, { failedAttempts: 3, cooldownUntil: 0 });

    const h = makeDeps();
    await executeHydrateFromStorage(h.deps, accA);
    expect(h.state.hydrated).toBe(true);
    expect(h.storageContextRef.current).toEqual(accA);
    expect(h.state.current.profile.name).toBe("Asha");
    expect(loadGroceryList(accA).map((i) => i.name)).toEqual(["Asha Dal"]);

    // Switch A -> B: immediately lock & wipe A from RAM before hydrating B
    executeLockAndClearWorkspace(h.deps);
    expect(h.state.hydrated).toBe(false);
    expect(h.state.persistenceAllowed).toBe(false);
    expect(h.state.current.profile.name).toBe("");

    await executeHydrateFromStorage(h.deps, accB);
    expect(h.state.hydrated).toBe(true);
    expect(h.storageContextRef.current).toEqual(accB);
    // New Account B receives clean initial workspace (NOT A's or legacy's data!)
    expect(h.state.current.profile.name).toBe("");
    expect(loadGroceryList(accB)).toEqual([]);
    expect(readPinLockState(accB).failedAttempts).toBe(0);

    // Account PIN recovery on B cannot delete A's data
    expect(executePinRecovery(accB).ok).toBe(true);
    expect(readScopedItem("mainState", accA)).toContain("Asha");
    expect(readPinLockState(accA).failedAttempts).toBe(3);

    // Demo Mode stays strictly separate; exitDemoMode restores Account B (not unauth_local!)
    executeEnterDemoMode(h.deps);
    expect(h.state.isDemoMode).toBe(true);
    expect(h.storageContextRef.current).toEqual(DEMO_STORAGE_CONTEXT);
    await executeExitDemoMode(h.deps, accB);
    expect(h.state.isDemoMode).toBe(false);
    expect(h.storageContextRef.current).toEqual(accB);

    // Switch B -> A: restores exact A records
    executeLockAndClearWorkspace(h.deps);
    await executeHydrateFromStorage(h.deps, accA);
    expect(h.state.current.profile.name).toBe("Asha");

    // Legacy, quarantine, and backup remain completely untouched!
    expect(ls.map.get(STORAGE_KEYS.mainState.normal)).toBe(legacyMain);
    expect(ls.map.get(LEGACY_QUARANTINE_KEY)).toBe("KEEP_QUARANTINE");
    expect(ls.map.get(`${LEGACY_BACKUP_PREFIX}mainState`)).toBe("KEEP_BACKUP");
  });

  it("blocks stale hydration from overwriting a newer account selection using deferred promises", async () => {
    const accA = createAccountStorageContext("acc_stale_a");
    const accB = createAccountStorageContext("acc_fresh_b");
    const stateA = createCleanInitialState();
    stateA.profile.name = "ACCOUNT_A_STALE";
    const stateB = createCleanInitialState();
    stateB.profile.name = "ACCOUNT_B_CURRENT";
    writeScopedItem("mainState", accA, JSON.stringify(stateA));
    writeScopedItem("mainState", accB, JSON.stringify(stateB));

    let resolveA!: () => void;
    const deferredA = new Promise<void>((r) => {
      resolveA = r;
    });

    const h = makeDeps();
    h.deps.runStartupGate = async (ctx) => {
      if (ctx.kind === "account" && ctx.accountId === "acc_stale_a") {
        await deferredA;
      }
      return runSafeStartupGateForOperationContext(ctx);
    };

    const pendingA = executeHydrateFromStorage(h.deps, accA);
    // Switch to Account B while A's startup read is still in flight
    executeLockAndClearWorkspace(h.deps);
    await executeHydrateFromStorage(h.deps, accB);
    expect(h.state.current.profile.name).toBe("ACCOUNT_B_CURRENT");
    expect(h.storageContextRef.current).toEqual(accB);

    // Late resolution of Account A MUST be discarded
    resolveA();
    const outcomeA = await pendingA;
    expect(outcomeA).toEqual({ applied: false, reason: "stale" });
    expect(h.state.current.profile.name).toBe("ACCOUNT_B_CURRENT");
    expect(h.storageContextRef.current).toEqual(accB);
  });

  it("locks workspace immediately on logout intent, keeps workspace locked on failed revocation, and preserves local data", async () => {
    const accA = createAccountStorageContext("acc_logout_a");
    const stateA = createCleanInitialState();
    stateA.profile.name = "Logout User";
    writeScopedItem("mainState", accA, JSON.stringify(stateA));

    const h = makeDeps();
    await executeHydrateFromStorage(h.deps, accA);
    expect(h.state.hydrated).toBe(true);
    expect(h.state.current.profile.name).toBe("Logout User");

    let lockedBeforeFetchResolved = false;
    const failFetch = vi.fn(async () => {
      // Must ALREADY be locked before server responds!
      lockedBeforeFetchResolved =
        !h.state.hydrated &&
        !h.state.persistenceAllowed &&
        h.state.current.profile.name === "";
      return new Response(
        JSON.stringify({ ok: false, revoked: false, error: "revocation_failed" }),
        { status: 503 }
      );
    });

    const failRes = await executeAuthenticatedLogout({
      lockWorkspaceImmediately: () => executeLockAndClearWorkspace(h.deps),
      fetchImpl: failFetch as unknown as typeof fetch,
    });
    expect(lockedBeforeFetchResolved).toBe(true);
    expect(failRes).toEqual({
      ok: false,
      revoked: false,
      error: "revocation_failed",
    });
    // Workspace stays locked AND local account data is preserved!
    expect(h.state.hydrated).toBe(false);
    expect(h.state.current.profile.name).toBe("");
    expect(readScopedItem("mainState", accA)).toContain("Logout User");

    // Retry succeeds -> returns ok:true, revoked:true and still preserves local data
    const okFetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, revoked: true }), { status: 200 })
    );
    const okRes = await executeAuthenticatedLogout({
      lockWorkspaceImmediately: () => executeLockAndClearWorkspace(h.deps),
      fetchImpl: okFetch as unknown as typeof fetch,
    });
    expect(okRes).toEqual({ ok: true, revoked: true });
    expect(readScopedItem("mainState", accA)).toContain("Logout User");
  });

  it("confirms service worker and release gate cannot be bypassed", () => {
    const sw = fs.readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");
    expect(sw).not.toContain('cache.match("/home")');
    expect(sw).not.toContain('"/home",');
    expect(sw).not.toContain('"/auth",');
    expect(sw).toContain('fetch(request, { cache: "no-store" })');
    expect(sw).toContain("PURGE_HTML_CACHE");

    expect(HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH).toBe(false);
    expect(
      evaluateHouseholdRouteGate({ pathname: "/home", hasAuthSessionCookie: true })
    ).toEqual({ allow: false, redirectTo: "/auth?gate=stage_3_4" });
    expect(
      evaluateHouseholdApiGate({ pathname: "/api/organize", hasAuthSessionCookie: true })
    ).toEqual({ allow: false, status: 403, error: "household_access_disabled" });
  });
});
