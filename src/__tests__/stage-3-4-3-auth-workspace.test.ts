import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import {
  classifyAuthMeResponse,
  executeAuthenticatedLogout,
  fetchAuthSessionState,
  handleCrossTabAuthSyncEvent,
  resolveOfflineBannerMode,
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

  it("respects release gate kill-switch and blocks pending_mobile without exposing household data", () => {
    // Stage 3.5.3 active gate allows ONLY active accounts
    expect(HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH).toBe(true);
    expect(canAccessHouseholdWorkspace("active")).toBe(true);
    expect(canAccessHouseholdWorkspace("pending_mobile")).toBe(false);
    expect(canAccessHouseholdWorkspace("disabled")).toBe(false);

    // Kill-switch simulation (releaseGateEnabled: false) MUST still fail closed
    const gateClosedSnap = classifyAuthMeResponse({
      status: 200,
      releaseGateEnabled: false,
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

    // Round 1: Existing verified session + HTTP 503 or 500 -> MUST return session_error (NOT offline!)
    const server503 = await fetchAuthSessionState({
      fetchImpl: vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "service_unavailable" }), {
            status: 503,
          })
      ) as unknown as typeof fetch,
      hasExistingVerifiedSession: true,
      existingSession: {
        accountId: "acc_online_a",
        email: "a@example.com",
        storageContext: accA,
      },
    });
    expect(server503).toEqual({
      phase: "session_error",
      error: "service_unavailable",
      status: 503,
    });

    const server500 = await fetchAuthSessionState({
      fetchImpl: vi.fn(async () => new Response(null, { status: 500 })) as unknown as typeof fetch,
      hasExistingVerifiedSession: true,
      existingSession: {
        accountId: "acc_online_a",
        email: "a@example.com",
        storageContext: accA,
      },
    });
    expect(server500.phase).toBe("session_error");

    // Round 1: Existing session accountId / storageContext mismatch -> MUST fail closed!
    const mismatched = classifyAuthMeResponse({
      status: 200,
      body: null,
      networkError: true,
      hasExistingVerifiedSession: true,
      existingSession: {
        accountId: "acc_online_a",
        storageContext: { kind: "account", accountId: "acc_other_b" },
      },
    });
    expect(mismatched.phase).toBe("session_error");
  });

  it("Round 1: cross-tab ACCOUNT_CHANGED locks Account A, ignores forged IDs, and revalidates server session", async () => {
    const accA = createAccountStorageContext("acc_tab_a");
    const accB = createAccountStorageContext("acc_tab_b");
    let activeCtx: StorageOperationContext | null = accA;
    let inMemoryName = "ACCOUNT_A_DATA";
    const lockAndClear = vi.fn(() => {
      activeCtx = null;
      inMemoryName = "";
    });
    let revalidatePromise: Promise<void> | null = null;
    const revalidateOnline = vi.fn(() => {
      revalidatePromise = (async () => {
        const snap = await fetchAuthSessionState({
          releaseGateEnabled: true,
          fetchImpl: vi.fn(async () =>
            new Response(
              JSON.stringify({
                authenticated: true,
                accountId: "acc_tab_b",
                registrationStatus: "active",
                workspaceAccessEnabled: true,
              }),
              { status: 200 }
            )
          ) as unknown as typeof fetch,
        });
        if (snap.phase === "authenticated_ready") {
          activeCtx = snap.storageContext;
          inMemoryName = "ACCOUNT_B_SERVER";
        }
      })();
    });

    // Forged broadcast containing spoofed accountId & email MUST NOT influence selection
    const handled = handleCrossTabAuthSyncEvent({
      rawMessage: {
        type: "ACCOUNT_CHANGED",
        ts: Date.now(),
        accountId: "acc_forged_evil",
        email: "evil@example.com",
      },
      lockAndClear,
      revalidateOnline,
    });
    expect(handled).toBe(true);
    expect(lockAndClear).toHaveBeenCalledTimes(1);
    expect(revalidateOnline).toHaveBeenCalledTimes(1);
    // Immediately wiped before async server revalidation resolves!
    expect(activeCtx).toBeNull();
    expect(inMemoryName).toBe("");

    await revalidatePromise;
    expect(activeCtx).toEqual(accB);
    expect(inMemoryName).toBe("ACCOUNT_B_SERVER");

    // Invalid broadcast type is rejected cleanly (no loop / no lock)
    expect(
      handleCrossTabAuthSyncEvent({
        rawMessage: { type: "FORGED_EVENT", ts: Date.now() },
        lockAndClear,
        revalidateOnline,
      })
    ).toBe(false);
    expect(lockAndClear).toHaveBeenCalledTimes(1);
  });

  it("Round 1: offline banner appears during offline_existing_session and clears only after online revalidation", () => {
    // Online authenticated_ready -> hidden
    expect(
      resolveOfflineBannerMode({
        browserOffline: false,
        authPhase: "authenticated_ready",
      })
    ).toBe("none");

    // Already-verified tab loses network -> persistent offline_session banner
    expect(
      resolveOfflineBannerMode({
        browserOffline: true,
        authPhase: "offline_existing_session",
      })
    ).toBe("offline_session");

    // Even if navigator.onLine flips true before /api/auth/me finishes revalidating -> stays visible!
    expect(
      resolveOfflineBannerMode({
        browserOffline: false,
        authPhase: "offline_existing_session",
      })
    ).toBe("offline_session");

    // Online revalidation succeeds -> banner disappears
    expect(
      resolveOfflineBannerMode({
        browserOffline: false,
        authPhase: "authenticated_ready",
      })
    ).toBe("none");

    // Unauthenticated offline mode -> generic offline banner
    expect(
      resolveOfflineBannerMode({
        browserOffline: true,
        authPhase: "unauthenticated",
      })
    ).toBe("offline");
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

  it("confirms service worker restrictions and active-only household access gate", () => {
    const sw = fs.readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");
    expect(sw).not.toContain('cache.match("/home")');
    expect(sw).not.toContain('"/home",');
    expect(sw).not.toContain('"/auth",');
    expect(sw).toContain('fetch(request, { cache: "no-store" })');
    expect(sw).toContain("PURGE_HTML_CACHE");

    expect(HOUSEHOLD_ACCESS_ENABLED_FOR_AUTH).toBe(true);
    expect(canAccessHouseholdWorkspace("active")).toBe(true);
    expect(canAccessHouseholdWorkspace("pending_mobile")).toBe(false);
    expect(canAccessHouseholdWorkspace("disabled")).toBe(false);
    expect(
      evaluateHouseholdRouteGate({ pathname: "/home", hasAuthSessionCookie: true })
    ).toEqual({ allow: true });
    expect(
      evaluateHouseholdApiGate({ pathname: "/api/organize", hasAuthSessionCookie: true })
    ).toEqual({ allow: true });
  });
});
