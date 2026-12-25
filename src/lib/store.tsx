"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import { usePathname } from "next/navigation";
import type {
  AdjustmentDirection,
  AttendanceStatus,
  ChatMessage,
  DietaryPref,
  ExpenseCategory,
  ExpenseEntry,
  FamilyMember,
  GuidanceState,
  HunarOrder,
  HunarPost,
  LanguageCode,
  MealHistoryEntry,
  MealReminderSetting,
  MealSlotKey,
  PendingMealCheckIn,
  SalaryFrequency,
  SanginiStoreState,
  StaffCategory,
  StaffMember,
  ToneMode,
  TransactionType,
  UserProfile,
  VendorContact,
  WellnessCycle,
} from "@/types/sangini";
import { createCleanInitialState, createSeedState } from "@/lib/seed";
import {
  calculateMonthlySpendingSummary,
  normalizeLegacyExpense,
  normalizeLegacyVendor,
  vendorHasFinancialHistory,
} from "@/lib/ledger";
import {
  applyAddExpenseIdempotent,
  applyDeleteExpense,
  applySplitExpense,
  applyUpdateExpense,
  applyVendorRenameToExpenses,
  createExpenseStoreController,
} from "@/lib/expenseConfirmFlow";
import { speakText } from "@/lib/speech";
import {
  getRasoiPicks,
  resolvePrimaryFoodType,
} from "@/lib/rasoiData";
import {
  normalizeText,
  upsertStaffAttendanceLog,
} from "@/lib/homeStaff";
import {
  buildNextMemoryPrompt,
  getTodayIsoDate,
} from "@/lib/memoryProfiler";
import {
  clearDemoContextOnly,
  isDemoModeActive,
  readAppItem,
  readScopedItemStrict,
  setActiveStorageMode,
  writeAppItem,
  writeScopedItemStrict,
} from "@/lib/persistence";
import {
  DEMO_STORAGE_CONTEXT,
  UNAUTH_LOCAL_STORAGE_CONTEXT,
  isSameStorageContext,
  type PersonalStorageContext,
  type StorageOperationContext,
} from "@/lib/auth/storageContext";
import {
  executeAuthenticatedLogout,
  fetchAuthSessionState,
  handleCrossTabAuthSyncEvent,
  subscribeAuthSyncEvents,
  type AuthBootstrapPhase,
  type AuthBootstrapSnapshot,
  type LogoutFlowResult,
} from "@/lib/auth/authBootstrap";
import { isHouseholdRoute } from "@/lib/auth/accessGate";
import { runSafeStartupGateForOperationContext } from "@/lib/startupGate";
import {
  executeEnterDemoMode,
  executeExitDemoMode,
  executeHydrateFromStorage,
  executeLockAndClearWorkspace,
  type WorkspaceTransitionDeps,
} from "@/lib/workspaceTransition";
import { applyOnboardingProfile } from "@/lib/onboarding";

import {
  fetchVipStatus,
  incrementDailyOrganizerUsage,
  markDailyLimitReached,
  saveOrganizerHistoryItem,
  saveTodayOrganizerScan,
  type OrganizerHistoryItem,
} from "@/lib/organizerLimit";
export function incrementUserAction(): number {
  if (typeof window === "undefined") return 0;
  try {
    const current = Number(readAppItem("actionCount") || "0");
    const next = current + 1;
    writeAppItem("actionCount", String(next));
    window.dispatchEvent(new CustomEvent("sangini-action", { detail: next }));
    return next;
  } catch {
    return 0;
  }
}

function notifyAndNavigateToChat(title: string, body: string): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent("sangini-goto-chat"));
  } catch {
    // ignore
  }
  if ("Notification" in window && Notification.permission === "granted") {
    try {
      const notif = new Notification(title, {
        body,
        icon: "/images/welcome-hero.png",
      });
      notif.onclick = () => {
        window.focus();
        window.location.href = "/chat";
        notif.close();
      };
    } catch {
      // ignore
    }
  }
}

interface AddExpenseInput {
  type?: TransactionType;
  title: string;
  amount: number;
  amountPaise?: number;
  category: ExpenseCategory;
  vendorId?: string;
  vendorName?: string;
  adjustmentDirection?: AdjustmentDirection;
  adjustmentReason?: string;
  clientRequestId?: string;
  date?: string; // ISO string or YYYY-MM-DD
  source: "voice" | "manual" | "chip";
  note?: string;
}

interface SanginiContextValue {
  state: SanginiStoreState;
  hydrated: boolean;
  isLocked: boolean;
  unlockApp: (pin: string) => boolean;
  lockApp: () => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  completeOnboarding: (params: {
    name: string;
    city: string;
    language: LanguageCode;
    tone: ToneMode;
  }) => void;
  toggleDietary: (pref: DietaryPref) => void;
  toggleWellnessMode: (enabled: boolean) => boolean; // returns true if +20 rest coins awarded
  updateWellnessCycle: (patch: Partial<WellnessCycle>) => void;
  addFamilyMember: (member: Omit<FamilyMember, "id">) => void;
  updateFamilyMember: (id: string, patch: Partial<FamilyMember>) => void;
  deleteFamilyMember: (id: string) => void;
  askNextMemoryQuestion: (options?: { force?: boolean }) => boolean;
  dismissMemoryQuestion: (msgId: string) => void;
  resolveMemoryConfirm: (msgId: string) => void;
  postMealCheckInTest: (slot?: MealSlotKey) => void;
  checkDueMealCheckIns: () => void;
  recordMealHistory: (entry: Omit<MealHistoryEntry, "id" | "date">) => void;
  resolveMealCheckIn: (msgId: string, chosenDish: string) => void;
  resolveMealReason: (msgId: string) => void;
  organizerProcessing: boolean;
  startOrganizerBackgroundJob: (input: {
    dataUrl: string;
    base64: string;
    mimeType: string;
    fallbackSpace: string;
    fallbackItems: string[];
    fallbackSteps: string[];
    fallbackProducts: { title: string; price: number; reason?: string }[];
    fallbackAfterSvg: string;
  }) => Promise<void>;
  setMaidAttendance: (maidName: string, date: string, status: AttendanceStatus) => void;
  addHomeStaff: (input: {
    name: string;
    category: StaffCategory;
    phone?: string;
    salaryAmount?: number;
    salaryFrequency?: SalaryFrequency;
    joiningDate?: string;
  }) => { ok: true; staff: StaffMember; duplicate: boolean } | { ok: false; error: string };
  updateHomeStaff: (
    id: string,
    patch: Partial<
      Pick<
        StaffMember,
        "name" | "category" | "phone" | "salaryAmount" | "salaryFrequency" | "joiningDate" | "active"
      >
    >
  ) => void;
  toggleHomeStaffActive: (id: string, active: boolean) => void;
  deleteHomeStaff: (id: string) => void;
  recordStaffAttendance: (entry: {
    staffId?: string;
    staffName: string;
    date: string;
    status: AttendanceStatus;
    note?: string;
    allowOverwrite?: boolean;
  }) => { ok: true; updatedExisting: boolean } | { ok: false; duplicate?: boolean; error?: string };
  updateChatMessage: (id: string, patch: Partial<ChatMessage>) => void;
  addVendor: (vendor: Omit<VendorContact, "id">) => VendorContact;
  updateVendor: (
    id: string,
    patch: Partial<Pick<VendorContact, "name" | "phone" | "note" | "upiId">>
  ) => void;
  updateVendorPhone: (id: string, phone: string) => void;
  archiveVendor: (id: string, archived: boolean) => void;
  deleteVendor: (id: string) => { ok: boolean; reason?: "has_history" | "not_found" };
  clearChat: () => void;
  updateMealReminder: (slot: MealSlotKey, patch: Partial<MealReminderSetting>) => void;
  postMealReminderCard: (slot: MealSlotKey, dedupeKey?: string) => void;
  splitExpense: (
    expenseId: string,
    splits: { vendorName: string; category: ExpenseCategory; amount: number }[]
  ) => void;
  addHunarOrder: (order: Omit<HunarOrder, "id">) => void;
  toggleHunarOrderPaid: (id: string) => void;
  deleteHunarOrder: (id: string) => void;
  addExpense: (entry: AddExpenseInput) => ExpenseEntry;
  updateExpense: (
    id: string,
    patch: Partial<
      Pick<
        ExpenseEntry,
        | "title"
        | "amount"
        | "amountPaise"
        | "type"
        | "category"
        | "vendorId"
        | "vendorName"
        | "adjustmentDirection"
        | "adjustmentReason"
        | "date"
        | "note"
      >
    >
  ) => void;
  deleteExpense: (id: string) => void;
  addChatMessage: (msg: Omit<ChatMessage, "id" | "timestamp">) => ChatMessage;
  addHunarPost: (post: Omit<HunarPost, "id" | "createdAt" | "expiresAt" | "likes">) => HunarPost;
  repostHunar: (id: string) => HunarPost | null;
  likeHunar: (id: string) => void;
  addCoins: (amount: number) => void;
  unlockBadge: (badge: string) => void;
  redeemReward: (rewardId: string, cost: number) => boolean;
  resetDemoData: () => boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  updateGuidance: (patch: Partial<GuidanceState>) => void;
  replayGuidance: () => void;
  storageContext: StorageOperationContext;
  authPhase: AuthBootstrapPhase;
  authEmail: string | null;
  authError: string | null;
  hydrateFromStorage: () => Promise<void>;
  logoutAndLockWorkspace: () => Promise<LogoutFlowResult>;
  retryAuthBootstrap: () => Promise<void>;
  isDemoMode: boolean;
  monthlyTotal: number;
  todayTotal: number;
  categoryTotals: Record<string, number>;
}

const SanginiContext = createContext<SanginiContextValue | null>(null);

export function SanginiProvider({ children }: { children: React.ReactNode }) {
  const currentPathname = usePathname();
  const [state, setState] = useState<SanginiStoreState>(() => createCleanInitialState());
  const expensesRef = useRef<ExpenseEntry[]>(state.expenses);
  const vendorsRef = useRef<VendorContact[]>(state.vendors);
  // No useEffect syncing state.expenses back into expensesRef — every expense mutation
  // updates expensesRef synchronously via expenseController so a delayed effect from an
  // older render can never overwrite a newer optimistic reference with stale data.
  const expenseController = useMemo(
    () =>
      createExpenseStoreController({
        getRef: () => expensesRef.current,
        setRef: (next) => {
          expensesRef.current = next;
        },
        enqueueAdd: (entry, options) => {
          setState((prev) => {
            const next = applyAddExpenseIdempotent(
              prev.expenses,
              prev.rewards,
              entry,
              options
            );
            if (!next.inserted) return prev;
            return {
              ...prev,
              expenses: next.expenses,
              rewards: next.rewards,
              lastUpdated: new Date().toISOString(),
            };
          });
        },
        enqueueUpdate: (id, patch) => {
          setState((prev) => {
            const nextExpenses = applyUpdateExpense(prev.expenses, id, patch);
            if (nextExpenses === prev.expenses) return prev;
            return {
              ...prev,
              expenses: nextExpenses,
              lastUpdated: new Date().toISOString(),
            };
          });
        },
        enqueueDelete: (id) => {
          setState((prev) => ({
            ...prev,
            expenses: applyDeleteExpense(prev.expenses, id),
            chat: prev.chat.filter((msg) => msg.expenseId !== id),
            lastUpdated: new Date().toISOString(),
          }));
        },
        enqueueSplit: (expenseId, splits, nowMs) => {
          setState((prev) => {
            const nextExpenses = applySplitExpense(
              prev.expenses,
              expenseId,
              splits,
              nowMs
            );
            if (nextExpenses === prev.expenses) return prev;
            return {
              ...prev,
              expenses: nextExpenses,
              lastUpdated: new Date().toISOString(),
            };
          });
        },
        onActionAccepted: () => {
          incrementUserAction();
        },
      }),
    []
  );
  const [hydrated, setHydrated] = useState(false);
  const [persistenceAllowed, setPersistenceAllowed] = useState(false);
  const [storageBlocked, setStorageBlocked] = useState<{
    status: string;
    error: string;
  } | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [organizerProcessing, setOrganizerProcessing] = useState(false);
  const [authSnapshot, setAuthSnapshot] = useState<AuthBootstrapSnapshot>({
    phase: "checking",
  });
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [isAuthExemptRoute, setIsAuthExemptRoute] = useState(false);
  const activeAccountContextRef = useRef<Extract<
    PersonalStorageContext,
    { kind: "account" }
  > | null>(null);
  const authSnapshotRef = useRef<AuthBootstrapSnapshot>(authSnapshot);
  useEffect(() => {
    authSnapshotRef.current = authSnapshot;
  }, [authSnapshot]);

  const storageContext: StorageOperationContext = useMemo(() => {
    if (isDemoMode) return DEMO_STORAGE_CONTEXT;
    if (
      authSnapshot.phase === "authenticated_ready" ||
      authSnapshot.phase === "offline_existing_session"
    ) {
      return authSnapshot.storageContext;
    }
    return UNAUTH_LOCAL_STORAGE_CONTEXT;
  }, [isDemoMode, authSnapshot]);
  const storageContextRef = useRef<StorageOperationContext>(storageContext);
  const scopeEpochRef = useRef(0);
  useEffect(() => {
    storageContextRef.current = storageContext;
  }, [storageContext]);

  const transitionDeps = useMemo<WorkspaceTransitionDeps>(
    () => ({
      epochRef: scopeEpochRef,
      storageContextRef,
      setActiveStorageMode,
      isDemoModeActive,
      readAppItem,
      writeAppItem,
      runStartupGate: runSafeStartupGateForOperationContext,
      readDemoMainState: () =>
        readScopedItemStrict("mainState", DEMO_STORAGE_CONTEXT),
      writeDemoMainState: (value: string) =>
        writeScopedItemStrict("mainState", DEMO_STORAGE_CONTEXT, value),
      replaceExpenses: (expenses) => expenseController.replaceExpenses(expenses),
      setVendors: (vendors) => {
        vendorsRef.current = vendors;
      },
      setState,
      setIsDemoMode,
      setIsLocked,
      setPersistenceAllowed,
      setHydrated,
      setStorageBlocked,
    }),
    [expenseController]
  );

  const bootstrapAuthAndWorkspace = useCallback(
    async (opts?: { allowOfflineExisting?: boolean }) => {
      if (typeof window !== "undefined") {
        const p = window.location.pathname;
        if (p === "/auth" || p.startsWith("/auth/") || p === "/offline") {
          setIsAuthExemptRoute(true);
          return;
        }
        setIsAuthExemptRoute(false);
      }

      const prevSnap = authSnapshotRef.current;
      const canStayOffline =
        Boolean(opts?.allowOfflineExisting) &&
        (prevSnap.phase === "authenticated_ready" ||
          prevSnap.phase === "offline_existing_session") &&
        activeAccountContextRef.current !== null;

      if (!canStayOffline) {
        scopeEpochRef.current += 1;
        setHydrated(false);
        setPersistenceAllowed(false);
        setAuthSnapshot({ phase: "checking" });
      }
      const bootEpoch = scopeEpochRef.current;

      const snapshot = await fetchAuthSessionState({
        hasExistingVerifiedSession: canStayOffline,
        existingSession: canStayOffline
          ? {
              accountId: prevSnap.accountId,
              email: prevSnap.email,
              storageContext: prevSnap.storageContext,
            }
          : null,
      });

      // Stale bootstrap response must NEVER overwrite a newer account selection or logout
      if (bootEpoch !== scopeEpochRef.current) {
        return;
      }

      setAuthSnapshot(snapshot);
      setLogoutError(null);

      if (snapshot.phase === "authenticated_ready") {
        // Switching accounts immediately locks previous workspace before hydrating new namespace
        if (
          activeAccountContextRef.current &&
          activeAccountContextRef.current.accountId !== snapshot.accountId
        ) {
          executeLockAndClearWorkspace(transitionDeps);
        }
        activeAccountContextRef.current = snapshot.storageContext;
        const nextCtx: StorageOperationContext = isDemoModeActive()
          ? DEMO_STORAGE_CONTEXT
          : snapshot.storageContext;
        await executeHydrateFromStorage(transitionDeps, nextCtx);
        return;
      }

      if (snapshot.phase === "offline_existing_session") {
        // Continuously open tab retains ONLY its already-validated in-memory account
        activeAccountContextRef.current = snapshot.storageContext;
        return;
      }

      if (snapshot.phase === "unauthenticated") {
        activeAccountContextRef.current = null;
        const nextCtx: StorageOperationContext = isDemoModeActive()
          ? DEMO_STORAGE_CONTEXT
          : UNAUTH_LOCAL_STORAGE_CONTEXT;
        await executeHydrateFromStorage(transitionDeps, nextCtx);
        return;
      }

      // `authenticated_blocked` or `session_error`: lock & hide workspace immediately!
      activeAccountContextRef.current = null;
      executeLockAndClearWorkspace(transitionDeps);
    },
    [transitionDeps]
  );

  const hydrateFromStorage = useCallback(async () => {
    const explicitCtx: StorageOperationContext = isDemoModeActive()
      ? DEMO_STORAGE_CONTEXT
      : activeAccountContextRef.current ?? UNAUTH_LOCAL_STORAGE_CONTEXT;
    await executeHydrateFromStorage(transitionDeps, explicitCtx);
  }, [transitionDeps]);

  // Fresh load: validate server session online BEFORE selecting any account workspace
  useEffect(() => {
    void bootstrapAuthAndWorkspace();
  }, [bootstrapAuthAndWorkspace]);

  // Offline/online, bfcache pageshow, and cross-tab auth sync listeners
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOffline = () => {
      const snap = authSnapshotRef.current;
      if (snap.phase === "authenticated_ready" && activeAccountContextRef.current) {
        setAuthSnapshot({
          phase: "offline_existing_session",
          accountId: snap.accountId,
          email: snap.email,
          registrationStatus: "active",
          storageContext: snap.storageContext,
          error: "offline",
        });
      }
    };

    const handleOnline = () => {
      const snap = authSnapshotRef.current;
      if (snap.phase === "offline_existing_session") {
        void bootstrapAuthAndWorkspace({ allowOfflineExisting: true });
      }
    };

    // bfcache restore MUST re-validate online and never expose stale account UI
    const handlePageShow = (ev: PageTransitionEvent) => {
      if (ev.persisted) {
        authSnapshotRef.current = { phase: "checking" };
        executeLockAndClearWorkspace(transitionDeps);
        activeAccountContextRef.current = null;
        void bootstrapAuthAndWorkspace({ allowOfflineExisting: false });
      }
    };

    const unsubscribeSync = subscribeAuthSyncEvents((msg) => {
      handleCrossTabAuthSyncEvent({
        rawMessage: msg,
        lockAndClear: () => {
          authSnapshotRef.current = { phase: "checking" };
          executeLockAndClearWorkspace(transitionDeps);
          activeAccountContextRef.current = null;
        },
        revalidateOnline: () => {
          void bootstrapAuthAndWorkspace({ allowOfflineExisting: false });
        },
      });
    });

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      unsubscribeSync();
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [bootstrapAuthAndWorkspace, transitionDeps]);

  // Persist ONLY after verified safety gate, auth readiness, AND matching context
  useEffect(() => {
    if (!hydrated || !persistenceAllowed || storageBlocked) return;
    if (
      authSnapshot.phase === "checking" ||
      authSnapshot.phase === "authenticated_blocked" ||
      authSnapshot.phase === "session_error"
    ) {
      return;
    }
    if (!isSameStorageContext(storageContextRef.current, storageContext)) {
      return;
    }
    const wrRes = writeScopedItemStrict(
      "mainState",
      storageContext,
      JSON.stringify(state)
    );
    if (!wrRes.ok) {
      setPersistenceAllowed(false);
      setStorageBlocked({
        status: "failed",
        error: wrRes.error || "state_write_failed",
      });
    }
  }, [state, hydrated, persistenceAllowed, storageBlocked, storageContext, authSnapshot.phase]);

  // Keep document <html lang="..."> synced with selected language (avoids SSR hydration mismatch)
  useEffect(() => {
    if (!hydrated || typeof document === "undefined") return;
    const langTagMap: Record<LanguageCode, string> = {
      gu: "gu",
      gujlish: "gu-Latn",
      hi: "hi",
      hinglish: "hi-Latn",
      mr: "mr",
      ta: "ta",
      en: "en",
    };
    document.documentElement.lang = langTagMap[state.profile.language] || "gu";
  }, [hydrated, state.profile.language]);

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const completeOnboarding = useCallback(
    (params: { name: string; city: string; language: LanguageCode; tone: ToneMode }) => {
      setState((prev) => ({
        ...prev,
        profile: applyOnboardingProfile(prev.profile, params),
        lastUpdated: new Date().toISOString(),
      }));
    },
    []
  );

  const toggleDietary = useCallback((pref: DietaryPref) => {
    setState((prev) => {
      const exists = prev.profile.dietary.includes(pref);
      const next = exists
        ? prev.profile.dietary.filter((d) => d !== pref)
        : [...prev.profile.dietary, pref];
      return {
        ...prev,
        profile: {
          ...prev.profile,
          dietary: next.length ? next : ["Veg"],
        },
        lastUpdated: new Date().toISOString(),
      };
    });
  }, []);

  const toggleWellnessMode = useCallback((enabled: boolean) => {
    let awarded = false;
    setState((prev) => {
      const shouldAward = enabled && !prev.rewards.restBonusClaimedToday;
      awarded = shouldAward;
      return {
        ...prev,
        profile: { ...prev.profile, wellnessMode: enabled },
        rewards: shouldAward
          ? {
              ...prev.rewards,
              coins: prev.rewards.coins + 20,
              restBonusClaimedToday: true,
            }
          : prev.rewards,
        lastUpdated: new Date().toISOString(),
      };
    });
    return awarded;
  }, []);

  const updateWellnessCycle = useCallback((patch: Partial<WellnessCycle>) => {
    setState((prev) => ({
      ...prev,
      wellnessCycle: { ...prev.wellnessCycle, ...patch },
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const addFamilyMember = useCallback((member: Omit<FamilyMember, "id">) => {
    setState((prev) => ({
      ...prev,
      familyMembers: [
        ...prev.familyMembers,
        { ...member, id: `fam-${Date.now()}` },
      ],
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const updateFamilyMember = useCallback(
    (id: string, patch: Partial<FamilyMember>) => {
      setState((prev) => ({
        ...prev,
        familyMembers: prev.familyMembers.map((m) =>
          m.id === id ? { ...m, ...patch } : m
        ),
        lastUpdated: new Date().toISOString(),
      }));
    },
    []
  );

  const deleteFamilyMember = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      familyMembers: prev.familyMembers.filter((m) => m.id !== id),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const askNextMemoryQuestion = useCallback(
    (options?: { force?: boolean }): boolean => {
      const today = getTodayIsoDate();
      let posted = false;
      setState((prev) => {
        if (!options?.force && prev.lastProfileQuestionDate === today) {
          return prev;
        }
        const nextPrompt = buildNextMemoryPrompt(
          prev.familyMembers,
          prev.profile.language
        );
        if (!nextPrompt) return prev;
        posted = true;
        const msg: ChatMessage = {
          id: `msg-memq-${Date.now()}`,
          sender: "sangini",
          kind: "memory_question",
          text: nextPrompt.promptText,
          timestamp: new Date().toISOString(),
          memoryQuestion: {
            memberId: nextPrompt.memberId,
            memberName: nextPrompt.memberName,
            relationLabel: nextPrompt.relationLabel,
            fieldKey: nextPrompt.fieldKey,
            fieldLabel: nextPrompt.fieldLabel,
            privacyNote: nextPrompt.privacyNote,
            benefitNote: nextPrompt.benefitNote,
          },
        };
        if (prev.profile.autoSpeak) {
          speakText(nextPrompt.spokenFullText, prev.profile.language, {
            rate: prev.profile.voiceRate,
            voiceName: prev.profile.preferredVoiceName,
          });
        }
        notifyAndNavigateToChat("Sangini", nextPrompt.promptText);
        return {
          ...prev,
          chat: [...prev.chat, msg],
          lastProfileQuestionDate: today,
          lastUpdated: new Date().toISOString(),
        };
      });
      return posted;
    },
    []
  );

  const dismissMemoryQuestion = useCallback((msgId: string) => {
    setState((prev) => ({
      ...prev,
      chat: prev.chat.map((m) =>
        m.id === msgId && m.memoryQuestion
          ? { ...m, memoryQuestion: { ...m.memoryQuestion, dismissed: true } }
          : m
      ),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const resolveMemoryConfirm = useCallback((msgId: string) => {
    setState((prev) => ({
      ...prev,
      chat: prev.chat.map((m) =>
        m.id === msgId && m.memoryConfirm
          ? { ...m, memoryConfirm: { ...m.memoryConfirm, resolved: true } }
          : m
      ),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const postMealCheckInTest = useCallback((slot: MealSlotKey = "lunch") => {
    setState((prev) => {
      const foodType = resolvePrimaryFoodType(prev.profile.dietary);
      const picks = getRasoiPicks({
        mealTime: slot,
        dayIndex: 0,
        foodType,
        dietaryMode: "regular",
      });
      const suggestedDishes = picks.map((p) => p.name);
      const firstName = prev.profile.name.split(" ")[0] || "Friend";
      const lang = prev.profile.language;
      const questionLine =
        lang === "gu" || lang === "gujlish"
          ? `${firstName}, આજની રસોઈમાં આખરે કઈ મુખ્ય શાકભાજી કે વાનગી બનાવી?`
          : lang === "hi" || lang === "hinglish"
          ? `${firstName}, आज के खाने में आख़िर कौन सी मुख्य सब्ज़ी या डिश बनाई?`
          : `${firstName}, which main dish did you finally prepare for this meal?`;
      const msg: ChatMessage = {
        id: `msg-checkin-${Date.now()}`,
        sender: "sangini",
        kind: "meal_checkin",
        text: questionLine,
        timestamp: new Date().toISOString(),
        mealCheckIn: {
          mealTime: slot,
          suggestedDishes,
        },
      };
      if (prev.profile.autoSpeak) {
        speakText(questionLine, prev.profile.language, {
          rate: prev.profile.voiceRate,
          voiceName: prev.profile.preferredVoiceName,
        });
      }
      notifyAndNavigateToChat("Sangini Meal Check-In", questionLine);
      return {
        ...prev,
        chat: [...prev.chat, msg],
        lastUpdated: new Date().toISOString(),
      };
    });
  }, []);

  const checkDueMealCheckIns = useCallback(() => {
    const nowMs = Date.now();
    setState((prev) => {
      const pending = prev.pendingMealCheckIns || [];
      const due = pending.filter((p) => p.dueAt <= nowMs);
      if (due.length === 0) return prev;
      const remaining = pending.filter((p) => p.dueAt > nowMs);
      const firstName = prev.profile.name.split(" ")[0] || "Friend";
      const lang = prev.profile.language;
      const questionLine =
        lang === "gu" || lang === "gujlish"
          ? `${firstName}, આજની રસોઈમાં આખરે કઈ મુખ્ય શાકભાજી કે વાનગી બનાવી?`
          : lang === "hi" || lang === "hinglish"
          ? `${firstName}, आज के खाने में आख़िर कौन सी मुख्य सब्ज़ी या डिश बनाई?`
          : `${firstName}, which main dish did you finally prepare for this meal?`;
      const newMsgs: ChatMessage[] = due.map((item, idx) => ({
        id: `msg-checkin-${Date.now()}-${idx}`,
        sender: "sangini",
        kind: "meal_checkin",
        text: questionLine,
        timestamp: new Date().toISOString(),
        mealCheckIn: {
          mealTime: item.mealTime,
          suggestedDishes: item.suggestedDishes,
        },
      }));
      notifyAndNavigateToChat("Sangini Meal Check-In", questionLine);
      return {
        ...prev,
        chat: [...prev.chat, ...newMsgs],
        pendingMealCheckIns: remaining,
        lastUpdated: new Date().toISOString(),
      };
    });
  }, []);

  const recordMealHistory = useCallback(
    (entry: Omit<MealHistoryEntry, "id" | "date">) => {
      setState((prev) => {
        const created: MealHistoryEntry = {
          ...entry,
          id: `mh-${Date.now()}`,
          date: getTodayIsoDate(),
        };
        return {
          ...prev,
          mealHistory: [created, ...(prev.mealHistory || [])].slice(0, 60),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    []
  );

  const resolveMealCheckIn = useCallback(
    (msgId: string, chosenDish: string) => {
      setState((prev) => ({
        ...prev,
        chat: prev.chat.map((m) =>
          m.id === msgId && m.mealCheckIn
            ? {
                ...m,
                mealCheckIn: {
                  ...m.mealCheckIn,
                  resolved: true,
                  chosenDish,
                },
              }
            : m
        ),
        lastUpdated: new Date().toISOString(),
      }));
    },
    []
  );

  const resolveMealReason = useCallback((msgId: string) => {
    setState((prev) => ({
      ...prev,
      chat: prev.chat.map((m) =>
        m.id === msgId && m.mealReason
          ? { ...m, mealReason: { ...m.mealReason, resolved: true } }
          : m
      ),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const setMaidAttendance = useCallback(
    (maidName: string, date: string, status: AttendanceStatus) => {
      setState((prev) => {
        const existingIdx = prev.maidAttendance.findIndex(
          (a) => a.maidName === maidName && a.date === date
        );
        const nextList = [...prev.maidAttendance];
        if (existingIdx >= 0) {
          nextList[existingIdx] = { ...nextList[existingIdx], status };
        } else {
          nextList.unshift({
            id: `att-${Date.now()}`,
            maidName,
            date,
            status,
          });
        }
        return {
          ...prev,
          maidAttendance: nextList,
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    []
  );

  const addHomeStaff = useCallback(
    (input: {
      name: string;
      category: StaffCategory;
      phone?: string;
      salaryAmount?: number;
      salaryFrequency?: SalaryFrequency;
      joiningDate?: string;
    }):
      | { ok: true; staff: StaffMember; duplicate: boolean }
      | { ok: false; error: string } => {
      const cleanedName = input.name.trim();
      if (!cleanedName) {
        return { ok: false, error: "Staff name is required." };
      }
      const existingList = state.homeStaff || [];
      const existingActive = existingList.find(
        (s) =>
          !s.deletedAt &&
          normalizeText(s.name) === normalizeText(cleanedName) &&
          s.category === input.category
      );
      if (existingActive) {
        return { ok: true, staff: existingActive, duplicate: true };
      }

      const cleanPhone = (input.phone || "").replace(/[^\d]/g, "");
      const created: StaffMember = {
        id: `staff-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanedName,
        category: input.category,
        phone: cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone || undefined,
        salaryAmount:
          typeof input.salaryAmount === "number" &&
          Number.isFinite(input.salaryAmount) &&
          input.salaryAmount >= 0
            ? Math.round(input.salaryAmount)
            : 0,
        salaryFrequency: input.salaryFrequency || "monthly",
        joiningDate: input.joiningDate || undefined,
        active: true,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => {
        const list = prev.homeStaff || [];
        const dup = list.find(
          (s) =>
            !s.deletedAt &&
            normalizeText(s.name) === normalizeText(cleanedName) &&
            s.category === input.category
        );
        if (dup) return prev;
        return {
          ...prev,
          homeStaff: [created, ...list],
          lastUpdated: new Date().toISOString(),
        };
      });
      incrementUserAction();
      return { ok: true, staff: created, duplicate: false };
    },
    [state.homeStaff]
  );

  const updateHomeStaff = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          StaffMember,
          "name" | "category" | "phone" | "salaryAmount" | "salaryFrequency" | "joiningDate" | "active"
        >
      >
    ) => {
      setState((prev) => ({
        ...prev,
        homeStaff: (prev.homeStaff || []).map((s) => {
          if (s.id !== id) return s;
          const cleanPhone =
            patch.phone !== undefined
              ? (() => {
                  const digits = patch.phone.replace(/[^\d]/g, "");
                  return digits.length === 10 ? `91${digits}` : digits || undefined;
                })()
              : s.phone;
          return {
            ...s,
            ...patch,
            name: patch.name !== undefined ? patch.name.trim() || s.name : s.name,
            phone: cleanPhone,
            salaryAmount:
              patch.salaryAmount !== undefined
                ? Math.max(0, Math.round(Number(patch.salaryAmount) || 0))
                : s.salaryAmount,
          };
        }),
        lastUpdated: new Date().toISOString(),
      }));
    },
    []
  );

  const toggleHomeStaffActive = useCallback((id: string, active: boolean) => {
    setState((prev) => ({
      ...prev,
      homeStaff: (prev.homeStaff || []).map((s) =>
        s.id === id ? { ...s, active } : s
      ),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  /** Soft-removes staff member from active lists while retaining all attendance & salary history. */
  const deleteHomeStaff = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      homeStaff: (prev.homeStaff || []).map((s) =>
        s.id === id
          ? { ...s, active: false, deletedAt: new Date().toISOString() }
          : s
      ),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const recordStaffAttendance = useCallback(
    (entry: {
      staffId?: string;
      staffName: string;
      date: string;
      status: AttendanceStatus;
      note?: string;
      allowOverwrite?: boolean;
    }): { ok: true; updatedExisting: boolean } | { ok: false; duplicate?: boolean; error?: string } => {
      if (!entry.staffName.trim() || !entry.date) {
        return { ok: false, error: "Staff name and date are required." };
      }
      const preview = upsertStaffAttendanceLog(state.maidAttendance, {
        staffId: entry.staffId,
        maidName: entry.staffName.trim(),
        date: entry.date,
        status: entry.status,
        note: entry.note,
        allowOverwrite: entry.allowOverwrite,
      });
      if (!preview.ok) {
        return { ok: false, duplicate: true };
      }
      setState((prev) => {
        const res = upsertStaffAttendanceLog(prev.maidAttendance, {
          staffId: entry.staffId,
          maidName: entry.staffName.trim(),
          date: entry.date,
          status: entry.status,
          note: entry.note,
          allowOverwrite: entry.allowOverwrite,
        });
        if (!res.ok) return prev;
        return {
          ...prev,
          maidAttendance: res.logs,
          lastUpdated: new Date().toISOString(),
        };
      });
      incrementUserAction();
      return { ok: true, updatedExisting: preview.updatedExisting };
    },
    [state.maidAttendance]
  );

  const updateChatMessage = useCallback(
    (id: string, patch: Partial<ChatMessage>) => {
      setState((prev) => ({
        ...prev,
        chat: prev.chat.map((m) => (m.id === id ? { ...m, ...patch } : m)),
        lastUpdated: new Date().toISOString(),
      }));
    },
    []
  );

  const addVendor = useCallback((vendor: Omit<VendorContact, "id">): VendorContact => {
    const cleanPhone = (vendor.phone || "").replace(/[^\d]/g, "");
    const created: VendorContact = {
      id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: vendor.name.trim(),
      phone: cleanPhone
        ? cleanPhone.length === 10
          ? `91${cleanPhone}`
          : cleanPhone
        : undefined,
      note: vendor.note?.trim() || undefined,
      upiId: vendor.upiId?.trim() || undefined,
      archived: false,
      createdAt: new Date().toISOString(),
    };
    vendorsRef.current = [created, ...vendorsRef.current];
    setState((prev) => ({
      ...prev,
      vendors: [created, ...prev.vendors],
      lastUpdated: new Date().toISOString(),
    }));
    incrementUserAction();
    return created;
  }, []);

  const updateVendorPhone = useCallback((id: string, phone: string) => {
    const clean = phone.replace(/[^\d]/g, "");
    const normalized = clean ? (clean.length === 10 ? `91${clean}` : clean) : undefined;
    vendorsRef.current = vendorsRef.current.map((v) =>
      v.id === id ? { ...v, phone: normalized } : v
    );
    setState((prev) => ({
      ...prev,
      vendors: prev.vendors.map((v) =>
        v.id === id ? { ...v, phone: normalized } : v
      ),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const updateVendor = useCallback(
    (
      id: string,
      patch: Partial<Pick<VendorContact, "name" | "phone" | "note" | "upiId">>
    ) => {
      const existing = vendorsRef.current.find((v) => v.id === id);
      if (!existing) return;
      const oldName = existing.name;
      const newName = patch.name?.trim() || oldName;
      const cleanPhone =
        patch.phone !== undefined
          ? (() => {
              const digits = patch.phone.replace(/[^\d]/g, "");
              if (!digits) return undefined;
              return digits.length === 10 ? `91${digits}` : digits;
            })()
          : existing.phone;
      const nextNote =
        patch.note !== undefined ? patch.note.trim() || undefined : existing.note;
      const nextUpi =
        patch.upiId !== undefined ? patch.upiId.trim() || undefined : existing.upiId;

      vendorsRef.current = vendorsRef.current.map((v) =>
        v.id === id
          ? { ...v, name: newName, phone: cleanPhone, note: nextNote, upiId: nextUpi }
          : v
      );
      if (newName !== oldName) {
        expenseController.syncVendorRename(id, oldName, newName);
      }

      setState((prev) => {
        const target = prev.vendors.find((v) => v.id === id);
        if (!target) return prev;
        return {
          ...prev,
          vendors: prev.vendors.map((v) =>
            v.id === id
              ? { ...v, name: newName, phone: cleanPhone, note: nextNote, upiId: nextUpi }
              : v
          ),
          // Keep vendorName snapshot synced (and backfill vendorId for legacy name-matched entries)
          expenses: applyVendorRenameToExpenses(
            prev.expenses,
            id,
            target.name,
            newName
          ),
          lastUpdated: new Date().toISOString(),
        };
      });
    },
    [expenseController]
  );

  const archiveVendor = useCallback((id: string, archived: boolean) => {
    const archivedAt = archived ? new Date().toISOString() : undefined;
    vendorsRef.current = vendorsRef.current.map((v) =>
      v.id === id ? { ...v, archived, archivedAt } : v
    );
    setState((prev) => ({
      ...prev,
      vendors: prev.vendors.map((v) =>
        v.id === id ? { ...v, archived, archivedAt } : v
      ),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  /**
   * Safe vendor deletion: refuses permanent delete if ANY historical transactions exist.
   * Users should archive vendors with financial history so ledgers remain intact.
   */
  const deleteVendor = useCallback(
    (id: string): { ok: boolean; reason?: "has_history" | "not_found" } => {
      const target = vendorsRef.current.find((v) => v.id === id);
      if (!target) return { ok: false, reason: "not_found" };
      if (vendorHasFinancialHistory(target, expenseController.getExpenses())) {
        return { ok: false, reason: "has_history" };
      }
      vendorsRef.current = vendorsRef.current.filter((v) => v.id !== id);
      setState((prev) => {
        const t = prev.vendors.find((v) => v.id === id);
        if (!t || vendorHasFinancialHistory(t, prev.expenses)) return prev;
        return {
          ...prev,
          vendors: prev.vendors.filter((v) => v.id !== id),
          lastUpdated: new Date().toISOString(),
        };
      });
      return { ok: true };
    },
    [expenseController]
  );

  const updateMealReminder = useCallback(
    (slot: MealSlotKey, patch: Partial<MealReminderSetting>) => {
      setState((prev) => ({
        ...prev,
        mealReminders: {
          ...prev.mealReminders,
          [slot]: { ...prev.mealReminders[slot], ...patch },
        },
        lastUpdated: new Date().toISOString(),
      }));
    },
    []
  );

  const postMealReminderCard = useCallback((slot: MealSlotKey, dedupeKey?: string) => {
    setState((prev) => {
      if (dedupeKey && prev.lastPostedReminderKeys[dedupeKey]) {
        return prev;
      }

      const setting = prev.mealReminders[slot];
      const [hh] = (setting?.time || "08:00").split(":").map(Number);
      const isNightBefore =
        (slot === "breakfast" || slot === "tiffin") && hh >= 18 && hh <= 23;
      const dayIndex = isNightBefore ? 1 : 0;
      const foodType = resolvePrimaryFoodType(prev.profile.dietary);
      const picks = getRasoiPicks({
        mealTime: slot,
        dayIndex,
        foodType,
        dietaryMode: "regular",
      });
      const names = picks.map((p) => p.name).join(", ");
      const slotLabel =
        slot === "breakfast"
          ? "Morning Breakfast"
          : slot === "tiffin"
          ? "Tiffin Box"
          : slot === "lunch"
          ? "Lunch Thali"
          : slot === "snacks"
          ? "Evening Chai Snacks"
          : slot === "dinner"
          ? "Dinner"
          : "Dessert";
      const timingPrefix = isNightBefore ? "For tomorrow morning, " : "For today, ";
      const spokenLine = `${timingPrefix}here are 3 ${slotLabel} ideas: ${names}.`;

      notifyAndNavigateToChat(`Sangini ${slotLabel}`, spokenLine);

      if (prev.profile.autoSpeak) {
        speakText(spokenLine, prev.profile.language, {
          rate: prev.profile.voiceRate,
          voiceName: prev.profile.preferredVoiceName,
        });
      }

      const cardMsg: ChatMessage = {
        id: `msg-rem-${slot}-${Date.now()}`,
        sender: "sangini",
        kind: "meal_reminder_card",
        text: spokenLine,
        timestamp: new Date().toISOString(),
        mealReminder: {
          mealTime: slot,
          forTomorrow: isNightBefore,
          dayIndex,
        },
      };

      const scheduledCheckIn: PendingMealCheckIn = {
        id: `chk-${slot}-${Date.now()}`,
        mealTime: slot,
        dueAt: Date.now() + 30 * 60 * 1000, // +30 minutes later
        suggestedDishes: picks.map((p) => p.name),
      };

      return {
        ...prev,
        chat: [...prev.chat, cardMsg],
        pendingMealCheckIns: [
          ...(prev.pendingMealCheckIns || []),
          scheduledCheckIn,
        ],
        lastPostedReminderKeys: dedupeKey
          ? { ...prev.lastPostedReminderKeys, [dedupeKey]: "1" }
          : prev.lastPostedReminderKeys,
        lastUpdated: new Date().toISOString(),
      };
    });
  }, []);

  const clearChat = useCallback(() => {
    setState((prev) => ({
      ...prev,
      chat: [],
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const splitExpense = useCallback(
    (
      expenseId: string,
      splits: { vendorName: string; category: ExpenseCategory; amount: number }[]
    ) => {
      expenseController.splitExpense(expenseId, splits);
    },
    [expenseController]
  );

  const addHunarOrder = useCallback((order: Omit<HunarOrder, "id">) => {
    setState((prev) => ({
      ...prev,
      hunarOrders: [{ ...order, id: `ord-${Date.now()}` }, ...prev.hunarOrders],
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const toggleHunarOrderPaid = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      hunarOrders: prev.hunarOrders.map((o) =>
        o.id === id
          ? { ...o, paymentStatus: o.paymentStatus === "paid" ? "unpaid" : "paid" }
          : o
      ),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const deleteHunarOrder = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      hunarOrders: prev.hunarOrders.filter((o) => o.id !== id),
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const addExpense = useCallback(
    (entry: AddExpenseInput): ExpenseEntry => expenseController.addExpense(entry),
    [expenseController]
  );

  const updateExpense = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          ExpenseEntry,
          | "title"
          | "amount"
          | "amountPaise"
          | "type"
          | "category"
          | "vendorId"
          | "vendorName"
          | "adjustmentDirection"
          | "adjustmentReason"
          | "date"
          | "note"
        >
      >
    ) => {
      expenseController.updateExpense(id, patch);
    },
    [expenseController]
  );

  const deleteExpense = useCallback(
    (id: string) => {
      expenseController.deleteExpense(id);
    },
    [expenseController]
  );

  const addChatMessage = useCallback(
    (msg: Omit<ChatMessage, "id" | "timestamp">): ChatMessage => {
      const created: ChatMessage = {
        ...msg,
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      setState((prev) => {
        if (msg.sender === "sangini" && prev.profile.autoSpeak) {
          speakText(msg.text, prev.profile.language, {
            rate: prev.profile.voiceRate,
            voiceName: prev.profile.preferredVoiceName,
          });
        }
        return {
          ...prev,
          chat: [...prev.chat, created],
          lastUpdated: new Date().toISOString(),
        };
      });
      return created;
    },
    []
  );

  const addHunarPost = useCallback(
    (post: Omit<HunarPost, "id" | "createdAt" | "expiresAt" | "likes">): HunarPost => {
      const now = Date.now();
      const created: HunarPost = {
        ...post,
        id: `hunar-${now}`,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 24 * 3600 * 1000).toISOString(),
        likes: 1,
      };
      setState((prev) => ({
        ...prev,
        hunarPosts: [created, ...prev.hunarPosts],
        rewards: {
          ...prev.rewards,
          coins: prev.rewards.coins + 15,
        },
        lastUpdated: new Date(now).toISOString(),
      }));
      return created;
    },
    []
  );

  const repostHunar = useCallback((id: string): HunarPost | null => {
    let updated: HunarPost | null = null;
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      hunarPosts: prev.hunarPosts.map((p) => {
        if (p.id !== id) return p;
        updated = {
          ...p,
          createdAt: new Date(now).toISOString(),
          expiresAt: new Date(now + 24 * 3600 * 1000).toISOString(),
        };
        return updated;
      }),
      lastUpdated: new Date(now).toISOString(),
    }));
    return updated;
  }, []);

  const likeHunar = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      hunarPosts: prev.hunarPosts.map((p) => (p.id === id ? { ...p, likes: p.likes + 1 } : p)),
    }));
  }, []);

  const addCoins = useCallback((amount: number) => {
    setState((prev) => ({
      ...prev,
      rewards: {
        ...prev.rewards,
        coins: prev.rewards.coins + amount,
      },
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const unlockBadge = useCallback((badge: string) => {
    setState((prev) => {
      if (prev.rewards.unlockedBadges.includes(badge)) return prev;
      return {
        ...prev,
        rewards: {
          ...prev.rewards,
          unlockedBadges: [...prev.rewards.unlockedBadges, badge],
        },
        lastUpdated: new Date().toISOString(),
      };
    });
  }, []);

  const redeemReward = useCallback((rewardId: string, cost: number): boolean => {
    let ok = false;
    setState((prev) => {
      if (prev.rewards.redeemedIds.includes(rewardId) || prev.rewards.coins < cost) {
        return prev;
      }
      ok = true;
      return {
        ...prev,
        rewards: {
          ...prev.rewards,
          coins: prev.rewards.coins - cost,
          redeemedIds: [...prev.rewards.redeemedIds, rewardId],
        },
        lastUpdated: new Date().toISOString(),
      };
    });
    return ok;
  }, []);

  const startOrganizerBackgroundJob = useCallback(
    async (input: {
      dataUrl: string;
      base64: string;
      mimeType: string;
      fallbackSpace: string;
      fallbackItems: string[];
      fallbackSteps: string[];
      fallbackProducts: { title: string; price: number; reason?: string }[];
      fallbackAfterSvg: string;
    }) => {
      // Do NOT permit server-backed AI actions while offline
      if (
        authSnapshotRef.current.phase === "offline_existing_session" ||
        (typeof navigator !== "undefined" && !navigator.onLine)
      ) {
        return;
      }
      setOrganizerProcessing(true);
      const jobCtx = storageContextRef.current;
      const jobEpoch = scopeEpochRef.current;
      const vipActive = await fetchVipStatus();
      if (jobEpoch !== scopeEpochRef.current) {
        setOrganizerProcessing(false);
        return;
      }
      const lang = state.profile.language;

      const finishAndNotify = (item: OrganizerHistoryItem, is429?: boolean) => {
        setOrganizerProcessing(false);
        if (jobEpoch !== scopeEpochRef.current) {
          return;
        }
        if (is429) {
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("sangini-organizer-limit"));
          }
          return;
        }
        saveOrganizerHistoryItem(jobCtx, item);

        setState((prev) => {
          const readySpeech =
            prev.profile.language === "gu" || prev.profile.language === "gujlish"
              ? "તમારો After ફોટો તૈયાર થઈ ગયો છે!"
              : prev.profile.language === "hi" || prev.profile.language === "hinglish"
              ? "आपका After फ़ोटो तैयार हो गया है!"
              : "Your organized After photo is ready!";
          const chatText = `${readySpeech} ${item.detectedSpace} makeover complete. +25 Organizer Coins Earned.`;
          const msg: ChatMessage = {
            id: `msg-org-${Date.now()}`,
            sender: "sangini",
            kind: "organizer_result",
            text: chatText,
            timestamp: new Date().toISOString(),
            organizerResult: {
              detectedSpace: item.detectedSpace,
              beforeThumb: item.beforeImage,
              afterThumb: item.afterImage,
              steps: item.steps.slice(0, 3),
              coinsEarned: 25,
              isRealAi: item.isRealAi,
            },
          };

          if (prev.profile.autoSpeak) {
            speakText(readySpeech, prev.profile.language, {
              rate: prev.profile.voiceRate,
              voiceName: prev.profile.preferredVoiceName,
            });
          }

          notifyAndNavigateToChat(
            `Sangini: ${item.detectedSpace}`,
            `Your organized After photo for ${item.detectedSpace} is ready! Tap to view.`
          );

          const nextBadges = prev.rewards.unlockedBadges.includes("Super Organizer")
            ? prev.rewards.unlockedBadges
            : [...prev.rewards.unlockedBadges, "Super Organizer"];

          return {
            ...prev,
            chat: [...prev.chat, msg],
            rewards: {
              ...prev.rewards,
              coins: prev.rewards.coins + 25,
              unlockedBadges: nextBadges,
            },
            lastUpdated: new Date().toISOString(),
          };
        });

        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("sangini-organizer-done", { detail: item })
          );
        }
      };

      try {
        const res = await fetch("/api/organize", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            imageBase64: input.base64,
            mimeType: input.mimeType,
            language: lang,
          }),
        });

        if (res.status === 429) {
          if (jobEpoch !== scopeEpochRef.current) {
            setOrganizerProcessing(false);
            return;
          }
          if (!vipActive) {
            markDailyLimitReached(jobCtx);
          }
          finishAndNotify(
            {
              id: `org-${Date.now()}`,
              createdAt: new Date().toISOString(),
              beforeImage: input.dataUrl,
              afterImage: input.fallbackAfterSvg,
              detectedSpace: input.fallbackSpace,
              detectedItems: input.fallbackItems,
              steps: input.fallbackSteps,
              suggestedProducts: input.fallbackProducts,
              isRealAi: false,
              imageSource: "none",
            },
            true
          );
          return;
        }

        const data = await res.json().catch(() => null);
        if (
          res.ok &&
          data &&
          data.fallback === false &&
          Array.isArray(data.steps) &&
          data.steps.length > 0
        ) {
          if (jobEpoch !== scopeEpochRef.current) {
            setOrganizerProcessing(false);
            return;
          }
          if (!vipActive) {
            incrementDailyOrganizerUsage(jobCtx);
          }
          const cleanDataUrl =
            typeof data.organizedImageDataUrl === "string" &&
            data.organizedImageDataUrl.startsWith("data:image/")
              ? data.organizedImageDataUrl
              : typeof data.organizedImageBase64 === "string" &&
                data.organizedImageBase64.trim().length > 0
              ? `data:${
                  typeof data.organizedImageMimeType === "string" &&
                  data.organizedImageMimeType.startsWith("image/")
                    ? data.organizedImageMimeType
                    : "image/jpeg"
                };base64,${data.organizedImageBase64
                  .replace(/^data:image\/[^;]+;base64,/i, "")
                  .trim()}`
              : input.fallbackAfterSvg;

          const products =
            Array.isArray(data.suggestedProducts) &&
            data.suggestedProducts.length > 0
              ? data.suggestedProducts.slice(0, 2)
              : input.fallbackProducts;

          const historyItem: OrganizerHistoryItem = {
            id: `org-${Date.now()}`,
            createdAt: new Date().toISOString(),
            beforeImage: input.dataUrl,
            afterImage: cleanDataUrl,
            detectedSpace: data.detectedSpace || input.fallbackSpace,
            detectedItems: Array.isArray(data.detectedItems)
              ? data.detectedItems
              : input.fallbackItems,
            steps: data.steps.slice(0, 3),
            suggestedProducts: products,
            isRealAi: true,
            imageSource: data.imageSource || "pollinations-flux",
          };

          if (jobEpoch !== scopeEpochRef.current) {
            setOrganizerProcessing(false);
            return;
          }
          saveTodayOrganizerScan(jobCtx, {
            id: historyItem.id,
            createdAt: historyItem.createdAt,
            photoDataUrl: input.dataUrl,
            detectedSpace: historyItem.detectedSpace,
            detectedItems: historyItem.detectedItems,
            steps: historyItem.steps,
            suggestedProducts: historyItem.suggestedProducts,
          });

          finishAndNotify(historyItem);
          return;
        }
      } catch {
        // Fallback below
      }

      finishAndNotify({
        id: `org-${Date.now()}`,
        createdAt: new Date().toISOString(),
        beforeImage: input.dataUrl,
        afterImage: input.fallbackAfterSvg,
        detectedSpace: input.fallbackSpace,
        detectedItems: input.fallbackItems,
        steps: input.fallbackSteps,
        suggestedProducts: input.fallbackProducts,
        isRealAi: false,
        imageSource: "sample",
      });
    },
    [state.profile.language]
  );

  /**
   * Reset ONLY Demo Mode data. Strictly rejects execution in Normal mode
   * so personal household records can never be wiped by Reset Demo Data.
   */
  const resetDemoData = useCallback((): boolean => {
    if (storageContextRef.current.kind !== "demo") {
      return false;
    }
    scopeEpochRef.current += 1;
    const cleared = clearDemoContextOnly(DEMO_STORAGE_CONTEXT);
    if (!cleared) {
      return false;
    }
    const fresh: SanginiStoreState = { ...createSeedState(), isDemoMode: true };
    const wrRes = writeScopedItemStrict(
      "mainState",
      DEMO_STORAGE_CONTEXT,
      JSON.stringify(fresh)
    );
    if (!wrRes.ok) {
      return false;
    }
    expenseController.replaceExpenses(fresh.expenses);
    vendorsRef.current = fresh.vendors;
    setState(fresh);
    setIsLocked(false);
    return true;
  }, []);

  const enterDemoMode = useCallback(() => {
    executeEnterDemoMode(transitionDeps);
  }, [transitionDeps]);

  const exitDemoMode = useCallback(() => {
    const restoreCtx: StorageOperationContext =
      activeAccountContextRef.current ?? UNAUTH_LOCAL_STORAGE_CONTEXT;
    void executeExitDemoMode(transitionDeps, restoreCtx);
  }, [transitionDeps]);

  const logoutAndLockWorkspace = useCallback(async (): Promise<LogoutFlowResult> => {
    setLogoutError(null);
    const res = await executeAuthenticatedLogout({
      lockWorkspaceImmediately: () => {
        activeAccountContextRef.current = null;
        authSnapshotRef.current = { phase: "checking" };
        executeLockAndClearWorkspace(transitionDeps);
        setAuthSnapshot({ phase: "checking" });
      },
      onSuccess: () => {
        // Re-validate online so the app cleanly exits the checking screen (or fails closed
        // if the server unexpectedly still reports a session or is unreachable).
        void bootstrapAuthAndWorkspace({ allowOfflineExisting: false });
      },
    });
    if (!res.ok) {
      // Stay locked and display honest retry error — do NOT reveal previous household data!
      setLogoutError(res.error);
      authSnapshotRef.current = { phase: "session_error", error: `logout_${res.error}` };
      setAuthSnapshot({ phase: "session_error", error: `logout_${res.error}` });
    }
    return res;
  }, [bootstrapAuthAndWorkspace, transitionDeps]);

  const retryAuthBootstrap = useCallback(async () => {
    await bootstrapAuthAndWorkspace({ allowOfflineExisting: false });
  }, [bootstrapAuthAndWorkspace]);

  const updateGuidance = useCallback((patch: Partial<GuidanceState>) => {
    setState((prev) => {
      const current: GuidanceState = prev.guidance || {
        onboardingStep: "done",
        tourCompleted: false,
        tourSkipped: false,
        tourStep: 0,
        seenSections: {},
        dismissedTips: [],
      };
      return {
        ...prev,
        guidance: {
          ...current,
          ...patch,
          seenSections: patch.seenSections
            ? { ...current.seenSections, ...patch.seenSections }
            : current.seenSections,
          dismissedTips: patch.dismissedTips
            ? patch.dismissedTips
            : current.dismissedTips,
        },
        lastUpdated: new Date().toISOString(),
      };
    });
  }, []);

  const replayGuidance = useCallback(() => {
    setState((prev) => ({
      ...prev,
      guidance: {
        onboardingStep: "done",
        tourCompleted: false,
        tourSkipped: false,
        tourStep: 0,
        seenSections: {},
        dismissedTips: [],
      },
      lastUpdated: new Date().toISOString(),
    }));
  }, []);

  const unlockApp = useCallback(
    (pin: string): boolean => {
      if (pin === state.profile.pinCode) {
        setIsLocked(false);
        return true;
      }
      return false;
    },
    [state.profile.pinCode]
  );

  const lockApp = useCallback(() => {
    if (state.profile.pinEnabled) {
      setIsLocked(true);
    }
  }, [state.profile.pinEnabled]);

  // Central monthly spending calculation (vendor_payment NEVER double-counts as monthly spending!)
  const { monthlyTotal, todayTotal, categoryTotals } =
    calculateMonthlySpendingSummary(state.expenses);

  // Skip household bootstrap entirely on /auth and /offline routes
  const authPhase = authSnapshot.phase;
  const authEmail =
    authSnapshot.phase === "authenticated_ready" ||
    authSnapshot.phase === "offline_existing_session"
      ? authSnapshot.email ?? null
      : null;
  const authError =
    authSnapshot.phase === "session_error"
      ? authSnapshot.error
      : authSnapshot.phase === "authenticated_blocked"
      ? authSnapshot.reason
      : null;

  // Send unauthenticated non-Demo visitors on household routes back to Welcome / Google Sign-In
  const shouldRedirectToWelcome =
    !isAuthExemptRoute &&
    !isDemoMode &&
    hydrated &&
    authPhase === "unauthenticated" &&
    Boolean(currentPathname && isHouseholdRoute(currentPathname));

  useEffect(() => {
    if (shouldRedirectToWelcome && typeof window !== "undefined") {
      window.location.replace("/");
    }
  }, [shouldRedirectToWelcome]);

  if (shouldRedirectToWelcome) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen items-center justify-center bg-[#EFEAE2] px-4 py-8"
      >
        <div className="w-full max-w-[320px] rounded-2xl bg-white p-5 text-center shadow-sm">
          <p className="font-heading text-base text-[#075E54]">Sangini</p>
          <p className="mt-1.5 text-xs text-[#424D4A]">
            સાઇન-ઇન સ્ક્રીન પર લઈ જઈ રહ્યા છીએ...
          </p>
          <a
            href="/"
            className="mt-3 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#075E54] px-4 text-xs font-semibold text-white"
          >
            Google થી સાઇન-ઇન કરો
          </a>
        </div>
      </div>
    );
  }

  if (!isAuthExemptRoute && (authPhase === "authenticated_blocked" || authPhase === "session_error")) {
    return (
      <div
        role="alert"
        className="flex min-h-screen items-center justify-center bg-[#EFEAE2] px-4 py-8"
      >
        <div className="w-full max-w-[360px] rounded-2xl border border-[#075E54]/20 bg-white p-5 text-center shadow-lg">
          <h1 className="font-heading text-lg text-[#075E54]">
            {authPhase === "authenticated_blocked"
              ? "Account Setup / Access Gate"
              : "Session Verification Required"}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#424D4A]">
            {logoutError
              ? "Logout could not be confirmed by the server. Your workspace remains locked for safety."
              : authPhase === "authenticated_blocked"
              ? "Your authenticated account cannot open household features yet. Complete setup on the account screen."
              : "Sangini could not verify your session online. Local household data remains safely untouched on this device."}
          </p>
          {authError && (
            <p className="mt-2 rounded-lg bg-[#FFF4E5] px-2.5 py-1.5 font-mono text-[10px] text-[#663500]">
              {authError}
            </p>
          )}
          <div className="mt-4 flex flex-col gap-2">
            {logoutError ? (
              <button
                type="button"
                onClick={() => void logoutAndLockWorkspace()}
                className="min-h-[44px] w-full rounded-xl bg-[#075E54] px-4 text-xs font-semibold text-white"
              >
                Retry Logout
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void retryAuthBootstrap()}
                className="min-h-[44px] w-full rounded-xl bg-[#075E54] px-4 text-xs font-semibold text-white"
              >
                Retry Session Check
              </button>
            )}
            <a
              href="/auth"
              className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#075E54]/30 bg-white px-4 text-xs font-semibold text-[#075E54]"
            >
              Go to Account Screen
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthExemptRoute && storageBlocked) {
    return (
      <div
        role="alert"
        className="flex min-h-screen items-center justify-center bg-[#EFEAE2] px-4 py-8"
      >
        <div className="w-full max-w-[360px] rounded-2xl border border-[#FE932C]/40 bg-white p-5 text-center shadow-lg">
          <h1 className="font-heading text-lg text-[#075E54]">
            Storage Safety Pause
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#424D4A]">
            Sangini paused loading to protect your saved household data because
            local storage migration did not complete ({storageBlocked.status}).
            All original records and backups remain untouched.
          </p>
          <p className="mt-2 rounded-lg bg-[#FFF4E5] px-2.5 py-1.5 font-mono text-[10px] text-[#663500]">
            {storageBlocked.error}
          </p>
          <button
            type="button"
            onClick={() => void hydrateFromStorage()}
            className="mt-4 min-h-[44px] w-full rounded-xl bg-[#075E54] px-4 text-xs font-semibold text-white"
          >
            Retry Safe Migration
          </button>
        </div>
      </div>
    );
  }

  // Do NOT render a usable dashboard until auth check, Web Lock safety & hydration complete
  if (!isAuthExemptRoute && (authPhase === "checking" || !hydrated)) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen items-center justify-center bg-[#EFEAE2] px-4 py-8"
      >
        <div className="w-full max-w-[320px] rounded-2xl bg-white p-5 text-center shadow-sm">
          <p className="font-heading text-base text-[#075E54]">Sangini</p>
          <p className="mt-1.5 text-xs text-[#424D4A]">
            {authPhase === "checking"
              ? "Verifying your session..."
              : "Checking local storage safety..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <SanginiContext.Provider
      value={{
        state,
        hydrated,
        isLocked,
        unlockApp,
        lockApp,
        updateProfile,
        completeOnboarding,
        toggleDietary,
        toggleWellnessMode,
        updateWellnessCycle,
        addFamilyMember,
        updateFamilyMember,
        deleteFamilyMember,
        askNextMemoryQuestion,
        dismissMemoryQuestion,
        resolveMemoryConfirm,
        postMealCheckInTest,
        checkDueMealCheckIns,
        recordMealHistory,
        resolveMealCheckIn,
        resolveMealReason,
        organizerProcessing,
        startOrganizerBackgroundJob,
        setMaidAttendance,
        addHomeStaff,
        updateHomeStaff,
        toggleHomeStaffActive,
        deleteHomeStaff,
        recordStaffAttendance,
        updateChatMessage,
        addVendor,
        updateVendor,
        updateVendorPhone,
        archiveVendor,
        deleteVendor,
        clearChat,
        updateMealReminder,
        postMealReminderCard,
        splitExpense,
        addHunarOrder,
        toggleHunarOrderPaid,
        deleteHunarOrder,
        addExpense,
        updateExpense,
        deleteExpense,
        addChatMessage,
        addHunarPost,
        repostHunar,
        likeHunar,
        addCoins,
        unlockBadge,
        redeemReward,
        resetDemoData,
        enterDemoMode,
        exitDemoMode,
        updateGuidance,
        replayGuidance,
        storageContext,
        authPhase,
        authEmail,
        authError,
        hydrateFromStorage,
        logoutAndLockWorkspace,
        retryAuthBootstrap,
        isDemoMode,
        monthlyTotal,
        todayTotal,
        categoryTotals,
      }}
    >
      {children}
    </SanginiContext.Provider>
  );
}

export function useSangini() {
  const ctx = useContext(SanginiContext);
  if (!ctx) {
    throw new Error("useSangini must be used inside SanginiProvider");
  }
  return ctx;
}
