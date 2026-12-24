import { describe, it, expect, vi } from "vitest";
import { parseConversationalExpense } from "@/lib/expenseIntent";
import {
  applyAddExpenseIdempotent,
  applyDeleteExpense,
  applySplitExpense,
  applyUpdateExpense,
  applyVendorRenameToExpenses,
  cancelExpenseConfirm,
  completeExpenseConfirm,
  createExpenseStoreController,
  createInitialExpenseConfirm,
  filterActiveVendorsForLegacyPick,
  resolveExpenseTypeChoice,
  resolveExpenseVendorChoice,
} from "@/lib/expenseConfirmFlow";
import { calculateVendorLedger } from "@/lib/ledger";
import type { ExpenseEntry, RewardState, VendorContact } from "@/types/sangini";

const REF_NOW = new Date("2026-12-24T10:00:00+05:30");

const INITIAL_REWARDS: RewardState = {
  coins: 100,
  streakDays: 3,
  restDayShields: 1,
  unlockedBadges: [],
  redeemedIds: [],
  restBonusClaimedToday: false,
};

describe("Stage 2.1 — Ambiguous Transaction Resolution Flow", () => {
  it("matched vendor + ambiguous wording asks clarify_type first (never jumps to confirm)", () => {
    const vendors: VendorContact[] = [{ id: "v1", name: "Ramesh Dudhwala" }];
    const intent = parseConversationalExpense("Ramesh ne 1000 aapya", vendors, REF_NOW);
    expect(intent.ambiguousType).toBe(true);
    expect(intent.vendorMatch.kind).toBe("single");

    const step1 = createInitialExpenseConfirm(intent, "gujlish", "req-1", "manual");
    expect(step1.expenseConfirm.step).toBe("clarify_type");
    expect(step1.expenseConfirm.ambiguousType).toBe(true);
    expect(step1.expenseConfirm.vendorId).toBe("v1");
    expect(step1.expenseConfirm.resolved).toBeFalsy();
    expect(step1.text).toContain("payment");

    // Picking Payment still routes to final `confirm` (never saves directly)
    const step2Pay = resolveExpenseTypeChoice(step1.expenseConfirm, "gujlish", "payment");
    expect(step2Pay.expenseConfirm.step).toBe("confirm");
    expect(step2Pay.expenseConfirm.type).toBe("vendor_payment");
    expect(step2Pay.expenseConfirm.ambiguousType).toBe(false);
    expect(step2Pay.expenseConfirm.resolved).toBe(false);

    // Picking New Charge / Expense routes to final `confirm` as vendor_charge
    const step2Chg = resolveExpenseTypeChoice(
      step1.expenseConfirm,
      "gujlish",
      "charge_or_expense"
    );
    expect(step2Chg.expenseConfirm.step).toBe("confirm");
    expect(step2Chg.expenseConfirm.type).toBe("vendor_charge");
    expect(step2Chg.expenseConfirm.ambiguousType).toBe(false);
    expect(step2Chg.expenseConfirm.resolved).toBe(false);
  });

  it("unmatched vendor + ambiguous wording preserves ambiguity after adding vendor", () => {
    const vendors: VendorContact[] = [{ id: "v1", name: "Patel Kirana" }];
    const intent = parseConversationalExpense("Sureshbhai ne 500 aapya", vendors, REF_NOW);
    expect(intent.ambiguousType).toBe(true);
    expect(intent.vendorMatch.kind).toBe("unmatched_name");

    // Step 1: offer_add_vendor (NOT confirm, NOT clarify_type yet)
    const step1 = createInitialExpenseConfirm(intent, "gu", "req-2", "voice");
    expect(step1.expenseConfirm.step).toBe("offer_add_vendor");
    expect(step1.expenseConfirm.ambiguousType).toBe(true);
    expect(step1.expenseConfirm.vendorQuery?.toLowerCase()).toContain("suresh");

    // Step 2: adding the vendor MUST NOT skip type clarification!
    const step2 = resolveExpenseVendorChoice(step1.expenseConfirm, "gu", {
      id: "v-new",
      name: "Sureshbhai",
    });
    expect(step2.expenseConfirm.step).toBe("clarify_type");
    expect(step2.expenseConfirm.vendorId).toBe("v-new");
    expect(step2.expenseConfirm.vendorName).toBe("Sureshbhai");
    expect(step2.expenseConfirm.ambiguousType).toBe(true);
    expect(step2.expenseConfirm.resolved).toBe(false);
    expect(step2.text).toContain("પેમેન્ટ");

    // Step 3: choosing Payment moves to final confirm
    const step3 = resolveExpenseTypeChoice(step2.expenseConfirm, "gu", "payment");
    expect(step3.expenseConfirm.step).toBe("confirm");
    expect(step3.expenseConfirm.type).toBe("vendor_payment");
    expect(step3.expenseConfirm.resolved).toBe(false);

    // Step 4: explicit confirm marks done with savedEntryId
    const step4 = completeExpenseConfirm(step3.expenseConfirm, "gu", "exp-123");
    expect(step4.expenseConfirm.step).toBe("done");
    expect(step4.expenseConfirm.savedEntryId).toBe("exp-123");
    expect(step4.expenseConfirm.resolved).toBe(true);
  });

  it("multiple vendor matches + ambiguous wording requires vendor selection AND type clarification", () => {
    const vendors: VendorContact[] = [
      { id: "r1", name: "Ramesh Dudhwala" },
      { id: "r2", name: "Ramesh Plumber" },
    ];
    const intent = parseConversationalExpense("Ramesh gave 1000", vendors, REF_NOW);
    expect(intent.ambiguousType).toBe(true);
    expect(intent.vendorMatch.kind).toBe("multiple");

    // Step 1: choose_vendor
    const step1 = createInitialExpenseConfirm(intent, "en", "req-3", "manual");
    expect(step1.expenseConfirm.step).toBe("choose_vendor");
    expect(step1.expenseConfirm.ambiguousType).toBe(true);
    expect(step1.expenseConfirm.candidateVendors?.map((c) => c.id)).toEqual(["r1", "r2"]);

    // Step 2: selecting Ramesh Plumber MUST NOT skip type clarification!
    const step2 = resolveExpenseVendorChoice(step1.expenseConfirm, "en", {
      id: "r2",
      name: "Ramesh Plumber",
    });
    expect(step2.expenseConfirm.step).toBe("clarify_type");
    expect(step2.expenseConfirm.vendorId).toBe("r2");
    expect(step2.expenseConfirm.ambiguousType).toBe(true);
    expect(step2.expenseConfirm.resolved).toBe(false);

    // Step 3: selecting charge_or_expense routes to final confirm as vendor_charge
    const step3 = resolveExpenseTypeChoice(
      step2.expenseConfirm,
      "en",
      "charge_or_expense"
    );
    expect(step3.expenseConfirm.step).toBe("confirm");
    expect(step3.expenseConfirm.type).toBe("vendor_charge");
    expect(step3.expenseConfirm.resolved).toBe(false);
  });

  it("continuing without a vendor safely resolves to unambiguous household expense confirm (never vendorless payment)", () => {
    const vendors: VendorContact[] = [{ id: "v1", name: "Patel Kirana" }];
    const intent = parseConversationalExpense("Unknownbhai ne 300 aapya", vendors, REF_NOW);
    const step1 = createInitialExpenseConfirm(intent, "en", "req-4", "manual");
    expect(step1.expenseConfirm.step).toBe("offer_add_vendor");

    const step2 = resolveExpenseVendorChoice(step1.expenseConfirm, "en", null);
    expect(step2.expenseConfirm.step).toBe("confirm");
    expect(step2.expenseConfirm.type).toBe("expense");
    expect(step2.expenseConfirm.vendorId).toBeUndefined();
    expect(step2.expenseConfirm.vendorName).toBeUndefined();
    expect(step2.expenseConfirm.ambiguousType).toBe(false);
  });

  it("cancellation at every step resolves as cancelled without saving", () => {
    const vendors: VendorContact[] = [
      { id: "r1", name: "Ramesh Dudhwala" },
      { id: "r2", name: "Ramesh Plumber" },
    ];
    const chooseVendor = createInitialExpenseConfirm(
      parseConversationalExpense("Ramesh gave 1000", vendors, REF_NOW),
      "en",
      "req-c1",
      "manual"
    ).expenseConfirm;
    const offerAdd = createInitialExpenseConfirm(
      parseConversationalExpense("Nitin ne 400 aapya", vendors, REF_NOW),
      "gu",
      "req-c2",
      "manual"
    ).expenseConfirm;
    const clarify = resolveExpenseVendorChoice(chooseVendor, "en", {
      id: "r1",
      name: "Ramesh Dudhwala",
    }).expenseConfirm;
    const confirm = resolveExpenseTypeChoice(clarify, "en", "payment").expenseConfirm;

    for (const payload of [chooseVendor, offerAdd, clarify, confirm]) {
      const cancelled = cancelExpenseConfirm(payload, "en");
      expect(cancelled.expenseConfirm.step).toBe("cancelled");
      expect(cancelled.expenseConfirm.resolved).toBe(true);
      expect(cancelled.expenseConfirm.savedEntryId).toBeUndefined();
    }
  });
});

describe("Stage 2.1 — Idempotent addExpense Behavior", () => {
  it("repeated clientRequestId inserts once, rewards once, action counter once, and returns actual saved ID", () => {
    let expenses: ExpenseEntry[] = [];
    let rewards: RewardState = { ...INITIAL_REWARDS };
    const incrementActionSpy = vi.fn();

    // Mirrors exact synchronous ref-checked flow used in store.tsx addExpense()
    const runAddExpense = (reqId: string, genId: string, title = "Milk bill") => {
      const result = applyAddExpenseIdempotent(
        expenses,
        rewards,
        {
          type: "vendor_charge",
          title,
          amount: 250,
          category: "Milk",
          vendorId: "v1",
          vendorName: "Ramesh Dudhwala",
          clientRequestId: reqId,
          source: "manual",
        },
        { nowIso: "2026-12-24T10:00:00.000Z", generatedId: genId }
      );
      if (!result.inserted) {
        return result.savedEntry;
      }
      expenses = result.expenses;
      rewards = result.rewards;
      incrementActionSpy();
      return result.savedEntry;
    };

    const first = runAddExpense("req-same-1", "exp-first");
    const retry = runAddExpense("req-same-1", "exp-should-never-exist");
    const retry2 = runAddExpense("req-same-1", "exp-also-ignored");

    expect(expenses).toHaveLength(1);
    expect(rewards.coins).toBe(105); // incremented ONLY once (+5)
    expect(incrementActionSpy).toHaveBeenCalledTimes(1);
    expect(retry.id).toBe(first.id);
    expect(retry.id).toBe("exp-first");
    expect(retry2.id).toBe("exp-first");

    // Different clientRequestId creates a separate transaction and increments once more
    const second = runAddExpense("req-different-2", "exp-second", "Evening milk");
    expect(expenses).toHaveLength(2);
    expect(second.id).toBe("exp-second");
    expect(rewards.coins).toBe(110);
    expect(incrementActionSpy).toHaveBeenCalledTimes(2);
  });

  it("vendor_payment inserts once and never increments coins", () => {
    const first = applyAddExpenseIdempotent(
      [],
      INITIAL_REWARDS,
      {
        type: "vendor_payment",
        title: "Paid Ramesh",
        amount: 500,
        category: "Other",
        vendorId: "v1",
        vendorName: "Ramesh Dudhwala",
        clientRequestId: "pay-1",
        source: "manual",
      },
      { generatedId: "exp-pay-1" }
    );
    expect(first.inserted).toBe(true);
    expect(first.rewards.coins).toBe(100);

    const retry = applyAddExpenseIdempotent(
      first.expenses,
      first.rewards,
      {
        type: "vendor_payment",
        title: "Paid Ramesh",
        amount: 500,
        category: "Other",
        vendorId: "v1",
        vendorName: "Ramesh Dudhwala",
        clientRequestId: "pay-1",
        source: "manual",
      },
      { generatedId: "exp-pay-dup" }
    );
    expect(retry.inserted).toBe(false);
    expect(retry.savedEntry.id).toBe("exp-pay-1");
    expect(retry.expenses).toHaveLength(1);
    expect(retry.rewards.coins).toBe(100);
  });

  it("drives actual createExpenseStoreController with queued React-style updaters (add, retry, update, delete, reuse, split, rename, Strict Mode)", () => {
    type StoreSlice = { expenses: ExpenseEntry[]; rewards: RewardState };
    let committed: StoreSlice = { expenses: [], rewards: { ...INITIAL_REWARDS } };
    let queue: Array<(prev: StoreSlice) => StoreSlice> = [];
    let refExpenses: ExpenseEntry[] = committed.expenses;
    const onActionAccepted = vi.fn();

    const controller = createExpenseStoreController({
      getRef: () => refExpenses,
      setRef: (next) => {
        refExpenses = next;
      },
      enqueueAdd: (entry, options) => {
        queue.push((prev) => {
          const next = applyAddExpenseIdempotent(
            prev.expenses,
            prev.rewards,
            entry,
            options
          );
          if (!next.inserted) return prev;
          return { expenses: next.expenses, rewards: next.rewards };
        });
      },
      enqueueUpdate: (id, patch) => {
        queue.push((prev) => {
          const nextExpenses = applyUpdateExpense(prev.expenses, id, patch);
          return nextExpenses === prev.expenses
            ? prev
            : { ...prev, expenses: nextExpenses };
        });
      },
      enqueueDelete: (id) => {
        queue.push((prev) => ({
          ...prev,
          expenses: applyDeleteExpense(prev.expenses, id),
        }));
      },
      enqueueSplit: (expenseId, splits, nowMs) => {
        queue.push((prev) => {
          const nextExpenses = applySplitExpense(
            prev.expenses,
            expenseId,
            splits,
            nowMs
          );
          return nextExpenses === prev.expenses
            ? prev
            : { ...prev, expenses: nextExpenses };
        });
      },
      onActionAccepted,
    });

    const flushStrictMode = () => {
      let next = committed;
      for (const updater of queue) {
        // React Strict Mode runs updater twice — verify both runs match identically
        const firstRun = updater(next);
        const secondRun = updater(next);
        expect(secondRun).toEqual(firstRun);
        next = firstRun;
      }
      committed = next;
      queue = [];
    };

    // 1. Add an expense, then immediately retry its request ID (same tick, before flush)
    const first = controller.addExpense(
      {
        type: "vendor_charge",
        title: "Milk week 1",
        amount: 300,
        category: "Milk",
        vendorId: "v1",
        vendorName: "Ramesh Dudhwala",
        clientRequestId: "req-cycle-1",
        source: "manual",
      },
      { nowIso: "2026-12-24T10:00:00.000Z", generatedId: "exp-1" }
    );
    const backToBack = controller.addExpense(
      {
        type: "vendor_charge",
        title: "Milk week 1",
        amount: 300,
        category: "Milk",
        vendorId: "v1",
        vendorName: "Ramesh Dudhwala",
        clientRequestId: "req-cycle-1",
        source: "manual",
      },
      { nowIso: "2026-12-24T10:00:01.000Z", generatedId: "exp-dup-ignored" }
    );
    expect(backToBack.id).toBe(first.id);
    expect(controller.getExpenses()).toHaveLength(1);
    expect(onActionAccepted).toHaveBeenCalledTimes(1);

    // 2. Update the expense synchronously, then immediately retry its request ID (before flush!)
    controller.updateExpense(first.id, { title: "Milk week 1 edited", amount: 350 });
    const afterUpdateRetry = controller.addExpense(
      {
        type: "vendor_charge",
        title: "Milk week 1",
        amount: 300,
        category: "Milk",
        vendorId: "v1",
        vendorName: "Ramesh Dudhwala",
        clientRequestId: "req-cycle-1",
        source: "manual",
      },
      { generatedId: "exp-dup-after-update" }
    );
    expect(afterUpdateRetry.id).toBe("exp-1");
    expect(afterUpdateRetry.title).toBe("Milk week 1 edited");
    expect(afterUpdateRetry.amount).toBe(350);
    expect(afterUpdateRetry.amountPaise).toBe(35000);
    expect(controller.getExpenses()).toHaveLength(1);
    expect(onActionAccepted).toHaveBeenCalledTimes(1);

    // 3. Delete the expense synchronously, then immediately reuse its request ID (before flush!)
    controller.deleteExpense(first.id);
    expect(controller.getExpenses()).toHaveLength(0);
    const reusedAfterDelete = controller.addExpense(
      {
        type: "vendor_charge",
        title: "Milk recreated",
        amount: 400,
        category: "Milk",
        vendorId: "v1",
        vendorName: "Ramesh Dudhwala",
        clientRequestId: "req-cycle-1",
        source: "manual",
      },
      { nowIso: "2026-12-24T10:05:00.000Z", generatedId: "exp-recreated" }
    );
    expect(reusedAfterDelete.id).toBe("exp-recreated");
    expect(controller.getExpenses()).toHaveLength(1);
    expect(onActionAccepted).toHaveBeenCalledTimes(2);

    // 4. Different request ID creates a separate entry
    const separate = controller.addExpense(
      {
        type: "expense",
        title: "Veggies",
        amount: 120,
        category: "Veggies",
        clientRequestId: "req-distinct-2",
        source: "manual",
      },
      { nowIso: "2026-12-24T10:06:00.000Z", generatedId: "exp-veg" }
    );
    expect(separate.id).toBe("exp-veg");
    expect(controller.getExpenses()).toHaveLength(2);
    expect(onActionAccepted).toHaveBeenCalledTimes(3);

    // Flush queued React updaters with Strict Mode double-invocation check
    flushStrictMode();
    expect(committed.expenses).toEqual(controller.getExpenses());
    expect(committed.expenses.map((e) => e.id)).toEqual(["exp-veg", "exp-recreated"]);
    expect(committed.rewards.coins).toBe(115); // +5 exp-1, +5 exp-recreated, +5 exp-veg (retries gave 0)

    // 5. Vendor rename & split keep synchronous ref aligned with queued state
    controller.syncVendorRename("v1", "Ramesh Dudhwala", "Suresh Dairy");
    queue.push((prev) => ({
      ...prev,
      expenses: applyVendorRenameToExpenses(
        prev.expenses,
        "v1",
        "Ramesh Dudhwala",
        "Suresh Dairy"
      ),
    }));
    const renamedRetry = controller.addExpense({
      type: "vendor_charge",
      title: "Milk recreated",
      amount: 400,
      category: "Milk",
      vendorId: "v1",
      vendorName: "Ramesh Dudhwala",
      clientRequestId: "req-cycle-1",
      source: "manual",
    });
    expect(renamedRetry.id).toBe("exp-recreated");
    expect(renamedRetry.vendorName).toBe("Suresh Dairy");
    expect(onActionAccepted).toHaveBeenCalledTimes(3);

    controller.splitExpense(
      "exp-veg",
      [{ vendorName: "Subziwala", category: "Veggies", amount: 50 }],
      1700000000000
    );
    flushStrictMode();
    expect(committed.expenses).toEqual(controller.getExpenses());
    expect(committed.expenses.find((e) => e.id === "exp-veg")?.amount).toBe(70);
  });
});

describe("Stage 2.1 — Legacy vendor_pick Archived Vendor Exclusion", () => {
  it("hides archived vendors from legacy vendor_pick while preserving historical ledger entries", () => {
    const activeVendor: VendorContact = { id: "v-act", name: "Patel Kirana" };
    const archivedVendor: VendorContact = {
      id: "v-arc",
      name: "Old Dairy",
      archived: true,
      archivedAt: "2026-12-10T00:00:00.000Z",
    };

    const pickable = filterActiveVendorsForLegacyPick([activeVendor, archivedVendor]);
    expect(pickable.map((v) => v.id)).toEqual(["v-act"]);
    expect(pickable.some((v) => v.id === "v-arc")).toBe(false);

    // Historical ledger entries linked to archived vendor remain intact
    const history: ExpenseEntry[] = [
      {
        id: "h1",
        type: "vendor_charge",
        title: "Past milk bill",
        amount: 750,
        amountPaise: 75000,
        category: "Milk",
        vendorId: "v-arc",
        vendorName: "Old Dairy",
        date: "2026-11-25T12:00:00.000Z",
        source: "manual",
      },
    ];
    const ledger = calculateVendorLedger(archivedVendor, history);
    expect(ledger.rows).toHaveLength(1);
    expect(ledger.closingBalancePaise).toBe(75000);
  });
});
