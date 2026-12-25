import type {
  ExpenseEntry,
  GuidanceState,
  SanginiStoreState,
  VendorContact,
} from "@/types/sangini";
import {
  DEMO_STORAGE_CONTEXT,
  UNAUTH_LOCAL_STORAGE_CONTEXT,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import { createCleanInitialState, createSeedState } from "@/lib/seed";
import { normalizeLegacyExpense, normalizeLegacyVendor } from "@/lib/ledger";
import type { OperationStartupGateResult } from "@/lib/startupGate";
import type { StorageOpResult } from "@/lib/persistence";

/**
 * Epoch-guarded async workspace transition helper (Stage 3.4.2 Round 2).
 *
 * Prevents any stale asynchronous hydration, Demo-exit, or error handler from
 * mutating the current workspace after a newer transition (e.g. `enterDemoMode()`
 * or `resetDemoData()`) has incremented the monotonic epoch.
 */

export interface EpochRef {
  current: number;
}

export type TransitionOutcome<T> =
  | { applied: true; epoch: number; value: T }
  | { applied: false; reason: "stale" }
  | { applied: false; reason: "error"; error: unknown };

export async function runGuardedWorkspaceTransition<T>(params: {
  epochRef: EpochRef;
  run: () => Promise<T>;
  onSuccess: (value: T, isCurrent: () => boolean) => void;
  onError: (error: unknown, isCurrent: () => boolean) => void;
}): Promise<TransitionOutcome<T>> {
  const opEpoch = params.epochRef.current + 1;
  params.epochRef.current = opEpoch;
  const isCurrent = () => params.epochRef.current === opEpoch;

  try {
    const value = await params.run();
    if (!isCurrent()) {
      return { applied: false, reason: "stale" };
    }
    params.onSuccess(value, isCurrent);
    return { applied: true, epoch: opEpoch, value };
  } catch (error) {
    if (!isCurrent()) {
      return { applied: false, reason: "stale" };
    }
    params.onError(error, isCurrent);
    return { applied: false, reason: "error", error };
  }
}

export interface StorageBlockedState {
  status: string;
  error: string;
}

export interface WorkspaceTransitionDeps {
  epochRef: EpochRef;
  storageContextRef: { current: StorageOperationContext };
  setActiveStorageMode: (mode: "normal" | "demo") => void;
  isDemoModeActive: () => boolean;
  readAppItem: (key: "firstVisitTs") => string | null;
  writeAppItem: (key: "firstVisitTs", value: string) => void;
  runStartupGate: (ctx: StorageOperationContext) => Promise<OperationStartupGateResult>;
  readDemoMainState: () => StorageOpResult<string | null>;
  writeDemoMainState: (value: string) => StorageOpResult;
  replaceExpenses: (expenses: ExpenseEntry[]) => void;
  setVendors: (vendors: VendorContact[]) => void;
  setState: (state: SanginiStoreState) => void;
  setIsDemoMode: (isDemo: boolean) => void;
  setIsLocked: (locked: boolean) => void;
  setPersistenceAllowed: (allowed: boolean) => void;
  setHydrated: (hydrated: boolean) => void;
  setStorageBlocked: (blocked: StorageBlockedState | null) => void;
}

export async function executeHydrateFromStorage(
  deps: WorkspaceTransitionDeps,
  explicitContext?: StorageOperationContext
): Promise<TransitionOutcome<OperationStartupGateResult>> {
  deps.setHydrated(false);
  deps.setPersistenceAllowed(false);
  if (!deps.readAppItem("firstVisitTs")) {
    deps.writeAppItem("firstVisitTs", String(Date.now()));
  }
  const startupCtx: StorageOperationContext =
    explicitContext ??
    (deps.isDemoModeActive() ? DEMO_STORAGE_CONTEXT : UNAUTH_LOCAL_STORAGE_CONTEXT);

  return runGuardedWorkspaceTransition({
    epochRef: deps.epochRef,
    run: () => deps.runStartupGate(startupCtx),
    onSuccess: (gate, isCurrent) => {
      if (!isCurrent()) return;
      if (!gate.hydrationAllowed) {
        // NEVER overwrite existing personal data or load ambiguous legacy data when gate fails
        deps.setPersistenceAllowed(false);
        deps.setHydrated(false);
        deps.setStorageBlocked({
          status: !gate.cleanStart.ok ? gate.cleanStart.status : gate.migration.status,
          error: gate.error || "storage_safety_failed",
        });
        return;
      }

      const resolvedCtx: StorageOperationContext =
        gate.context ?? startupCtx;
      const demoActive = resolvedCtx.kind === "demo";
      deps.storageContextRef.current = resolvedCtx;
      deps.setIsDemoMode(demoActive);
      deps.setStorageBlocked(null);
      const raw = gate.rawMainState;

      if (raw) {
        const parsedRaw = JSON.parse(raw) as Partial<SanginiStoreState> & {
          vendorGroups?: unknown;
        };
        // Drop obsolete legacy vendorGroups field on load without touching financial records
        const { vendorGroups: _droppedLegacyGroups, ...parsed } = parsedRaw;
        void _droppedLegacyGroups;
        if (parsed && parsed.profile && Array.isArray(parsed.expenses)) {
          const base = demoActive ? createSeedState() : createCleanInitialState();
          // Safely merge missing schema fields while preserving existing user records untouched
          const merged: SanginiStoreState = {
            ...base,
            ...parsed,
            isDemoMode: demoActive,
            guidance: {
              ...(base.guidance as GuidanceState),
              ...(parsed.guidance || {}),
              seenSections: {
                ...(base.guidance?.seenSections || {}),
                ...(parsed.guidance?.seenSections || {}),
              },
              dismissedTips: Array.isArray(parsed.guidance?.dismissedTips)
                ? parsed.guidance!.dismissedTips
                : [],
            },
            profile: { ...base.profile, ...parsed.profile },
            mealReminders: parsed.mealReminders
              ? { ...base.mealReminders, ...parsed.mealReminders }
              : base.mealReminders,
            lastPostedReminderKeys: parsed.lastPostedReminderKeys || {},
            familyMembers: Array.isArray(parsed.familyMembers)
              ? parsed.familyMembers
              : base.familyMembers,
            wellnessCycle: parsed.wellnessCycle
              ? { ...base.wellnessCycle, ...parsed.wellnessCycle }
              : base.wellnessCycle,
            homeStaff: Array.isArray(parsed.homeStaff)
              ? parsed.homeStaff
              : base.homeStaff || [],
            maidAttendance: Array.isArray(parsed.maidAttendance)
              ? parsed.maidAttendance
              : base.maidAttendance,
            hunarOrders: Array.isArray(parsed.hunarOrders)
              ? parsed.hunarOrders
              : base.hunarOrders,
            expenses: parsed.expenses.map((e) => normalizeLegacyExpense(e)),
            vendors: Array.isArray(parsed.vendors)
              ? parsed.vendors
                  .map((v) =>
                    normalizeLegacyVendor(v as unknown as Record<string, unknown>)
                  )
                  .filter((v): v is VendorContact => v !== null)
              : base.vendors,
          };
          if (!isCurrent()) return;
          deps.replaceExpenses(merged.expenses);
          deps.setVendors(merged.vendors);
          deps.setState(merged);
          if (merged.profile.pinEnabled && /^\d{4}$/.test(merged.profile.pinCode)) {
            deps.setIsLocked(true);
          }
        }
      } else if (demoActive) {
        const demoSeed = { ...createSeedState(), isDemoMode: true };
        const wrRes = deps.writeDemoMainState(JSON.stringify(demoSeed));
        if (!wrRes.ok) {
          throw new Error(wrRes.error || "demo_seed_write_failed");
        }
        if (!isCurrent()) return;
        deps.replaceExpenses(demoSeed.expenses);
        deps.setVendors(demoSeed.vendors);
        deps.setState(demoSeed);
      }
      if (!isCurrent()) return;
      deps.setPersistenceAllowed(gate.persistenceAllowed);
      deps.setHydrated(true);
    },
    onError: (err, isCurrent) => {
      if (!isCurrent()) return;
      deps.setPersistenceAllowed(false);
      deps.setHydrated(false);
      deps.setStorageBlocked({
        status: "failed",
        error: err instanceof Error ? err.message : "startup_error",
      });
    },
  });
}

export function executeEnterDemoMode(deps: WorkspaceTransitionDeps): void {
  deps.epochRef.current += 1;
  deps.storageContextRef.current = DEMO_STORAGE_CONTEXT;
  deps.setActiveStorageMode("demo");
  deps.setIsDemoMode(true);
  deps.setIsLocked(false);
  deps.setPersistenceAllowed(false);
  deps.setHydrated(false);

  const failDemoEntry = (error: string) => {
    const emptyDemoState: SanginiStoreState = {
      ...createCleanInitialState(),
      isDemoMode: true,
    };
    deps.replaceExpenses(emptyDemoState.expenses);
    deps.setVendors(emptyDemoState.vendors);
    deps.setState(emptyDemoState);
    deps.setIsDemoMode(true);
    deps.setIsLocked(false);
    deps.setPersistenceAllowed(false);
    deps.setHydrated(false);
    deps.setStorageBlocked({ status: "failed", error });
  };

  const existingDemoRes = deps.readDemoMainState();
  if (!existingDemoRes.ok) {
    failDemoEntry(existingDemoRes.error || "demo_read_failed");
    return;
  }
  const existingDemoRaw = existingDemoRes.value ?? null;
  let demoSeed: SanginiStoreState | null = null;
  if (existingDemoRaw) {
    try {
      const parsed = JSON.parse(existingDemoRaw) as SanginiStoreState;
      if (parsed && parsed.profile && Array.isArray(parsed.expenses)) {
        demoSeed = { ...createSeedState(), ...parsed, isDemoMode: true };
      }
    } catch {
      demoSeed = null;
    }
  }
  if (!demoSeed) {
    demoSeed = {
      ...createSeedState(),
      isDemoMode: true,
      guidance: {
        onboardingStep: "done",
        tourCompleted: true,
        tourSkipped: false,
        tourStep: 3,
        seenSections: {},
        dismissedTips: [],
      },
    };
    const wrRes = deps.writeDemoMainState(JSON.stringify(demoSeed));
    if (!wrRes.ok) {
      failDemoEntry(wrRes.error || "demo_write_failed");
      return;
    }
  }
  deps.setStorageBlocked(null);
  deps.setIsDemoMode(true);
  deps.setIsLocked(false);
  deps.replaceExpenses(demoSeed.expenses);
  deps.setVendors(demoSeed.vendors);
  deps.setState(demoSeed);
  deps.setPersistenceAllowed(true);
  deps.setHydrated(true);
}

export function executeExitDemoMode(
  deps: WorkspaceTransitionDeps,
  restoreContext: StorageOperationContext = UNAUTH_LOCAL_STORAGE_CONTEXT
): Promise<TransitionOutcome<OperationStartupGateResult>> {
  deps.storageContextRef.current = restoreContext;
  deps.setActiveStorageMode("normal");
  deps.setPersistenceAllowed(false);
  deps.setHydrated(false);
  deps.setIsDemoMode(false);
  deps.setIsLocked(false);

  return runGuardedWorkspaceTransition({
    epochRef: deps.epochRef,
    run: () => deps.runStartupGate(restoreContext),
    onSuccess: (gate, isCurrent) => {
      if (!isCurrent()) return;
      if (!gate.hydrationAllowed) {
        deps.setPersistenceAllowed(false);
        deps.setHydrated(false);
        deps.setStorageBlocked({
          status: !gate.cleanStart.ok ? gate.cleanStart.status : gate.migration.status,
          error: gate.error || "storage_safety_failed",
        });
        return;
      }
      deps.setStorageBlocked(null);
      deps.storageContextRef.current = gate.context ?? restoreContext;
      if (gate.rawMainState) {
        const parsed = JSON.parse(gate.rawMainState) as SanginiStoreState;
        const next = { ...createCleanInitialState(), ...parsed, isDemoMode: false };
        if (!isCurrent()) return;
        deps.replaceExpenses(next.expenses);
        deps.setVendors(next.vendors);
        deps.setState(next);
      } else {
        const clean = createCleanInitialState();
        if (!isCurrent()) return;
        deps.replaceExpenses(clean.expenses);
        deps.setVendors(clean.vendors);
        deps.setState(clean);
      }
      if (!isCurrent()) return;
      deps.setPersistenceAllowed(true);
      deps.setHydrated(true);
    },
    onError: (err, isCurrent) => {
      if (!isCurrent()) return;
      deps.setPersistenceAllowed(false);
      deps.setHydrated(false);
      deps.setStorageBlocked({
        status: "failed",
        error: err instanceof Error ? err.message : "startup_error",
      });
    },
  });
}

/**
 * Immediately lock and wipe the in-memory household workspace WITHOUT deleting any
 * account-scoped localStorage keys. Used on logout intent, account switch, session
 * expiry, and cross-tab auth changes.
 */
export function executeLockAndClearWorkspace(deps: WorkspaceTransitionDeps): void {
  deps.epochRef.current += 1;
  deps.storageContextRef.current = UNAUTH_LOCAL_STORAGE_CONTEXT;
  deps.setPersistenceAllowed(false);
  deps.setHydrated(false);
  deps.setIsDemoMode(false);
  deps.setIsLocked(false);
  deps.setStorageBlocked(null);
  deps.setActiveStorageMode("normal");
  const clean = createCleanInitialState();
  deps.replaceExpenses(clean.expenses);
  deps.setVendors(clean.vendors);
  deps.setState(clean);
}
