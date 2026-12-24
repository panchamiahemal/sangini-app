import type {
  AdjustmentDirection,
  ExpenseCategory,
  ExpenseConfirmPayload,
  ExpenseEntry,
  LanguageCode,
  RewardState,
  TransactionType,
  VendorContact,
} from "@/types/sangini";
import {
  buildExpenseConfirmPrompt,
  type ParsedExpenseIntent,
} from "@/lib/expenseIntent";
import {
  formatInrFromPaise,
  paiseToRupees,
  rupeesToPaise,
} from "@/lib/ledger";

export interface ExpenseConfirmTransition {
  text: string;
  expenseConfirm: ExpenseConfirmPayload;
}

function buildChooseVendorPrompt(
  lang: LanguageCode,
  amountFormatted: string
): string {
  if (lang === "gu") {
    return `આ ${amountFormatted} ની એન્ટ્રી કયા વેન્ડર માટે છે?`;
  }
  if (lang === "gujlish") {
    return `Aa ${amountFormatted} ni entry kaya vendor mate che?`;
  }
  return `Which vendor is this ${amountFormatted} entry for?`;
}

function buildOfferAddVendorPrompt(
  lang: LanguageCode,
  queryName: string
): string {
  if (lang === "gu") {
    return `"${queryName}" તમારી વેન્ડર લિસ્ટમાં નથી. નવા વેન્ડર તરીકે ઉમેરું કે ઘર ખર્ચ તરીકે આગળ વધું?`;
  }
  if (lang === "gujlish") {
    return `"${queryName}" tamari vendor list ma nathi. Nava vendor tarike umeru ke ghar kharch tarike aagad vadhu?`;
  }
  return `"${queryName}" is not in your vendor list. Add as a new vendor or continue without a vendor?`;
}

function buildClarifyTypePrompt(
  lang: LanguageCode,
  amountFormatted: string,
  vendorName?: string
): string {
  if (vendorName) {
    if (lang === "gu") {
      return `આ ${amountFormatted} ${vendorName} ને કરેલું પેમેન્ટ છે કે નવો બાકી/ખર્ચ છે?`;
    }
    if (lang === "gujlish") {
      return `Aa ${amountFormatted} ${vendorName} ne karel payment che ke navo baki/kharch che?`;
    }
    return `Is ${amountFormatted} a payment made to ${vendorName} or a new charge/expense?`;
  }
  if (lang === "gu") {
    return `આ ${amountFormatted} કોઈ પેમેન્ટ છે કે નવો ઘર ખર્ચ છે?`;
  }
  if (lang === "gujlish") {
    return `Aa ${amountFormatted} koi payment che ke navo ghar kharch che?`;
  }
  return `Is ${amountFormatted} a payment or a new household expense?`;
}

function buildCancelledPrompt(lang: LanguageCode): string {
  if (lang === "gu") {
    return "રદ કર્યું. કોઈ એન્ટ્રી સેવ થઈ નથી.";
  }
  if (lang === "gujlish") {
    return "Cancel karyu. Koi entry save thai nathi.";
  }
  return "Cancelled. No transaction was saved.";
}

function buildSavedPrompt(
  lang: LanguageCode,
  amountFormatted: string,
  who: string
): string {
  if (lang === "gu") {
    return `સેવ થઈ ગયું: ${amountFormatted} (${who}).`;
  }
  if (lang === "gujlish") {
    return `Saved! ${amountFormatted} (${who}) entry complete.`;
  }
  return `Saved ${amountFormatted} (${who}).`;
}

/**
 * Step 1: Create initial confirmation payload from parsed conversational intent.
 * Strict resolution order:
 *  1) Resolve vendor identity first (`choose_vendor` / `offer_add_vendor`), preserving `ambiguousType`.
 *  2) If vendor is already resolved (single or none) and `ambiguousType === true`, ask `clarify_type`.
 *  3) Only when both vendor identity and type are resolved, show final `confirm` preview.
 */
export function createInitialExpenseConfirm(
  intent: ParsedExpenseIntent,
  lang: LanguageCode,
  clientRequestId: string,
  source: "voice" | "manual" | "chip"
): ExpenseConfirmTransition {
  const amountFormatted = formatInrFromPaise(intent.amountPaise);
  const ambiguous = intent.ambiguousType === true;

  if (intent.vendorMatch.kind === "multiple") {
    return {
      text: buildChooseVendorPrompt(lang, amountFormatted),
      expenseConfirm: {
        clientRequestId,
        step: "choose_vendor",
        type: intent.type,
        ambiguousType: ambiguous,
        amountPaise: intent.amountPaise,
        title: intent.title,
        dateIso: intent.dateIso,
        candidateVendors: intent.vendorMatch.candidates.map((v) => ({
          id: v.id,
          name: v.name,
        })),
        source,
      },
    };
  }

  if (intent.vendorMatch.kind === "unmatched_name") {
    const qName = intent.vendorMatch.queryName;
    return {
      text: buildOfferAddVendorPrompt(lang, qName),
      expenseConfirm: {
        clientRequestId,
        step: "offer_add_vendor",
        type: intent.type,
        ambiguousType: ambiguous,
        amountPaise: intent.amountPaise,
        title: intent.title,
        dateIso: intent.dateIso,
        vendorQuery: qName,
        source,
      },
    };
  }

  const matchedVendor =
    intent.vendorMatch.kind === "single" ? intent.vendorMatch.vendor : undefined;

  if (ambiguous) {
    return {
      text: buildClarifyTypePrompt(lang, amountFormatted, matchedVendor?.name),
      expenseConfirm: {
        clientRequestId,
        step: "clarify_type",
        type: intent.type,
        ambiguousType: true,
        amountPaise: intent.amountPaise,
        title: intent.title,
        dateIso: intent.dateIso,
        vendorId: matchedVendor?.id,
        vendorName: matchedVendor?.name,
        source,
      },
    };
  }

  return {
    text: buildExpenseConfirmPrompt(lang, {
      type: intent.type,
      amountFormatted,
      vendorName: matchedVendor?.name,
      title: intent.title,
    }),
    expenseConfirm: {
      clientRequestId,
      step: "confirm",
      type: intent.type,
      ambiguousType: false,
      amountPaise: intent.amountPaise,
      title: intent.title,
      dateIso: intent.dateIso,
      vendorId: matchedVendor?.id,
      vendorName: matchedVendor?.name,
      source,
    },
  };
}

/**
 * Step 2: Resolve vendor selection (choosing existing vendor, adding new vendor, or continuing without vendor).
 * - If a vendor is selected OR newly added AND `ec.ambiguousType === true`, ALWAYS routes to `clarify_type`.
 *   Selecting or adding a vendor must NEVER skip type clarification!
 * - If user explicitly chooses to continue without a vendor (`vendor === null`),
 *   type becomes unambiguous household `"expense"` (no vendorless `vendor_payment`), routing to final `confirm`.
 */
export function resolveExpenseVendorChoice(
  ec: ExpenseConfirmPayload,
  lang: LanguageCode,
  vendor: { id: string; name: string } | null
): ExpenseConfirmTransition {
  const amountFormatted = formatInrFromPaise(ec.amountPaise);

  if (vendor) {
    if (ec.ambiguousType === true) {
      return {
        text: buildClarifyTypePrompt(lang, amountFormatted, vendor.name),
        expenseConfirm: {
          ...ec,
          vendorId: vendor.id,
          vendorName: vendor.name,
          step: "clarify_type",
          ambiguousType: true,
          resolved: false,
        },
      };
    }

    const resolvedType: TransactionType =
      ec.type === "expense" ? "vendor_charge" : ec.type;
    return {
      text: buildExpenseConfirmPrompt(lang, {
        type: resolvedType,
        amountFormatted,
        vendorName: vendor.name,
        title: ec.title,
      }),
      expenseConfirm: {
        ...ec,
        type: resolvedType,
        vendorId: vendor.id,
        vendorName: vendor.name,
        step: "confirm",
        ambiguousType: false,
        resolved: false,
      },
    };
  }

  // User explicitly chose "Save without Vendor" / "No, Save Expense Only"
  return {
    text: buildExpenseConfirmPrompt(lang, {
      type: "expense",
      amountFormatted,
      title: ec.title,
    }),
    expenseConfirm: {
      ...ec,
      type: "expense",
      vendorId: undefined,
      vendorName: undefined,
      step: "confirm",
      ambiguousType: false,
      resolved: false,
    },
  };
}

/**
 * Step 3: Resolve ambiguous transaction type (`payment` vs `charge_or_expense`).
 * Always transitions to final `confirm` preview — never saves directly.
 */
export function resolveExpenseTypeChoice(
  ec: ExpenseConfirmPayload,
  lang: LanguageCode,
  choice: "payment" | "charge_or_expense"
): ExpenseConfirmTransition {
  const amountFormatted = formatInrFromPaise(ec.amountPaise);
  const chosenType: TransactionType =
    choice === "payment"
      ? ec.vendorId
        ? "vendor_payment"
        : "expense"
      : ec.vendorId
      ? "vendor_charge"
      : "expense";

  return {
    text: buildExpenseConfirmPrompt(lang, {
      type: chosenType,
      amountFormatted,
      vendorName: ec.vendorName,
      title: ec.title,
    }),
    expenseConfirm: {
      ...ec,
      type: chosenType,
      ambiguousType: false,
      step: "confirm",
      resolved: false,
    },
  };
}

/** Cancel at ANY step without saving any transaction. */
export function cancelExpenseConfirm(
  ec: ExpenseConfirmPayload,
  lang: LanguageCode
): ExpenseConfirmTransition {
  return {
    text: buildCancelledPrompt(lang),
    expenseConfirm: {
      ...ec,
      step: "cancelled",
      resolved: true,
    },
  };
}

/** Mark confirmation done strictly after a persisted expense entry is returned. */
export function completeExpenseConfirm(
  ec: ExpenseConfirmPayload,
  lang: LanguageCode,
  savedEntryId: string
): ExpenseConfirmTransition {
  const amountFormatted = formatInrFromPaise(ec.amountPaise);
  const who = ec.vendorName || ec.title;
  return {
    text: buildSavedPrompt(lang, amountFormatted, who),
    expenseConfirm: {
      ...ec,
      step: "done",
      savedEntryId,
      resolved: true,
    },
  };
}

/** Legacy `vendor_pick` safeguard: only active (non-archived) vendors may be selected. */
export function filterActiveVendorsForLegacyPick(
  vendors: VendorContact[]
): VendorContact[] {
  return vendors.filter((v) => !v.archived);
}

/** Input shape accepted by the pure idempotent expense reducer. */
export interface IdempotentExpenseInput {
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
  date?: string;
  source: "voice" | "manual" | "chip";
  note?: string;
}

export interface ApplyAddExpenseResult {
  inserted: boolean;
  savedEntry: ExpenseEntry;
  expenses: ExpenseEntry[];
  rewards: RewardState;
}

/**
 * Pure, side-effect-free idempotent expense insertion helper.
 * - If `entry.clientRequestId` already exists in `expenses`, returns the ACTUAL existing
 *   transaction unchanged with `inserted: false` (never increments rewards or creates duplicates).
 * - Used directly by `store.tsx` and regression tests.
 */
export function applyAddExpenseIdempotent(
  expenses: ExpenseEntry[],
  rewards: RewardState,
  entry: IdempotentExpenseInput,
  options?: { nowIso?: string; generatedId?: string }
): ApplyAddExpenseResult {
  if (entry.clientRequestId) {
    const existing = expenses.find(
      (e) => e.clientRequestId === entry.clientRequestId
    );
    if (existing) {
      return {
        inserted: false,
        savedEntry: existing,
        expenses,
        rewards,
      };
    }
  }

  const amountPaise =
    typeof entry.amountPaise === "number" && Number.isFinite(entry.amountPaise)
      ? Math.round(entry.amountPaise)
      : rupeesToPaise(entry.amount);
  const resolvedType: TransactionType =
    entry.type ??
    (entry.vendorId || (entry.vendorName && entry.vendorName !== "Others")
      ? "vendor_charge"
      : "expense");

  const nowIso = options?.nowIso || new Date().toISOString();
  const dateIso = (() => {
    if (!entry.date) return nowIso;
    if (/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
      return `${entry.date}T12:00:00.000Z`;
    }
    return entry.date;
  })();

  const newEntry: ExpenseEntry = {
    id:
      options?.generatedId ||
      `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: resolvedType,
    title: entry.title,
    amount: paiseToRupees(amountPaise),
    amountPaise,
    category: entry.category,
    vendorId: entry.vendorId,
    vendorName: entry.vendorName,
    adjustmentDirection: entry.adjustmentDirection,
    adjustmentReason: entry.adjustmentReason,
    clientRequestId: entry.clientRequestId,
    source: entry.source,
    note: entry.note,
    date: dateIso,
  };

  return {
    inserted: true,
    savedEntry: newEntry,
    expenses: [newEntry, ...expenses],
    rewards:
      resolvedType === "vendor_payment"
        ? rewards
        : {
            ...rewards,
            coins: rewards.coins + 5,
          },
  };
}

export type ExpensePatch = Partial<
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
>;

/** Pure helper: apply a partial update to a matching expense entry (keeps amount & amountPaise synced). */
export function applyUpdateExpense(
  expenses: ExpenseEntry[],
  id: string,
  patch: ExpensePatch
): ExpenseEntry[] {
  let changed = false;
  const next = expenses.map((item) => {
    if (item.id !== id) return item;
    changed = true;
    const nextPaise =
      patch.amountPaise !== undefined
        ? Math.round(patch.amountPaise)
        : patch.amount !== undefined
        ? rupeesToPaise(patch.amount)
        : item.amountPaise;
    return {
      ...item,
      ...patch,
      amountPaise: nextPaise,
      amount: nextPaise !== undefined ? paiseToRupees(nextPaise) : item.amount,
    };
  });
  return changed ? next : expenses;
}

/** Pure helper: delete an expense entry by ID. */
export function applyDeleteExpense(
  expenses: ExpenseEntry[],
  id: string
): ExpenseEntry[] {
  const next = expenses.filter((item) => item.id !== id);
  return next.length === expenses.length ? expenses : next;
}

/** Pure helper: split an expense entry into multiple category/vendor entries. */
export function applySplitExpense(
  expenses: ExpenseEntry[],
  expenseId: string,
  splits: { vendorName: string; category: ExpenseCategory; amount: number }[],
  nowMs: number = Date.now()
): ExpenseEntry[] {
  const target = expenses.find((e) => e.id === expenseId);
  if (!target) return expenses;
  const validSplits = splits.filter((s) => s.amount > 0);
  const totalSplit = validSplits.reduce((sum, s) => sum + s.amount, 0);
  if (totalSplit <= 0 || totalSplit > target.amount) return expenses;

  const remaining = target.amount - totalSplit;
  const created: ExpenseEntry[] = validSplits.map((s, idx) => ({
    id: `exp-split-${nowMs}-${idx}`,
    title: `${target.title} (Split)`,
    amount: Math.round(s.amount),
    category: s.category,
    vendorName: s.vendorName,
    date: target.date,
    source: target.source,
  }));

  const updatedList =
    remaining > 0
      ? expenses.map((e) =>
          e.id === expenseId ? { ...e, amount: Math.round(remaining) } : e
        )
      : expenses.filter((e) => e.id !== expenseId);

  return [...created, ...updatedList];
}

/** Pure helper: keep vendorName snapshot synced (and backfill vendorId for legacy name-matched entries). */
export function applyVendorRenameToExpenses(
  expenses: ExpenseEntry[],
  vendorId: string,
  oldName: string,
  newName: string
): ExpenseEntry[] {
  if (newName === oldName) return expenses;
  const normOld = oldName.trim().toLowerCase();
  let changed = false;
  const next = expenses.map((e) => {
    if (e.vendorId === vendorId) {
      changed = true;
      return { ...e, vendorName: newName };
    }
    if (!e.vendorId && e.vendorName && e.vendorName.trim().toLowerCase() === normOld) {
      changed = true;
      return { ...e, vendorId, vendorName: newName };
    }
    return e;
  });
  return changed ? next : expenses;
}

export interface ExpenseStateSlice {
  expenses: ExpenseEntry[];
  rewards: RewardState;
}

export interface ExpenseStoreControllerDeps {
  getRef: () => ExpenseEntry[];
  setRef: (next: ExpenseEntry[]) => void;
  enqueueAdd: (
    entry: IdempotentExpenseInput,
    options: { nowIso: string; generatedId: string }
  ) => void;
  enqueueUpdate: (id: string, patch: ExpensePatch) => void;
  enqueueDelete: (id: string) => void;
  enqueueSplit: (
    expenseId: string,
    splits: { vendorName: string; category: ExpenseCategory; amount: number }[],
    nowMs: number
  ) => void;
  onActionAccepted: () => void;
}

/**
 * Synchronous coordinator backing `SanginiProvider`'s expense operations.
 * - Keeps `expensesRef` strictly aligned across add, update, delete, split,
 *   vendor rename, and storage replace — with NO `useEffect` that could
 *   overwrite a newer optimistic reference with stale render state.
 * - Never performs ref mutations or side effects inside React state updaters.
 * - Fires `onActionAccepted()` strictly once per newly accepted transaction.
 */
export function createExpenseStoreController(deps: ExpenseStoreControllerDeps) {
  const zeroRewards: RewardState = {
    coins: 0,
    streakDays: 0,
    restDayShields: 0,
    unlockedBadges: [],
    redeemedIds: [],
    restBonusClaimedToday: false,
  };

  return {
    getExpenses(): ExpenseEntry[] {
      return deps.getRef();
    },

    replaceExpenses(next: ExpenseEntry[]): void {
      deps.setRef(next);
    },

    addExpense(
      entry: IdempotentExpenseInput,
      options?: { nowIso?: string; generatedId?: string }
    ): ExpenseEntry {
      const preCheck = applyAddExpenseIdempotent(
        deps.getRef(),
        zeroRewards,
        entry,
        options
      );
      if (!preCheck.inserted) {
        return preCheck.savedEntry;
      }

      const acceptedEntry = preCheck.savedEntry;
      deps.setRef(preCheck.expenses);
      deps.enqueueAdd(entry, {
        nowIso: acceptedEntry.date,
        generatedId: acceptedEntry.id,
      });
      deps.onActionAccepted();
      return acceptedEntry;
    },

    updateExpense(id: string, patch: ExpensePatch): void {
      const next = applyUpdateExpense(deps.getRef(), id, patch);
      if (next !== deps.getRef()) {
        deps.setRef(next);
      }
      deps.enqueueUpdate(id, patch);
    },

    deleteExpense(id: string): void {
      const next = applyDeleteExpense(deps.getRef(), id);
      if (next !== deps.getRef()) {
        deps.setRef(next);
      }
      deps.enqueueDelete(id);
    },

    splitExpense(
      expenseId: string,
      splits: { vendorName: string; category: ExpenseCategory; amount: number }[],
      nowMs: number = Date.now()
    ): void {
      const next = applySplitExpense(deps.getRef(), expenseId, splits, nowMs);
      if (next !== deps.getRef()) {
        deps.setRef(next);
      }
      deps.enqueueSplit(expenseId, splits, nowMs);
    },

    syncVendorRename(vendorId: string, oldName: string, newName: string): void {
      const next = applyVendorRenameToExpenses(
        deps.getRef(),
        vendorId,
        oldName,
        newName
      );
      if (next !== deps.getRef()) {
        deps.setRef(next);
      }
    },
  };
}
