"use client";

import React, { useRef } from "react";
import { Check, ReceiptText, UserPlus, X } from "lucide-react";
import { useSangini } from "@/lib/store";
import { formatInrFromPaise, paiseToRupees } from "@/lib/ledger";
import { buildExpenseConfirmPrompt } from "@/lib/expenseIntent";
import type { ChatMessage, TransactionType } from "@/types/sangini";

/**
 * Mandatory confirmation preview card for conversational expense/charge/payment entries.
 * - Never saves before explicit user Confirm tap.
 * - Prevents duplicate saves on double-tap or retry via `busyRef` + `clientRequestId`.
 * - Never silently creates a vendor; lets user explicitly add or save without vendor.
 */
export function ExpenseConfirmCard({
  msg,
  timestampLabel,
}: {
  msg: ChatMessage;
  timestampLabel?: string;
}) {
  const { state, addExpense, addVendor, updateChatMessage } = useSangini();
  const busyRef = useRef(false);

  const ec = msg.expenseConfirm;
  if (!ec) return null;

  const amountStr = formatInrFromPaise(ec.amountPaise);
  const typeLabel =
    ec.type === "vendor_payment"
      ? "પેમેન્ટ (Vendor Payment)"
      : ec.type === "vendor_charge"
      ? "બાકી/ચાર્જ (Vendor Charge)"
      : ec.type === "adjustment"
      ? "એડજસ્ટમેન્ટ (Adjustment)"
      : "ઘર ખર્ચ (Household Expense)";

  const handleConfirmSave = () => {
    if (busyRef.current || ec.resolved) return;
    busyRef.current = true;
    try {
      const saved = addExpense({
        type: ec.type,
        title: ec.title,
        amount: paiseToRupees(ec.amountPaise),
        amountPaise: ec.amountPaise,
        category: "Other",
        vendorId: ec.vendorId,
        vendorName: ec.vendorName,
        adjustmentDirection: ec.adjustmentDirection,
        adjustmentReason: ec.adjustmentReason,
        clientRequestId: ec.clientRequestId,
        date: ec.dateIso,
        source: ec.source,
      });
      const who = ec.vendorName || ec.title;
      const doneText =
        state.profile.language === "gu"
          ? `સેવ થઈ ગયું: ${amountStr} (${who}).`
          : state.profile.language === "gujlish"
          ? `Saved! ${amountStr} (${who}) entry complete.`
          : `Saved ${amountStr} (${who}).`;
      updateChatMessage(msg.id, {
        text: doneText,
        expenseConfirm: {
          ...ec,
          step: "done",
          savedEntryId: saved.id,
          resolved: true,
        },
      });
    } finally {
      busyRef.current = false;
    }
  };

  const handleCancel = () => {
    if (ec.resolved) return;
    updateChatMessage(msg.id, {
      text:
        state.profile.language === "gu"
          ? "રદ કર્યું. કોઈ એન્ટ્રી સેવ થઈ નથી."
          : "Cancelled. No transaction was saved.",
      expenseConfirm: {
        ...ec,
        step: "cancelled",
        resolved: true,
      },
    });
  };

  const handlePickType = (chosenType: TransactionType) => {
    const prompt = buildExpenseConfirmPrompt(state.profile.language, {
      type: chosenType,
      amountFormatted: amountStr,
      vendorName: ec.vendorName,
      title: ec.title,
    });
    updateChatMessage(msg.id, {
      text: prompt,
      expenseConfirm: {
        ...ec,
        type: chosenType,
        step: "confirm",
      },
    });
  };

  const handleAddVendorAndProceed = () => {
    if (!ec.vendorQuery?.trim()) return;
    const created = addVendor({ name: ec.vendorQuery.trim() });
    const prompt = buildExpenseConfirmPrompt(state.profile.language, {
      type: ec.type,
      amountFormatted: amountStr,
      vendorName: created.name,
      title: ec.title,
    });
    updateChatMessage(msg.id, {
      text: prompt,
      expenseConfirm: {
        ...ec,
        vendorId: created.id,
        vendorName: created.name,
        step: "confirm",
      },
    });
  };

  return (
    <div className="w-full max-w-[95%] rounded-2xl rounded-tl-sm border border-primary/25 bg-bubble-incoming p-3.5 shadow-sm">
      <div className="mb-1.5 flex items-center gap-1.5">
        {ec.step === "done" ? (
          <Check className="h-4 w-4 text-success" />
        ) : ec.step === "offer_add_vendor" ? (
          <UserPlus className="h-4 w-4 text-primary" />
        ) : (
          <ReceiptText className="h-4 w-4 text-primary" />
        )}
        <span className="text-[11px] font-bold uppercase tracking-wide text-primary">
          Ghar Hisab
        </span>
      </div>

      <p className="text-sm font-semibold leading-snug text-on-surface">
        {msg.text}
      </p>

      {ec.step === "confirm" && !ec.resolved && (
        <div className="mt-2.5 space-y-2.5">
          <div className="space-y-1 rounded-xl bg-mint-soft/60 p-2.5 text-xs text-on-surface">
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-variant">Amount</span>
              <span className="font-mono font-bold text-primary">{amountStr}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-variant">Type</span>
              <span className="font-medium">{typeLabel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-variant">Date</span>
              <span className="font-mono">{ec.dateIso}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-on-surface-variant">Vendor</span>
              <span className="truncate font-medium">
                {ec.vendorName || "None (Household expense)"}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleConfirmSave}
              className="min-h-[44px] rounded-full bg-primary text-xs font-semibold text-white transition active:scale-95"
            >
              Confirm (સેવ કરો)
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface-variant transition active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          </div>
        </div>
      )}

      {ec.step === "clarify_type" && !ec.resolved && (
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handlePickType("vendor_payment")}
              className="min-h-[42px] rounded-full bg-primary px-2 text-xs font-semibold text-white"
            >
              Payment (પેમેન્ટ)
            </button>
            <button
              type="button"
              onClick={() =>
                handlePickType(ec.vendorId ? "vendor_charge" : "expense")
              }
              className="min-h-[42px] rounded-full border border-primary/30 bg-mint-soft px-2 text-xs font-semibold text-primary"
            >
              New Expense / Charge
            </button>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="min-h-[36px] w-full rounded-full border border-outline-variant bg-white text-xs font-medium text-on-surface-variant"
          >
            Cancel
          </button>
        </div>
      )}

      {ec.step === "choose_vendor" && !ec.resolved && ec.candidateVendors && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {ec.candidateVendors.map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => {
                  const prompt = buildExpenseConfirmPrompt(state.profile.language, {
                    type: ec.type,
                    amountFormatted: amountStr,
                    vendorName: cand.name,
                    title: ec.title,
                  });
                  updateChatMessage(msg.id, {
                    text: prompt,
                    expenseConfirm: {
                      ...ec,
                      vendorId: cand.id,
                      vendorName: cand.name,
                      step: "confirm",
                    },
                  });
                }}
                className="min-h-[40px] rounded-full border border-primary/30 bg-mint-soft px-3.5 text-xs font-semibold text-primary"
              >
                {cand.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              const prompt = buildExpenseConfirmPrompt(state.profile.language, {
                type: "expense",
                amountFormatted: amountStr,
                title: ec.title,
              });
              updateChatMessage(msg.id, {
                text: prompt,
                expenseConfirm: {
                  ...ec,
                  type: "expense",
                  vendorId: undefined,
                  vendorName: undefined,
                  step: "confirm",
                },
              });
            }}
            className="min-h-[38px] w-full rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface"
          >
            Save without Vendor
          </button>
        </div>
      )}

      {ec.step === "offer_add_vendor" && !ec.resolved && (
        <div className="mt-3 space-y-2">
          <button
            type="button"
            onClick={handleAddVendorAndProceed}
            className="min-h-[42px] w-full rounded-full bg-primary px-3 text-xs font-semibold text-white"
          >
            Add &ldquo;{ec.vendorQuery}&rdquo; &amp; Continue
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const prompt = buildExpenseConfirmPrompt(state.profile.language, {
                  type: "expense",
                  amountFormatted: amountStr,
                  title: ec.title,
                });
                updateChatMessage(msg.id, {
                  text: prompt,
                  expenseConfirm: {
                    ...ec,
                    type: "expense",
                    vendorId: undefined,
                    vendorName: undefined,
                    step: "confirm",
                  },
                });
              }}
              className="min-h-[38px] rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface"
            >
              No, Save Expense Only
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[38px] rounded-full border border-outline-variant bg-white text-xs font-medium text-on-surface-variant"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {timestampLabel && (
        <p className="mt-1.5 text-right text-[10px] text-on-surface-variant tabular-nums">
          {timestampLabel}
        </p>
      )}
    </div>
  );
}
