"use client";

import React, { useState, useRef, useMemo } from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ChevronRight,
  MessageCircle,
  Mic,
  MicOff,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import {
  buildVendorLedgerWhatsAppText,
  buildWhatsAppLedgerShareUrl,
  calculateMonthlySpendingSummary,
  calculateVendorLedger,
  describeBalanceStatus,
  findPossibleDuplicateVendors,
  formatInrFromPaise,
  getEntryPaise,
  getEntryType,
  paiseToRupees,
  rupeesToPaise,
  vendorHasFinancialHistory,
} from "@/lib/ledger";
import { parseConversationalExpense } from "@/lib/expenseIntent";
import { getLocalDateKeyFromIso } from "@/lib/dateFinance";
import {
  isSpeechRecognitionSupported,
  startVoiceRecognition,
} from "@/lib/speech";
import { BottomNav } from "@/components/BottomNav";
import { SectionGuidanceTip } from "@/components/guidance/SectionGuidanceTip";
import type {
  AdjustmentDirection,
  ExpenseEntry,
  TransactionType,
  VendorContact,
} from "@/types/sangini";

export default function GharHisabPage() {
  const {
    state,
    addExpense,
    updateExpense,
    deleteExpense,
    addVendor,
    updateVendor,
    archiveVendor,
    deleteVendor,
  } = useSangini();

  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // Search & archive toggle
  const [vendorSearch, setVendorSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  // Quick Add Household Expense (vendor optional!)
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expVendorId, setExpVendorId] = useState(""); // "" = household expense without vendor
  const [expDate, setExpDate] = useState(() => getLocalDateKeyFromIso(new Date().toISOString()));

  // Voice Entry (always confirm preview before saving)
  const [showVoice, setShowVoice] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [pendingVoice, setPendingVoice] = useState<{
    clientRequestId: string;
    title: string;
    amount: string;
    type: TransactionType;
    vendorId: string;
    dateIso: string;
  } | null>(null);
  const stopRecRef = useRef<(() => void) | null>(null);
  const savingRef = useRef(false);

  // Add / Edit Vendor
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [vName, setVName] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vNote, setVNote] = useState("");
  const [duplicateWarning, setDuplicateWarning] = useState<VendorContact[]>([]);
  const [editingVendor, setEditingVendor] = useState<VendorContact | null>(null);

  // Individual Vendor Ledger Modal
  const [activeVendorId, setActiveVendorId] = useState<string | null>(null);
  const activeVendor = useMemo(
    () => state.vendors.find((v) => v.id === activeVendorId) || null,
    [state.vendors, activeVendorId]
  );
  const [ledgerStart, setLedgerStart] = useState("");
  const [ledgerEnd, setLedgerEnd] = useState("");
  const [txFormType, setTxFormType] = useState<
    "vendor_charge" | "vendor_payment" | "adjustment" | null
  >(null);
  const [txTitle, setTxTitle] = useState("");
  const [txAmount, setTxAmount] = useState("");
  const [txDate, setTxDate] = useState(() => getLocalDateKeyFromIso(new Date().toISOString()));
  const [adjDirection, setAdjDirection] = useState<AdjustmentDirection>("increase");
  const [adjReason, setAdjReason] = useState("");

  // Edit transaction inside ledger or household list
  const [editingTx, setEditingTx] = useState<ExpenseEntry | null>(null);
  const [editTxTitle, setEditTxTitle] = useState("");
  const [editTxAmount, setEditTxAmount] = useState("");
  const [editTxDate, setEditTxDate] = useState("");
  const [editTxReason, setEditTxReason] = useState("");

  // WhatsApp Preview Modal (never sends automatically!)
  const [waPreviewText, setWaPreviewText] = useState<string | null>(null);

  const monthSummary = useMemo(
    () => calculateMonthlySpendingSummary(state.expenses),
    [state.expenses]
  );
  const monthLabel = new Date().toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const activeVendorsList = state.vendors.filter((v) => !v.archived);
  const filteredVendors = state.vendors.filter((v) => {
    if (!showArchived && v.archived) return false;
    if (!vendorSearch.trim()) return true;
    const q = vendorSearch.trim().toLowerCase();
    return (
      v.name.toLowerCase().includes(q) ||
      (v.phone || "").includes(q) ||
      (v.note || "").toLowerCase().includes(q)
    );
  });

  const activeLedger = useMemo(() => {
    if (!activeVendor) return null;
    return calculateVendorLedger(activeVendor, state.expenses, {
      startDate: ledgerStart || undefined,
      endDate: ledgerEnd || undefined,
    });
  }, [activeVendor, state.expenses, ledgerStart, ledgerEnd]);

  const standaloneExpenses = useMemo(
    () =>
      state.expenses.filter((e) => {
        const t = getEntryType(e);
        return t === "expense" && !e.vendorId;
      }),
    [state.expenses]
  );

  const handleSaveQuickExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(num) || num <= 0) return;
    const vendor = expVendorId
      ? state.vendors.find((v) => v.id === expVendorId)
      : undefined;
    const paise = rupeesToPaise(num);
    addExpense({
      type: vendor ? "vendor_charge" : "expense",
      title: expTitle.trim(),
      amount: paiseToRupees(paise),
      amountPaise: paise,
      category: "Other",
      vendorId: vendor?.id,
      vendorName: vendor?.name,
      date: expDate,
      source: "manual",
    });
    setExpTitle("");
    setExpAmount("");
    setExpVendorId("");
    setShowAddExpense(false);
    showToast(
      vendor
        ? `${formatInrFromPaise(paise)} added to ${vendor.name}`
        : `${formatInrFromPaise(paise)} household expense saved`
    );
  };

  const handleVoiceText = (raw: string) => {
    const parsed = parseConversationalExpense(raw, state.vendors);
    if (!parsed.isFinancial || parsed.amountPaise <= 0) {
      setVoiceNote("રકમ સ્પષ્ટ નથી — ઉદાહરણ: '500 રૂપિયા શાકભાજી' અથવા 'Ramesh ne 1000 payment'.");
      return;
    }
    const vendorId =
      parsed.vendorMatch.kind === "single" ? parsed.vendorMatch.vendor.id : "";
    setPendingVoice({
      clientRequestId: `hisab-voice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: parsed.title,
      amount: String(paiseToRupees(parsed.amountPaise)),
      type: parsed.type,
      vendorId,
      dateIso: parsed.dateIso,
    });
    setVoiceNote("સેવ કરતા પહેલા નીચેની વિગત ચકાસો.");
  };

  const handleMicToggle = () => {
    if (listening) {
      stopRecRef.current?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setVoiceNote("માઈક અહીં ઉપલબ્ધ નથી — હાથેથી ખર્ચ ઉમેરો.");
      return;
    }
    setListening(true);
    setVoiceNote("સાંભળી રહી છું...");
    stopRecRef.current = startVoiceRecognition({
      lang: state.profile.language,
      onResult: (transcript) => {
        setListening(false);
        handleVoiceText(transcript);
      },
      onError: () => {
        setListening(false);
        setVoiceNote("માઈક બંધ છે — હાથેથી ખર્ચ ઉમેરો.");
      },
      onEnd: () => setListening(false),
    });
  };

  const confirmPendingVoice = () => {
    if (!pendingVoice || savingRef.current) return;
    const amt = Number(pendingVoice.amount);
    if (!pendingVoice.title.trim() || !Number.isFinite(amt) || amt <= 0) return;
    savingRef.current = true;
    try {
      const vendor = pendingVoice.vendorId
        ? state.vendors.find((v) => v.id === pendingVoice.vendorId)
        : undefined;
      const resolvedType: TransactionType =
        pendingVoice.type === "vendor_payment" && vendor
          ? "vendor_payment"
          : vendor
          ? "vendor_charge"
          : "expense";
      const paise = rupeesToPaise(amt);
      addExpense({
        type: resolvedType,
        title: pendingVoice.title.trim(),
        amount: paiseToRupees(paise),
        amountPaise: paise,
        category: "Other",
        vendorId: vendor?.id,
        vendorName: vendor?.name,
        clientRequestId: pendingVoice.clientRequestId,
        date: pendingVoice.dateIso,
        source: "voice",
      });
      setPendingVoice(null);
      setVoiceNote(null);
      setShowVoice(false);
      showToast(`Saved ${formatInrFromPaise(paise)}.`);
    } finally {
      savingRef.current = false;
    }
  };

  const commitVendorSave = (ignoreDupWarning = false) => {
    if (!vName.trim()) return;
    if (!editingVendor && !ignoreDupWarning) {
      const dups = findPossibleDuplicateVendors(state.vendors, vName, vPhone);
      if (dups.length > 0) {
        setDuplicateWarning(dups);
        return;
      }
    }

    if (editingVendor) {
      updateVendor(editingVendor.id, {
        name: vName.trim(),
        phone: vPhone,
        note: vNote,
      });
      setEditingVendor(null);
      showToast("Vendor updated.");
    } else {
      addVendor({
        name: vName.trim(),
        phone: vPhone || undefined,
        note: vNote.trim() || undefined,
      });
      showToast(`${vName.trim()} added.`);
    }
    setVName("");
    setVPhone("");
    setVNote("");
    setDuplicateWarning([]);
    setShowAddVendor(false);
  };

  const handleSaveLedgerTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVendor || !txFormType) return;
    const amt = Number(txAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    if (txFormType === "adjustment" && !adjReason.trim()) {
      showToast("Adjustment reason is required.");
      return;
    }
    const paise = rupeesToPaise(amt);
    addExpense({
      type: txFormType,
      title:
        txTitle.trim() ||
        (txFormType === "vendor_payment"
          ? "Payment made"
          : txFormType === "adjustment"
          ? adjReason.trim()
          : "Purchase / Charge"),
      amount: paiseToRupees(paise),
      amountPaise: paise,
      category: "Other",
      vendorId: activeVendor.id,
      vendorName: activeVendor.name,
      adjustmentDirection: txFormType === "adjustment" ? adjDirection : undefined,
      adjustmentReason: txFormType === "adjustment" ? adjReason.trim() : undefined,
      date: txDate,
      source: "manual",
    });
    setTxTitle("");
    setTxAmount("");
    setAdjReason("");
    setTxFormType(null);
    showToast("Transaction saved & balance updated.");
  };

  const handleOpenWhatsAppPreview = () => {
    if (!activeVendor || !activeLedger) return;
    const rangeLabel =
      ledgerStart || ledgerEnd
        ? `${ledgerStart || "Start"} to ${ledgerEnd || "Today"}`
        : "All Entries";
    setWaPreviewText(
      buildVendorLedgerWhatsAppText(activeVendor, activeLedger, rangeLabel)
    );
  };

  const handleDeleteVendor = (v: VendorContact) => {
    if (vendorHasFinancialHistory(v, state.expenses)) {
      showToast(
        `${v.name} has transaction history and cannot be permanently deleted. Use Archive instead.`
      );
      return;
    }
    if (!window.confirm(`Permanently delete ${v.name}?`)) return;
    const res = deleteVendor(v.id);
    if (res.ok) {
      if (activeVendorId === v.id) setActiveVendorId(null);
      showToast(`${v.name} deleted.`);
    } else if (res.reason === "has_history") {
      showToast("Cannot delete vendor with financial history. Archive instead.");
    }
  };

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-20 flex items-center justify-between bg-primary px-4 py-3 text-on-primary shadow-md">
        <div className="flex items-center gap-2.5">
          <Link
            href="/home"
            aria-label="Back to Home"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-container"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="font-heading text-lg leading-tight">
              ઘર હિસાબ (Ghar Hisab)
            </h1>
            <p className="text-[11px] text-on-primary-container">{monthLabel}</p>
          </div>
        </div>
      </header>

      <main className="sangini-page-enter flex-1 space-y-4 p-4 pb-28">
        <SectionGuidanceTip
          tipId="hisab-intro-tip"
          section="hisab"
          title="સરળ ઘર હિસાબ"
          body="દૈનિક ખર્ચ વેન્ડર વગર પણ લખી શકો છો, અથવા દુકાનદાર/સર્વિસ પ્રોવાઈડરનું અલગ ખાતું રાખો."
        />

        {toast && (
          <div className="rounded-xl bg-primary px-3.5 py-2.5 text-center text-xs font-semibold text-white shadow-md">
            {toast}
          </div>
        )}

        {/* 1. Monthly Household Spending Summary */}
        <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs text-on-surface-variant">
                આ મહિનાનો ખર્ચ ({monthLabel})
              </p>
              <p className="mt-0.5 font-heading text-[28px] leading-tight text-primary tabular-nums">
                {formatInrFromPaise(monthSummary.monthlyTotalPaise)}
              </p>
            </div>
            <div className="rounded-xl bg-mint-soft px-3 py-1.5 text-right">
              <p className="text-[10px] font-medium text-on-surface-variant">
                આજનો ખર્ચ
              </p>
              <p className="font-mono text-sm font-bold text-primary tabular-nums">
                {formatInrFromPaise(monthSummary.todayTotalPaise)}
              </p>
            </div>
          </div>

          {monthSummary.paymentsExcludedPaise > 0 && (
            <p className="mt-2 rounded-lg bg-background px-2.5 py-1.5 text-[11px] text-on-surface-variant">
              વેન્ડરને ચૂકવેલ પેમેન્ટ ({formatInrFromPaise(monthSummary.paymentsExcludedPaise)}) ખર્ચમાં બીજી વાર ગણાતા નથી.
            </p>
          )}

          {/* 2. Prominent Quick Add Expense & Voice Entry */}
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowAddExpense((v) => !v);
                setShowVoice(false);
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-xs font-semibold text-white shadow-sm transition active:scale-95"
            >
              <Plus className="h-4 w-4" />
              ખર્ચ ઉમેરો
            </button>
            <button
              type="button"
              onClick={() => {
                setShowVoice((v) => !v);
                setShowAddExpense(false);
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-voice-mic px-3 text-xs font-semibold text-on-surface shadow-sm transition active:scale-95"
            >
              <Mic className="h-4 w-4" />
              બોલીને લખો
            </button>
          </div>
        </section>

        {/* Quick Add Expense Form (vendor strictly optional!) */}
        {showAddExpense && (
          <form
            onSubmit={handleSaveQuickExpense}
            className="space-y-2.5 rounded-2xl border border-primary/25 bg-white p-4 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-on-surface">
                નવો ખર્ચ ઉમેરો
              </h3>
              <button type="button" onClick={() => setShowAddExpense(false)}>
                <X className="h-5 w-5 text-on-surface-variant" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="વિગત (દા.ત., શાકભાજી, પાર્કિંગ, દૂધ)"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-outline-variant px-3 text-sm outline-none focus:border-primary"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                placeholder="રકમ ₹"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="min-h-[44px] rounded-xl border border-outline-variant px-3 font-mono text-sm outline-none focus:border-primary"
              />
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="min-h-[44px] rounded-xl border border-outline-variant px-2.5 text-xs outline-none focus:border-primary"
              />
            </div>
            <select
              value={expVendorId}
              onChange={(e) => setExpVendorId(e.target.value)}
              aria-label="Optional Vendor"
              className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
            >
              <option value="">વેન્ડર વગર (સામાન્ય ઘર ખર્ચ)</option>
              {activeVendorsList.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} (બાકી ખાતામાં ઉમેરો)
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="min-h-[48px] w-full rounded-full bg-primary text-sm font-semibold text-white"
            >
              સેવ કરો
            </button>
          </form>
        )}

        {/* Voice Entry Panel (mandatory confirm preview before saving) */}
        {showVoice && (
          <section className="space-y-2.5 rounded-2xl border border-voice-mic/40 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-on-surface">
                બોલીને ખર્ચ કે પેમેન્ટ લખો
              </h3>
              <button type="button" onClick={() => setShowVoice(false)}>
                <X className="h-5 w-5 text-on-surface-variant" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleMicToggle}
              className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-sm font-semibold ${
                listening
                  ? "animate-pulse bg-error text-white"
                  : "bg-voice-mic text-on-surface"
              }`}
            >
              {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              {listening ? "બંધ કરો" : "બોલવા માટે દબાવો"}
            </button>
            {voiceNote && (
              <p className="rounded-xl bg-mint-soft px-3 py-2 text-center text-xs text-primary">
                {voiceNote}
              </p>
            )}
            {pendingVoice && (
              <div className="space-y-2 rounded-xl border-2 border-primary bg-mint-soft/45 p-3">
                <p className="text-xs font-bold text-primary">
                  Confirm Before Saving
                </p>
                <input
                  type="text"
                  value={pendingVoice.title}
                  onChange={(e) =>
                    setPendingVoice((p) => (p ? { ...p, title: e.target.value } : p))
                  }
                  className="min-h-[38px] w-full rounded-lg border border-outline-variant bg-white px-2.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    value={pendingVoice.amount}
                    onChange={(e) =>
                      setPendingVoice((p) => (p ? { ...p, amount: e.target.value } : p))
                    }
                    className="min-h-[38px] rounded-lg border border-outline-variant bg-white px-2.5 font-mono text-xs"
                  />
                  <select
                    value={pendingVoice.vendorId}
                    onChange={(e) =>
                      setPendingVoice((p) => (p ? { ...p, vendorId: e.target.value } : p))
                    }
                    className="min-h-[38px] rounded-lg border border-outline-variant bg-white px-2 text-xs"
                  >
                    <option value="">No Vendor</option>
                    {activeVendorsList.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={confirmPendingVoice}
                    className="min-h-[42px] rounded-full bg-primary text-xs font-semibold text-white"
                  >
                    હા, સેવ કરો
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingVoice(null)}
                    className="min-h-[42px] rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface-variant"
                  >
                    રદ કરો
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 3. Vendor / Service-Provider Ledgers */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg text-on-surface">
                વેન્ડર ખાતાવહી (Vendors)
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                દૂધવાળા, કરિયાણા, ઇલેક્ટ્રિશિયન વગેરેના બાકી હિસાબ
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingVendor(null);
                setVName("");
                setVPhone("");
                setVNote("");
                setDuplicateWarning([]);
                setShowAddVendor((v) => !v);
              }}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full bg-primary px-3.5 text-xs font-semibold text-white"
            >
              {showAddVendor ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              {showAddVendor ? "બંધ" : "Add Vendor"}
            </button>
          </div>

          {/* Search & Archived toggle */}
          <div className="flex items-center gap-2">
            <div className="flex min-h-[42px] flex-1 items-center gap-2 rounded-full border border-outline-variant bg-white px-3.5">
              <Search className="h-4 w-4 text-on-surface-variant" />
              <input
                type="text"
                value={vendorSearch}
                onChange={(e) => setVendorSearch(e.target.value)}
                placeholder="વેન્ડર શોધો..."
                className="flex-1 bg-transparent text-xs outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className={`min-h-[42px] shrink-0 rounded-full border px-3 text-[11px] font-semibold ${
                showArchived
                  ? "border-secondary bg-saffron-soft text-secondary"
                  : "border-outline-variant bg-white text-on-surface-variant"
              }`}
            >
              Archived
            </button>
          </div>

          {/* Add / Edit Vendor Form (Name mandatory; Mobile & Note optional) */}
          {(showAddVendor || editingVendor) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitVendorSave(false);
              }}
              className="space-y-2.5 rounded-2xl border border-primary/25 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-on-surface">
                  {editingVendor ? `Edit ${editingVendor.name}` : "નવો વેન્ડર ઉમેરો"}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddVendor(false);
                    setEditingVendor(null);
                    setDuplicateWarning([]);
                  }}
                >
                  <X className="h-4 w-4 text-on-surface-variant" />
                </button>
              </div>
              <input
                type="text"
                required
                placeholder="નામ (ફરજિયાત — દા.ત., Ramesh Dudhwala)"
                value={vName}
                onChange={(e) => {
                  setVName(e.target.value);
                  setDuplicateWarning([]);
                }}
                className="min-h-[44px] w-full rounded-xl border border-outline-variant px-3 text-sm outline-none focus:border-primary"
              />
              <input
                type="tel"
                placeholder="મોબાઇલ નંબર (મરજિયાત)"
                value={vPhone}
                onChange={(e) => {
                  setVPhone(e.target.value);
                  setDuplicateWarning([]);
                }}
                className="min-h-[44px] w-full rounded-xl border border-outline-variant px-3 text-sm outline-none focus:border-primary"
              />
              <input
                type="text"
                placeholder="નોંધ (મરજિયાત — દા.ત., ₹65/લિટર)"
                value={vNote}
                onChange={(e) => setVNote(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-outline-variant px-3 text-sm outline-none focus:border-primary"
              />

              {duplicateWarning.length > 0 && (
                <div className="space-y-2 rounded-xl border border-secondary/40 bg-saffron-soft p-3 text-xs text-on-surface">
                  <p className="font-semibold text-secondary">
                    Similar vendor already exists: {duplicateWarning.map((d) => d.name).join(", ")}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    Are you sure this is a different person/business?
                  </p>
                  <button
                    type="button"
                    onClick={() => commitVendorSave(true)}
                    className="min-h-[38px] w-full rounded-full bg-secondary text-xs font-semibold text-white"
                  >
                    Yes, Save as Separate Vendor
                  </button>
                </div>
              )}

              <button
                type="submit"
                className="min-h-[44px] w-full rounded-full bg-primary text-xs font-semibold text-white"
              >
                {editingVendor ? "Update Vendor" : "Save Vendor"}
              </button>
            </form>
          )}

          {/* Vendor List */}
          {filteredVendors.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-primary/30 bg-white p-5 text-center">
              <p className="text-sm font-semibold text-on-surface">
                હજુ કોઈ વેન્ડર નથી
              </p>
              <p className="mt-1 text-xs text-on-surface-variant">
                દૂધવાળા, કરિયાણાની દુકાન કે ઇલેક્ટ્રિશિયનનું ખાતું રાખવા &ldquo;Add Vendor&rdquo; દબાવો.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredVendors.map((vendor) => {
                const ledger = calculateVendorLedger(vendor, state.expenses);
                const status = describeBalanceStatus(ledger.closingBalancePaise);
                return (
                  <button
                    key={vendor.id}
                    type="button"
                    onClick={() => {
                      setActiveVendorId(vendor.id);
                      setLedgerStart("");
                      setLedgerEnd("");
                      setTxFormType(null);
                    }}
                    className="flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border border-outline-variant/60 bg-white p-3.5 text-left shadow-card transition active:scale-[0.99]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-on-surface">
                          {vendor.name}
                        </span>
                        {vendor.archived && (
                          <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[10px] font-semibold text-secondary">
                            Archived
                          </span>
                        )}
                      </div>
                      {vendor.note && (
                        <p className="truncate text-[11px] text-on-surface-variant">
                          {vendor.note}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p
                          className={`font-mono text-sm font-bold tabular-nums ${
                            status.tone === "payable"
                              ? "text-error"
                              : status.tone === "credit"
                              ? "text-success"
                              : "text-on-surface-variant"
                          }`}
                        >
                          {formatInrFromPaise(Math.abs(ledger.closingBalancePaise))}
                        </p>
                        <p className="text-[10px] text-on-surface-variant">
                          {status.labelGu}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-on-surface-variant" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. Standalone Household Expenses (No Vendor) */}
        {standaloneExpenses.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-heading text-base text-on-surface">
              સામાન્ય ઘર ખર્ચ (વેન્ડર વગર)
            </h2>
            <div className="space-y-1.5">
              {standaloneExpenses.slice(0, 15).map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant/60 bg-white px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-on-surface">
                      {exp.title}
                    </p>
                    <p className="font-mono text-[10px] text-on-surface-variant">
                      {getLocalDateKeyFromIso(exp.date)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-primary tabular-nums">
                      {formatInrFromPaise(getEntryPaise(exp))}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTx(exp);
                        setEditTxTitle(exp.title);
                        setEditTxAmount(String(paiseToRupees(getEntryPaise(exp))));
                        setEditTxDate(getLocalDateKeyFromIso(exp.date));
                        setEditTxReason(exp.adjustmentReason || "");
                      }}
                      aria-label="Edit expense"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-mint-soft text-primary"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm("Delete this expense?")) {
                          deleteExpense(exp.id);
                        }
                      }}
                      aria-label="Delete expense"
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-error-container/70 text-on-error-container"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Individual Vendor Ledger Modal */}
      {activeVendor && activeLedger && (
        <div
          className="sangini-backdrop-enter fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => {
            setActiveVendorId(null);
            setTxFormType(null);
          }}
        >
          <div
            className="sangini-sheet-enter flex max-h-[90dvh] w-full max-w-[420px] flex-col rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-outline-variant/60 pb-3">
              <div className="min-w-0">
                <h2 className="truncate font-heading text-lg text-on-surface">
                  {activeVendor.name}
                </h2>
                <p className="text-[11px] text-on-surface-variant">
                  {activeVendor.phone ? `+${activeVendor.phone}` : "No mobile saved"}
                  {activeVendor.archived ? " • Archived" : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingVendor(activeVendor);
                    setVName(activeVendor.name);
                    setVPhone((activeVendor.phone || "").replace(/^91/, ""));
                    setVNote(activeVendor.note || "");
                    setActiveVendorId(null);
                  }}
                  aria-label="Edit vendor"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-mint-soft text-primary"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    archiveVendor(activeVendor.id, !activeVendor.archived);
                    showToast(
                      activeVendor.archived
                        ? `${activeVendor.name} restored.`
                        : `${activeVendor.name} archived. Ledger history retained.`
                    );
                  }}
                  aria-label={activeVendor.archived ? "Unarchive vendor" : "Archive vendor"}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-saffron-soft text-secondary"
                >
                  {activeVendor.archived ? (
                    <ArchiveRestore className="h-3.5 w-3.5" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteVendor(activeVendor)}
                  aria-label="Delete vendor"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-error-container/70 text-on-error-container"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveVendorId(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-background"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Balance Summary */}
            {(() => {
              const st = describeBalanceStatus(activeLedger.closingBalancePaise);
              return (
                <div className="my-3 rounded-2xl bg-background p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-on-surface-variant">
                      {st.labelGu} ({st.labelEn})
                    </span>
                    <span
                      className={`font-mono text-xl font-bold tabular-nums ${
                        st.tone === "payable"
                          ? "text-error"
                          : st.tone === "credit"
                          ? "text-success"
                          : "text-on-surface"
                      }`}
                    >
                      {formatInrFromPaise(Math.abs(activeLedger.closingBalancePaise))}
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 border-t border-outline-variant/60 pt-2 text-[10px]">
                    <div>
                      <p className="text-on-surface-variant">Charges</p>
                      <p className="font-mono font-semibold text-on-surface">
                        {formatInrFromPaise(activeLedger.totalChargesPaise)}
                      </p>
                    </div>
                    <div>
                      <p className="text-on-surface-variant">Payments</p>
                      <p className="font-mono font-semibold text-success">
                        {formatInrFromPaise(activeLedger.totalPaymentsPaise)}
                      </p>
                    </div>
                    <div>
                      <p className="text-on-surface-variant">Opening</p>
                      <p className="font-mono font-semibold text-on-surface">
                        {formatInrFromPaise(activeLedger.openingBalancePaise)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Primary Actions: Add Charge / Record Payment / Adjustment */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setTxFormType("vendor_charge")}
                className="min-h-[42px] rounded-full bg-primary px-2 text-[11px] font-semibold text-white"
              >
                + Charge
              </button>
              <button
                type="button"
                onClick={() => setTxFormType("vendor_payment")}
                className="min-h-[42px] rounded-full bg-voice-mic px-2 text-[11px] font-semibold text-on-surface"
              >
                + Payment
              </button>
              <button
                type="button"
                onClick={() => setTxFormType("adjustment")}
                className="min-h-[42px] rounded-full border border-outline-variant bg-white px-2 text-[11px] font-semibold text-on-surface"
              >
                ± Adjust
              </button>
            </div>

            {txFormType && (
              <form
                onSubmit={handleSaveLedgerTx}
                className="mt-2.5 space-y-2 rounded-xl border border-primary/25 bg-mint-soft/40 p-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    required
                    min={0.01}
                    step="0.01"
                    placeholder="Amount ₹"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="min-h-[38px] rounded-lg border border-outline-variant bg-white px-2.5 font-mono text-xs"
                  />
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="min-h-[38px] rounded-lg border border-outline-variant bg-white px-2 text-xs"
                  />
                </div>
                <input
                  type="text"
                  placeholder={
                    txFormType === "vendor_payment"
                      ? "Note (e.g., Cash paid)"
                      : "Description (e.g., Grocery purchase)"
                  }
                  value={txTitle}
                  onChange={(e) => setTxTitle(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-outline-variant bg-white px-2.5 text-xs"
                />
                {txFormType === "adjustment" && (
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={adjDirection}
                      onChange={(e) =>
                        setAdjDirection(e.target.value as AdjustmentDirection)
                      }
                      className="min-h-[36px] rounded-lg border border-outline-variant bg-white px-2 text-xs"
                    >
                      <option value="increase">Increase payable (+)</option>
                      <option value="decrease">Decrease payable (-)</option>
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Mandatory reason"
                      value={adjReason}
                      onChange={(e) => setAdjReason(e.target.value)}
                      className="min-h-[36px] rounded-lg border border-outline-variant bg-white px-2 text-xs"
                    />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="submit"
                    className="min-h-[38px] rounded-full bg-primary text-xs font-semibold text-white"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxFormType(null)}
                    className="min-h-[38px] rounded-full border border-outline-variant bg-white text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {/* Date Range Filter */}
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <label className="text-[10px] text-on-surface-variant">
                From
                <input
                  type="date"
                  value={ledgerStart}
                  onChange={(e) => setLedgerStart(e.target.value)}
                  className="mt-0.5 min-h-[32px] w-full rounded-lg border border-outline-variant px-2 text-[11px]"
                />
              </label>
              <label className="text-[10px] text-on-surface-variant">
                To
                <input
                  type="date"
                  value={ledgerEnd}
                  onChange={(e) => setLedgerEnd(e.target.value)}
                  className="mt-0.5 min-h-[32px] w-full rounded-lg border border-outline-variant px-2 text-[11px]"
                />
              </label>
            </div>

            {/* Transaction Rows */}
            <div className="mt-2.5 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {activeLedger.rows.length === 0 ? (
                <p className="rounded-xl bg-background p-4 text-center text-xs text-on-surface-variant">
                  No transactions in this range.
                </p>
              ) : (
                [...activeLedger.rows].reverse().map((row) => (
                  <div
                    key={row.entry.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-outline-variant/60 bg-background px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-on-surface">
                        {row.entry.title}
                      </p>
                      <p className="text-[10px] text-on-surface-variant">
                        {row.localDateKey} •{" "}
                        {row.type === "vendor_payment"
                          ? "Payment"
                          : row.type === "adjustment"
                          ? `Adj: ${row.entry.adjustmentReason || ""}`
                          : "Charge"}
                        {" • Bal: "}
                        {formatInrFromPaise(row.runningBalancePaise)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          row.type === "vendor_payment"
                            ? "text-success"
                            : "text-error"
                        }`}
                      >
                        {row.type === "vendor_payment" ? "-" : "+"}
                        {formatInrFromPaise(row.amountPaise)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTx(row.entry);
                          setEditTxTitle(row.entry.title);
                          setEditTxAmount(String(paiseToRupees(row.amountPaise)));
                          setEditTxDate(row.localDateKey);
                          setEditTxReason(row.entry.adjustmentReason || "");
                        }}
                        aria-label="Edit transaction"
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-primary"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm("Delete this transaction?")) {
                            deleteExpense(row.entry.id);
                          }
                        }}
                        aria-label="Delete transaction"
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-error"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={handleOpenWhatsAppPreview}
              className="mt-3 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-voice-mic text-xs font-semibold text-on-surface"
            >
              <MessageCircle className="h-4 w-4" />
              Share Ledger on WhatsApp
            </button>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {editingTx && (
        <div
          className="sangini-backdrop-enter fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setEditingTx(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const num = Number(editTxAmount);
              if (!Number.isFinite(num) || num <= 0) return;
              const paise = rupeesToPaise(num);
              updateExpense(editingTx.id, {
                title: editTxTitle.trim() || editingTx.title,
                amount: paiseToRupees(paise),
                amountPaise: paise,
                date: editTxDate
                  ? `${editTxDate}T12:00:00.000Z`
                  : editingTx.date,
                adjustmentReason: editTxReason.trim() || undefined,
              });
              setEditingTx(null);
              showToast("Transaction updated & balance recalculated.");
            }}
            className="sangini-sheet-enter w-full max-w-[380px] space-y-2.5 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-heading text-base text-on-surface">
              Edit Transaction
            </h3>
            <input
              type="text"
              required
              value={editTxTitle}
              onChange={(e) => setEditTxTitle(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-outline-variant px-3 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                value={editTxAmount}
                onChange={(e) => setEditTxAmount(e.target.value)}
                className="min-h-[40px] rounded-xl border border-outline-variant px-3 font-mono text-xs"
              />
              <input
                type="date"
                value={editTxDate}
                onChange={(e) => setEditTxDate(e.target.value)}
                className="min-h-[40px] rounded-xl border border-outline-variant px-2 text-xs"
              />
            </div>
            {getEntryType(editingTx) === "adjustment" && (
              <input
                type="text"
                required
                placeholder="Adjustment reason"
                value={editTxReason}
                onChange={(e) => setEditTxReason(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-outline-variant px-3 text-xs"
              />
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="submit"
                className="min-h-[42px] rounded-full bg-primary text-xs font-semibold text-white"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="min-h-[42px] rounded-full border border-outline-variant text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* WhatsApp Share Preview Modal (manual user send ONLY!) */}
      {waPreviewText && activeVendor && (
        <div
          className="sangini-backdrop-enter fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setWaPreviewText(null)}
        >
          <div
            className="sangini-sheet-enter w-full max-w-[400px] space-y-3 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base text-primary">
                WhatsApp Ledger Preview
              </h3>
              <button type="button" onClick={() => setWaPreviewText(null)}>
                <X className="h-5 w-5 text-on-surface-variant" />
              </button>
            </div>
            <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-outline-variant bg-background p-3 font-sans text-xs leading-relaxed text-on-surface">
              {waPreviewText}
            </pre>
            {!activeVendor.phone && (
              <p className="text-[11px] text-on-surface-variant">
                No mobile number saved — WhatsApp will let you pick a contact manually.
              </p>
            )}
            <a
              href={buildWhatsAppLedgerShareUrl(waPreviewText, activeVendor.phone)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setWaPreviewText(null)}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-voice-mic text-xs font-semibold text-on-surface"
            >
              <MessageCircle className="h-4 w-4" />
              Open in WhatsApp to Send
            </a>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
