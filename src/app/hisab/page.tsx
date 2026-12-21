"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  MessageCircle,
  Pencil,
  Plus,
  Share2,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { buildHisabShareText, openWhatsApp } from "@/lib/whatsapp";
import { BottomNav } from "@/components/BottomNav";
import type { AttendanceStatus, ExpenseCategory, VendorContact } from "@/types/sangini";

const CATEGORIES: ExpenseCategory[] = ["Milk", "Kirana", "Maid", "Veggies", "Bills", "Other"];

export default function GharHisabPage() {
  const {
    state,
    addExpense,
    updateExpense,
    deleteExpense,
    setMaidAttendance,
    addVendor,
    monthlyTotal,
    categoryTotals,
  } = useSangini();
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("Milk");
  const [selectedVendor, setSelectedVendor] = useState<VendorContact | null>(null);
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [vName, setVName] = useState("");
  const [vRole, setVRole] = useState("");
  const [vCategory, setVCategory] = useState<VendorContact["category"]>("Maid");
  const [vPhone, setVPhone] = useState("");
  const [vNote, setVNote] = useState("");

  const VENDOR_EMOJI: Record<VendorContact["category"], string> = {
    Milk: "🥛",
    Maid: "🧹",
    Kirana: "🛒",
    Laundry: "🧺",
    Plumber: "🔧",
    Tailor: "🧵",
    Parlor: "💅",
    Electrician: "⚡",
  };

  const handleAddVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vName.trim()) return;
    addVendor({
      name: vName.trim(),
      role: vRole.trim() || `${vCategory} Staff / Vendor`,
      category: vCategory,
      phone: vPhone.replace(/[^\d]/g, "") || "919898633773",
      emoji: VENDOR_EMOJI[vCategory] || "👤",
      statusNote: vNote.trim() || "Added by you",
      quickMessage: `Namaste ${vName.trim()}, `,
    });
    setVName("");
    setVRole("");
    setVPhone("");
    setVNote("");
    setShowAddVendor(false);
  };

  const OTHERS_VENDOR: VendorContact = {
    id: "v-others",
    name: "Others (પરચુરણ ખર્ચ)",
    role: "Misc, Repairs, Bills & Other Expenses",
    phone: "",
    category: "Kirana",
    quickMessage: "",
    emoji: "📒",
    statusNote: "All miscellaneous expenses",
  };

  const getVendorEntries = (vendor: VendorContact) => {
    if (vendor.id === "v-others") {
      return state.expenses.filter(
        (exp) =>
          exp.vendorName === "Others" ||
          (!exp.vendorName && (exp.category === "Other" || exp.category === "Bills"))
      );
    }
    const firstWord = vendor.name.toLowerCase().split(" ")[0];
    return state.expenses.filter((exp) => {
      if (exp.vendorName) {
        return exp.vendorName === vendor.name;
      }
      const expTitle = exp.title.toLowerCase();
      if (expTitle.includes(firstWord)) return true;
      if (vendor.category === "Milk" && exp.category === "Milk") return true;
      if (vendor.category === "Kirana" && exp.category === "Kirana") return true;
      if (vendor.category === "Maid" && exp.category === "Maid") return true;
      if (vendor.category === "Laundry" && expTitle.includes("laundry")) return true;
      if (vendor.category === "Plumber" && expTitle.includes("plumb")) return true;
      if (vendor.category === "Tailor" && expTitle.includes("tailor")) return true;
      if (vendor.category === "Parlor" && expTitle.includes("parlor")) return true;
      if (vendor.category === "Electrician" && expTitle.includes("electr")) return true;
      return false;
    });
  };

  const formatEntryTimestamp = (iso: string) => {
    try {
      const d = new Date(iso);
      const datePart = d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
      const timePart = d.toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
      return `${datePart} • ${timePart}`;
    } catch {
      return iso;
    }
  };

  const handleShareVendorTally = (vendor: VendorContact) => {
    const entries = getVendorEntries(vendor);
    const total = entries.reduce((sum, e) => sum + e.amount, 0);
    const lines =
      entries.length > 0
        ? entries
            .map(
              (e) =>
                `• ${formatEntryTimestamp(e.date)} — ${e.title}: ₹${e.amount.toLocaleString(
                  "en-IN"
                )}`
            )
            .join("\n")
        : "• No entries logged yet.";
    const msg = `Namaste ${vendor.name},\nSharing my Sangini Ghar Hisab tally (${monthLabel}) to cross-check:\n\n${lines}\n\n*Total Logged: ₹${total.toLocaleString(
      "en-IN"
    )}*\nPlease confirm if this matches your record. Thank you!`;
    openWhatsApp(msg, vendor.phone);
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayAtt =
    state.maidAttendance.find(
      (a) => a.maidName === "Sunita Didi" && a.date === todayIso
    )?.status || "present";
  const presentCount = state.maidAttendance.filter((a) => a.status === "present").length;
  const absentCount = state.maidAttendance.filter((a) => a.status === "absent").length;
  const halfCount = state.maidAttendance.filter((a) => a.status === "half_day").length;

  const monthLabel = new Date().toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;
    addExpense({
      title: title.trim(),
      amount: Math.round(num),
      category,
      source: "manual",
    });
    setTitle("");
    setAmount("");
    setShowAdd(false);
  };

  const handleShareHisab = () => {
    const text = buildHisabShareText(
      state.profile.name,
      monthLabel,
      monthlyTotal,
      categoryTotals
    );
    openWhatsApp(text);
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between bg-primary px-4 py-3 text-on-primary shadow-md">
        <div className="flex items-center gap-2.5">
          <Link
            href="/chat"
            aria-label="Back to Chat"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-container"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="font-heading text-lg leading-tight">Ghar Hisab</h1>
            <p className="text-[11px] text-on-primary-container">{monthLabel}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-voice-mic px-3 text-xs font-semibold text-white transition active:scale-95"
        >
          <Plus className="h-4 w-4" />
          Add
        </button>
      </header>

      <main className="flex-1 space-y-4 p-4 pb-28">
        {/* Live Monthly Total Card (crisp white Stitch style) */}
        <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs text-on-surface-variant">{monthLabel} Household Total</p>
              <p className="mt-0.5 font-heading text-[28px] leading-tight text-primary tabular-nums">
                ₹{monthlyTotal.toLocaleString("en-IN")}
              </p>
            </div>
            <span className="rounded-full bg-mint-soft px-3 py-1 text-xs font-medium text-success">
              Under Budget
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-outline-variant pt-3">
            {["Milk", "Kirana", "Maid"].map((cat) => (
              <div key={cat}>
                <p className="text-[11px] text-on-surface-variant">{cat}</p>
                <p className="font-mono text-sm font-semibold text-on-surface tabular-nums">
                  ₹{(categoryTotals[cat] || 0).toLocaleString("en-IN")}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={handleShareHisab}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-white transition active:scale-95"
            >
              <Share2 className="h-4 w-4" />
              WhatsApp Hisab Card
            </button>
            <a
              href={`upi://pay?pa=patel.kirana@upi&pn=${encodeURIComponent(
                "Patel Kirana"
              )}&am=${categoryTotals["Kirana"] || 500}&cu=INR&tn=${encodeURIComponent(
                `Ghar Hisab ${monthLabel}`
              )}`}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full bg-saffron-soft px-3.5 text-xs font-semibold text-secondary transition active:scale-95"
            >
              <Wallet className="h-4 w-4" />
              Pay UPI
            </a>
          </div>
        </section>

        {/* Maid Attendance Tracker (PRD: hisab_entries maid_attendance) */}
        <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-on-surface">
                Sunita Didi — Maid Attendance
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                Logged: {presentCount} Present • {halfCount} Half • {absentCount} Absent
              </p>
            </div>
            <span className="rounded-full bg-mint-soft px-2.5 py-0.5 text-[10px] font-semibold text-primary">
              Today
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {(
              [
                { id: "present", label: "Present", cls: "bg-mint-soft text-success border-success/40" },
                { id: "half_day", label: "Half Day", cls: "bg-saffron-soft text-secondary border-secondary/40" },
                { id: "absent", label: "Absent", cls: "bg-error-container text-on-error-container border-error/40" },
              ] as { id: AttendanceStatus; label: string; cls: string }[]
            ).map((opt) => {
              const active = todayAtt === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMaidAttendance("Sunita Didi", todayIso, opt.id)}
                  className={`min-h-[40px] rounded-xl border text-xs font-semibold transition active:scale-95 ${
                    active
                      ? opt.cls
                      : "border-outline-variant bg-surface-container-low text-on-surface-variant"
                  }`}
                >
                  {active ? `✓ ${opt.label}` : opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Add Entry Form (Inline Drawer) */}
        {showAdd && (
          <form
            onSubmit={handleAdd}
            className="rounded-2xl border border-primary/20 bg-surface-container-lowest p-4 shadow-card"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-base text-on-surface">Add Manual Entry</h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="text-on-surface-variant"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2.5">
              <input
                type="text"
                required
                placeholder="e.g., Amul Milk 2L"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="touch-target w-full rounded-xl border border-outline-variant px-3.5 text-sm outline-none focus:border-primary"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="₹ Amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="touch-target w-32 rounded-xl border border-outline-variant px-3.5 font-mono text-sm outline-none focus:border-primary"
                />
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="touch-target flex-1 rounded-xl border border-outline-variant bg-white px-3 text-sm outline-none focus:border-primary"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="touch-target w-full rounded-xl bg-primary text-sm font-semibold text-white transition active:scale-95"
              >
                Save Expense (+5 Coins)
              </button>
            </div>
          </form>
        )}

        {/* Recent Entries */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg text-on-surface">Recent Entries</h2>
            <span className="text-xs text-on-surface-variant">
              {state.expenses.length} items
            </span>
          </div>

          {state.expenses.length === 0 ? (
            <div className="rounded-2xl bg-surface-container-lowest p-6 text-center text-sm text-on-surface-variant shadow-card">
              No entries yet. Tap &ldquo;+ Add&rdquo; or use the voice mic in Chat!
            </div>
          ) : (
            <div className="space-y-2">
              {state.expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-surface-container-lowest px-3.5 py-3 shadow-card"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-on-surface">
                      {exp.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-on-surface-variant">
                      <span className="rounded bg-mint-soft px-1.5 py-0.5 font-semibold text-primary">
                        {exp.category}
                      </span>{" "}
                      • {exp.source === "voice" || exp.source === "chip" ? "🎙️ Voice" : "✍️ Manual"} •{" "}
                      {new Date(exp.date).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-primary tabular-nums">
                      ₹{exp.amount.toLocaleString("en-IN")}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteExpense(exp.id)}
                      aria-label="Delete entry"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-error-container/50 text-error transition active:scale-95"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Local Vendor Hub */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg text-on-surface">Local Vendor &amp; Staff Hub</h2>
              <p className="text-xs text-on-surface-variant">
                Tap any name to view timestamped tally &amp; history.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddVendor((v) => !v)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-primary px-3 text-[11px] font-semibold text-white transition active:scale-95"
            >
              {showAddVendor ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {showAddVendor ? "Close" : "Add Staff / Vendor"}
            </button>
          </div>

          {showAddVendor && (
            <form
              onSubmit={handleAddVendor}
              className="space-y-2.5 rounded-2xl border border-primary/25 bg-surface-container-lowest p-4 shadow-sm"
            >
              <h3 className="text-sm font-semibold text-on-surface">
                Add New Staff or Vendor
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Name (e.g., Kanta Ben)"
                  value={vName}
                  onChange={(e) => setVName(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-outline-variant px-3 text-xs outline-none focus:border-primary"
                />
                <input
                  type="text"
                  placeholder="Role (e.g., Cook / Driver)"
                  value={vRole}
                  onChange={(e) => setVRole(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-outline-variant px-3 text-xs outline-none focus:border-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={vCategory}
                  onChange={(e) =>
                    setVCategory(e.target.value as VendorContact["category"])
                  }
                  className="min-h-[42px] rounded-xl border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
                >
                  <option value="Maid">Maid / Staff</option>
                  <option value="Milk">Milk</option>
                  <option value="Kirana">Kirana</option>
                  <option value="Laundry">Laundry</option>
                  <option value="Plumber">Plumber</option>
                  <option value="Tailor">Tailor</option>
                  <option value="Parlor">Parlor</option>
                  <option value="Electrician">Electrician</option>
                </select>
                <input
                  type="tel"
                  placeholder="WhatsApp (91...)"
                  value={vPhone}
                  onChange={(e) => setVPhone(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-outline-variant px-3 text-xs outline-none focus:border-primary"
                />
              </div>
              <input
                type="text"
                placeholder="Rate / Note (e.g., ₹4,000/month • 8 AM)"
                value={vNote}
                onChange={(e) => setVNote(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-outline-variant px-3 text-xs outline-none focus:border-primary"
              />
              <button
                type="submit"
                className="min-h-[42px] w-full rounded-full bg-primary text-xs font-semibold text-white transition active:scale-95"
              >
                Save Staff / Vendor
              </button>
            </form>
          )}

          <div className="space-y-2">
            {state.vendors.map((v) => {
              const vEntries = getVendorEntries(v);
              const vTotal = vEntries.reduce((sum, e) => sum + e.amount, 0);
              return (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-3.5 shadow-card"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedVendor(v)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left transition active:scale-[0.98]"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-saffron-soft text-2xl">
                      {v.emoji}
                    </div>
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-1 truncate text-sm font-semibold text-on-surface hover:text-primary">
                        <span className="truncate">{v.name}</span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                      </h3>
                      <p className="truncate text-[11px] text-on-surface-variant">{v.role}</p>
                      <p className="truncate text-[10px] font-medium text-primary">
                        {vEntries.length > 0
                          ? `${vEntries.length} ${
                              vEntries.length === 1 ? "entry" : "entries"
                            } • ₹${vTotal.toLocaleString("en-IN")} (Tap to tally)`
                          : `${v.statusNote} (Tap to view)`}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => openWhatsApp(v.quickMessage, v.phone)}
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-full bg-voice-mic px-3 text-xs font-semibold text-white shadow-sm transition active:scale-95"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </button>
                </div>
              );
            })}

            {/* Dedicated Clickable "Others (પરચુરણ ખર્ચ)" Card */}
            {(() => {
              const otherEntries = getVendorEntries(OTHERS_VENDOR);
              const otherTotal = otherEntries.reduce((sum, e) => sum + e.amount, 0);
              return (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-secondary/35 bg-saffron-soft/45 p-3.5 shadow-card">
                  <button
                    type="button"
                    onClick={() => setSelectedVendor(OTHERS_VENDOR)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left transition active:scale-[0.98]"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-primary shadow-sm">
                      <Wallet className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-1 truncate text-sm font-semibold text-on-surface hover:text-primary">
                        <span className="truncate">{OTHERS_VENDOR.name}</span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-secondary" />
                      </h3>
                      <p className="truncate text-[11px] text-on-surface-variant">
                        {OTHERS_VENDOR.role}
                      </p>
                      <p className="truncate font-mono text-[11px] font-semibold text-secondary tabular-nums">
                        {otherEntries.length}{" "}
                        {otherEntries.length === 1 ? "entry" : "entries"} • ₹
                        {otherTotal.toLocaleString("en-IN")} (Tap to view)
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVendor(OTHERS_VENDOR)}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-full bg-secondary px-3 text-xs font-semibold text-white shadow-sm transition active:scale-95"
                  >
                    View
                  </button>
                </div>
              );
            })()}
          </div>
        </section>
      </main>

      {/* Vendor Tally & Timestamped History Modal */}
      {selectedVendor && (() => {
        const entries = getVendorEntries(selectedVendor);
        const total = entries.reduce((sum, e) => sum + e.amount, 0);
        return (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
            onClick={() => setSelectedVendor(null)}
          >
            <div
              className="flex max-h-[82vh] w-full max-w-[420px] flex-col rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-2 border-b border-outline-variant/60 pb-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-saffron-soft text-2xl">
                    {selectedVendor.emoji}
                  </div>
                  <div>
                    <h2 className="font-heading text-lg leading-tight text-on-surface">
                      {selectedVendor.name}
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                      {selectedVendor.role} • {monthLabel} Tally
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedVendor(null)}
                  aria-label="Close tally"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Total Summary Strip */}
              <div className="my-3 flex items-center justify-between rounded-xl bg-mint-soft px-3.5 py-2.5">
                <div>
                  <p className="text-[11px] font-medium text-on-surface-variant">
                    Total Logged ({entries.length} {entries.length === 1 ? "entry" : "entries"})
                  </p>
                  <p className="font-mono text-xl font-bold text-primary tabular-nums">
                    ₹{total.toLocaleString("en-IN")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTitle(`${selectedVendor.name} — `);
                    setCategory(
                      selectedVendor.category === "Milk" ||
                        selectedVendor.category === "Kirana" ||
                        selectedVendor.category === "Maid"
                        ? selectedVendor.category
                        : "Other"
                    );
                    setSelectedVendor(null);
                    setShowAdd(true);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-primary px-3 text-[11px] font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Entry
                </button>
              </div>

              {/* Scrollable Timestamped Entries */}
              <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
                {entries.length === 0 ? (
                  <div className="rounded-xl bg-surface-container-low p-5 text-center text-xs text-on-surface-variant">
                    No entries logged for {selectedVendor.name} yet. Tap &ldquo;+ Add Entry&rdquo; above or log via voice in Chat.
                  </div>
                ) : (
                  entries.map((exp) => {
                    const isEditing = editingEntryId === exp.id;
                    return (
                      <div
                        key={exp.id}
                        className="rounded-xl border border-outline-variant/60 bg-background px-3 py-2.5"
                      >
                        {isEditing ? (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full rounded-lg border border-outline-variant bg-white px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                            />
                            <div className="flex gap-2">
                              <input
                                type="number"
                                value={editAmount}
                                onChange={(e) => setEditAmount(e.target.value)}
                                className="w-24 rounded-lg border border-outline-variant bg-white px-2.5 py-1.5 font-mono text-xs outline-none focus:border-primary"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const num = Number(editAmount);
                                  if (Number.isFinite(num) && num > 0) {
                                    updateExpense(exp.id, {
                                      title: editTitle.trim() || exp.title,
                                      amount: Math.round(num),
                                    });
                                  }
                                  setEditingEntryId(null);
                                }}
                                className="flex-1 rounded-lg bg-primary text-xs font-semibold text-white"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingEntryId(null)}
                                className="rounded-lg bg-surface-container px-2.5 text-xs text-on-surface-variant"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-on-surface">
                                {exp.title}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-on-surface-variant">
                                <Clock className="h-3 w-3 shrink-0 text-primary" />
                                <span className="tabular-nums">
                                  {formatEntryTimestamp(exp.date)}
                                </span>
                              </p>
                              <p className="mt-0.5 text-[10px] font-medium text-secondary">
                                {exp.source === "voice" || exp.source === "chip"
                                  ? "Voice Logged"
                                  : "Manual Entry"}{" "}
                                • {exp.category}
                              </p>
                            </div>
                            <div className="flex shrink-0 flex-col items-end gap-1.5">
                              <span className="font-mono text-sm font-bold text-primary tabular-nums">
                                ₹{exp.amount.toLocaleString("en-IN")}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label="Edit entry"
                                  onClick={() => {
                                    setEditingEntryId(exp.id);
                                    setEditTitle(exp.title);
                                    setEditAmount(String(exp.amount));
                                  }}
                                  className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-outline-variant bg-white px-2 text-[10px] font-semibold text-primary"
                                >
                                  <Pencil className="h-3 w-3" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  aria-label="Delete entry"
                                  onClick={() => deleteExpense(exp.id)}
                                  className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-error-container px-2 text-[10px] font-semibold text-on-error-container"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Delete
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Maid Attendance History inside Sunita Didi's Tally */}
                {selectedVendor.category === "Maid" && state.maidAttendance.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-outline-variant/60 pt-3">
                    <p className="text-xs font-semibold text-on-surface">
                      Attendance Record ({state.maidAttendance.length} days logged)
                    </p>
                    {state.maidAttendance.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between rounded-lg bg-surface-container-low px-3 py-2 text-xs"
                      >
                        <span className="font-mono text-on-surface tabular-nums">
                          {att.date}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                            att.status === "present"
                              ? "bg-mint-soft text-success"
                              : att.status === "half_day"
                              ? "bg-saffron-soft text-secondary"
                              : "bg-error-container text-on-error-container"
                          }`}
                        >
                          {att.status === "half_day" ? "Half Day" : att.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Share Tally Button */}
              <button
                type="button"
                onClick={() => handleShareVendorTally(selectedVendor)}
                className="touch-target mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-voice-mic px-4 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98]"
              >
                <MessageCircle className="h-4 w-4" />
                Send Tally to {selectedVendor.name.split(" ")[0]} on WhatsApp
              </button>
            </div>
          </div>
        );
      })()}

      <BottomNav />
    </div>
  );
}
