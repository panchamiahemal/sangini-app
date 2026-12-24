"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  MessageCircle,
  Mic,
  MicOff,
  Pencil,
  Send,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { LANG_PACKS, parseMultilingualInput } from "@/lib/i18n";
import {
  isSpeechRecognitionSupported,
  startVoiceRecognition,
} from "@/lib/speech";
import type { ExpenseCategory } from "@/types/sangini";

const EXAMPLE_PROMPTS = [
  "આજનો ઘરનો ખર્ચ લખો.",
  "આજે શું બનાવું?",
  "મને ઘર ગોઠવવામાં મદદ કરો.",
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "Milk",
  "Kirana",
  "Maid",
  "Veggies",
  "Bills",
  "Other",
];

interface PendingExpenseDraft {
  clientRequestId: string;
  originalText: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  vendorName: string;
  source: "voice" | "manual" | "chip";
  needsVendorPick: boolean;
}

export function SanginiAIEntryCard() {
  const router = useRouter();
  const { state, addExpense, addChatMessage, monthlyTotal } = useSangini();
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [pendingExpense, setPendingExpense] =
    useState<PendingExpenseDraft | null>(null);
  const [isEditingDraft, setIsEditingDraft] = useState(false);
  const [amountDraft, setAmountDraft] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [draftWarning, setDraftWarning] = useState<string | null>(null);
  const savingRef = useRef(false);
  const stopRef = useRef<(() => void) | null>(null);

  const activeVendors = (state.vendors || []).filter((v) => !v.archived);
  const vendorNames = Array.from(
    new Set([
      ...activeVendors.map((v) => v.name),
      "Others",
    ])
  );

  const handlePromptInput = (
    raw: string,
    source: "voice" | "manual" | "chip"
  ) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    setSavedBanner(null);

    // Protect an unconfirmed expense draft from being silently overwritten
    if (pendingExpense) {
      setDraftWarning(
        "પહેલા ઉપરનો બાકી ખર્ચ સેવ કરો અથવા રદ (X) કરો, પછી નવો સંદેશ મોકલો."
      );
      setTimeout(() => setDraftWarning(null), 4000);
      return;
    }

    setText("");
    setDraftWarning(null);

    const parsed = parseMultilingualInput(cleaned, state.profile.language);

    // Step 2: Preview expenses explicitly instead of saving immediately
    if (
      (parsed.kind === "expense" || parsed.kind === "vendor_pick") &&
      parsed.amount &&
      parsed.amount > 0
    ) {
      const resolvedCategory: ExpenseCategory = parsed.category || "Other";
      const matchedVendor =
        activeVendors.find((v) =>
          cleaned.toLowerCase().includes(v.name.toLowerCase())
        )?.name || "";

      setPendingExpense({
        clientRequestId: `home-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        originalText: cleaned,
        title: parsed.title || cleaned,
        amount: Math.round(parsed.amount),
        category: resolvedCategory,
        vendorName:
          matchedVendor || (parsed.kind === "vendor_pick" ? "Others" : ""),
        source,
        needsVendorPick: parsed.kind === "vendor_pick",
      });
      setAmountDraft(String(Math.round(parsed.amount)));
      setIsEditingDraft(false);
      return;
    }

    // Incomplete / ambiguous voice input: never save an expense
    if (parsed.kind === "voice_helper") {
      addChatMessage({ sender: "user", kind: "text", text: cleaned });
      addChatMessage({
        sender: "sangini",
        kind: "voice_helper",
        text: parsed.replyText,
      });
      router.push("/chat");
      return;
    }

    // Non-expense queries continue straight into existing Sangini Chat
    addChatMessage({ sender: "user", kind: "text", text: cleaned });
    addChatMessage({
      sender: "sangini",
      kind: "text",
      text: parsed.replyText,
    });
    router.push("/chat");
  };

  const handleConfirmSaveExpense = () => {
    if (!pendingExpense || savingRef.current || isSaving) return;

    const finalAmount = Math.round(Number(amountDraft));
    const finalTitle = pendingExpense.title.trim();
    if (!finalTitle || !Number.isFinite(finalAmount) || finalAmount <= 0) {
      setVoiceNote("કૃપા કરીને સાચી રકમ અને વિગત લખો.");
      setTimeout(() => setVoiceNote(null), 3000);
      return;
    }

    savingRef.current = true;
    setIsSaving(true);

    try {
      const selectedVendor =
        pendingExpense.vendorName && pendingExpense.vendorName !== "Others"
          ? activeVendors.find(
              (v) =>
                v.name.trim().toLowerCase() ===
                pendingExpense.vendorName.trim().toLowerCase()
            )
          : undefined;
      const saved = addExpense({
        type: selectedVendor ? "vendor_charge" : "expense",
        title: finalTitle,
        amount: finalAmount,
        category: pendingExpense.category,
        vendorId: selectedVendor?.id,
        vendorName:
          selectedVendor?.name || pendingExpense.vendorName || undefined,
        clientRequestId: pendingExpense.clientRequestId,
        source: pendingExpense.source,
      });

      const pack = LANG_PACKS[state.profile.language] || LANG_PACKS.gu;
      addChatMessage({
        sender: "user",
        kind: "text",
        text: pendingExpense.originalText,
      });
      addChatMessage({
        sender: "sangini",
        kind: "receipt",
        text: pack.expenseSaved(finalAmount, pendingExpense.category),
        expenseId: saved.id,
      });

      setPendingExpense(null);
      setIsEditingDraft(false);
      setSavedBanner(
        `₹${finalAmount.toLocaleString("en-IN")} (${finalTitle}) હિસાબમાં સેવ થઈ ગયું.`
      );
      setTimeout(() => setSavedBanner(null), 4000);
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleMicToggle = () => {
    if (listening) {
      stopRef.current?.();
      setListening(false);
      setVoiceNote(null);
      return;
    }

    if (!isSpeechRecognitionSupported()) {
      setVoiceNote("આ બ્રાઉઝરમાં માઈક ઉપલબ્ધ નથી — નીચે લખો અથવા ચેટ ખોલો.");
      setTimeout(() => setVoiceNote(null), 3500);
      return;
    }

    setListening(true);
    setVoiceNote("સાંભળી રહી છું — હવે બોલો...");
    stopRef.current = startVoiceRecognition({
      lang: state.profile.language,
      onResult: (transcript) => {
        setListening(false);
        setVoiceNote(null);
        if (!transcript || transcript.trim().length < 2) {
          setVoiceNote("બરાબર સંભળાયું નહીં — કૃપા કરીને ફરી બોલો અથવા લખો.");
          setTimeout(() => setVoiceNote(null), 3500);
          return;
        }
        handlePromptInput(transcript, "voice");
      },
      onError: () => {
        setListening(false);
        setVoiceNote("માઈક શરૂ ન થયું — કૃપા કરીને લખીને પૂછો.");
        setTimeout(() => setVoiceNote(null), 3500);
      },
      onEnd: () => {
        setListening(false);
      },
    });
  };

  return (
    <section
      aria-label="સંગિની AI સહાયક"
      className="rounded-[20px] border border-[#075E54]/15 bg-white p-4 shadow-card"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-heading text-xl leading-snug text-[#075E54]">
            સંગિની અહીં છે!
          </h2>
          <p className="mt-0.5 text-sm leading-relaxed text-on-surface-variant">
            કહો, આજે હું તમારી શું મદદ કરું?
          </p>
        </div>
        <Link
          href="/chat"
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full bg-[#D9FDD3] px-3 text-xs font-semibold text-[#075E54] transition active:scale-95"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          <span>ચેટ</span>
        </Link>
      </div>

      {/* Large Microphone Action */}
      <div className="mt-3.5 flex items-center gap-2.5">
        <button
          type="button"
          onClick={handleMicToggle}
          aria-label={
            listening ? "માઈક બંધ કરો" : "બોલીને સંગિની સાથે વાત કરો"
          }
          className={`flex min-h-[56px] flex-1 items-center justify-center gap-2.5 rounded-2xl px-4 text-sm font-semibold shadow-sm transition active:scale-[0.98] ${
            listening
              ? "animate-pulse bg-[#BA1A1A] text-white"
              : "bg-[#25D366] text-[#161D1B]"
          }`}
        >
          {listening ? (
            <>
              <MicOff className="h-5 w-5" />
              <span>સાંભળી રહી છું... (બંધ કરો)</span>
            </>
          ) : (
            <>
              <Mic className="h-5 w-5" strokeWidth={2.4} />
              <span>બોલીને પૂછો (Tap to Speak)</span>
            </>
          )}
        </button>
      </div>

      {voiceNote && (
        <p className="mt-2 rounded-xl bg-[#D9FDD3]/70 px-3 py-1.5 text-xs font-medium text-[#075E54]">
          {voiceNote}
        </p>
      )}

      {draftWarning && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-[#FE932C]/50 bg-[#FFEDE3] px-3 py-1.5 text-xs font-semibold text-[#663500]"
        >
          {draftWarning}
        </p>
      )}

      {savedBanner && (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#075E54]/20 bg-[#D9FDD3] px-3 py-2 text-xs font-semibold text-[#075E54]">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedBanner}</span>
          </span>
          <Link href="/hisab" className="shrink-0 underline">
            કુલ ₹{monthlyTotal.toLocaleString("en-IN")}
          </Link>
        </div>
      )}

      {/* Mandatory Expense Preview & Confirmation Card */}
      {pendingExpense && (
        <div className="mt-3 space-y-2.5 rounded-2xl border-2 border-[#075E54] bg-[#ECF2EE] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#075E54]">
              ખર્ચ સેવ કરતા પહેલા ચકાસી લો
            </p>
            <button
              type="button"
              onClick={() => {
                setPendingExpense(null);
                setIsEditingDraft(false);
              }}
              aria-label="રદ કરો"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-on-surface-variant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!isEditingDraft ? (
            <div className="space-y-1.5 rounded-xl bg-white p-3 text-xs text-on-surface">
              <div className="flex items-center justify-between gap-2">
                <span className="text-on-surface-variant">વિગત:</span>
                <span className="font-semibold text-right">
                  {pendingExpense.title}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-on-surface-variant">રકમ:</span>
                <span className="font-mono text-sm font-bold text-[#075E54] tabular-nums">
                  ₹{Number(amountDraft || pendingExpense.amount).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-on-surface-variant">કેટેગરી:</span>
                <span className="rounded-full bg-[#D9FDD3] px-2 py-0.5 font-semibold text-[#075E54]">
                  {pendingExpense.category}
                </span>
              </div>
              {(pendingExpense.vendorName || pendingExpense.needsVendorPick) && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-on-surface-variant">ખાતું / વેન્ડર:</span>
                  <select
                    aria-label="વેન્ડર પસંદ કરો"
                    value={pendingExpense.vendorName || "Others"}
                    onChange={(e) =>
                      setPendingExpense((prev) =>
                        prev ? { ...prev, vendorName: e.target.value } : prev
                      )
                    }
                    className="rounded-lg border border-outline-variant bg-white px-2 py-1 text-xs font-semibold text-on-surface"
                  >
                    {vendorNames.map((vn) => (
                      <option key={vn} value={vn}>
                        {vn}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2 rounded-xl bg-white p-3">
              <label className="block text-[11px] font-medium text-on-surface-variant">
                વિગત (Description)
                <input
                  id="home-expense-title"
                  name="home-expense-title"
                  type="text"
                  value={pendingExpense.title}
                  onChange={(e) =>
                    setPendingExpense((prev) =>
                      prev ? { ...prev, title: e.target.value } : prev
                    )
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-outline-variant px-3 text-xs text-on-surface outline-none focus:border-[#075E54]"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-[11px] font-medium text-on-surface-variant">
                  રકમ (₹)
                  <input
                    id="home-expense-amount"
                    name="home-expense-amount"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={amountDraft}
                    onChange={(e) => setAmountDraft(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-outline-variant px-3 font-mono text-xs text-on-surface outline-none focus:border-[#075E54]"
                  />
                </label>
                <label className="block text-[11px] font-medium text-on-surface-variant">
                  કેટેગરી
                  <select
                    id="home-expense-category"
                    name="home-expense-category"
                    value={pendingExpense.category}
                    onChange={(e) =>
                      setPendingExpense((prev) =>
                        prev
                          ? {
                              ...prev,
                              category: e.target.value as ExpenseCategory,
                            }
                          : prev
                      )
                    }
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-outline-variant bg-white px-2 text-xs text-on-surface outline-none focus:border-[#075E54]"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-[11px] font-medium text-on-surface-variant">
                વેન્ડર / ખાતું (Optional)
                <select
                  id="home-expense-vendor"
                  name="home-expense-vendor"
                  value={pendingExpense.vendorName}
                  onChange={(e) =>
                    setPendingExpense((prev) =>
                      prev ? { ...prev, vendorName: e.target.value } : prev
                    )
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-outline-variant bg-white px-2.5 text-xs text-on-surface outline-none focus:border-[#075E54]"
                >
                  <option value="">Auto / Default</option>
                  {vendorNames.map((vn) => (
                    <option key={vn} value={vn}>
                      {vn}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={handleConfirmSaveExpense}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#075E54] px-3 text-xs font-semibold text-white transition active:scale-95 disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              <span>{isSaving ? "સેવ થાય છે..." : "હા, સેવ કરો"}</span>
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setIsEditingDraft((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#075E54]/30 bg-white px-3 text-xs font-semibold text-[#075E54] transition active:scale-95"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{isEditingDraft ? "પૂર્વાવલોકન જુઓ" : "ફેરફાર કરો"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Text Input Entry */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handlePromptInput(text, "manual");
        }}
        className="mt-3 flex min-h-[48px] items-center gap-2 rounded-full border border-outline-variant bg-[#EFEAE2]/65 px-3.5"
      >
        <input
          id="home-sangini-input"
          name="home-sangini-input"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="અથવા અહીં લખો..."
          aria-label="સંગિનીને સંદેશ લખો"
          className="min-w-0 flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant"
        />
        <button
          type="submit"
          aria-label="સંદેશ મોકલો"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#075E54] text-white transition active:scale-95"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {/* Contextual Example Prompts */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {EXAMPLE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => handlePromptInput(prompt, "chip")}
            className="min-h-[38px] rounded-full border border-[#075E54]/20 bg-[#D9FDD3]/45 px-3 text-left text-xs font-medium text-[#075E54] transition active:scale-95"
          >
            {prompt}
          </button>
        ))}
      </div>
    </section>
  );
}
