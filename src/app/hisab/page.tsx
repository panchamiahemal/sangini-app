"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Clock,
  Droplet,
  FolderCog,
  Heart,
  MessageCircle,
  Mic,
  MicOff,
  Milk,
  Pencil,
  Phone,
  Plus,
  Scissors,
  Share2,
  Shirt,
  ShoppingBag,
  Sparkles,
  Split,
  Trash2,
  UserCheck,
  Wallet,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { getTodayIsoDate } from "@/lib/memoryProfiler";
import { getLocalDateKeyFromIso } from "@/lib/groceryList";
import { buildHisabShareText, openWhatsApp } from "@/lib/whatsapp";
import { parseMultilingualInput, LANG_PACKS } from "@/lib/i18n";
import {
  isSpeechRecognitionSupported,
  startVoiceRecognition,
} from "@/lib/speech";
import { BottomNav } from "@/components/BottomNav";
import { SectionGuidanceTip } from "@/components/guidance/SectionGuidanceTip";
import type {
  AttendanceStatus,
  ExpenseCategory,
  ExpenseEntry,
  VendorContact,
  VendorGroup,
  VendorGroupIcon,
} from "@/types/sangini";

const GROUP_ICON_OPTIONS: { key: VendorGroupIcon; label: string }[] = [
  { key: "milk", label: "Milk" },
  { key: "maid", label: "Staff" },
  { key: "kirana", label: "Store" },
  { key: "laundry", label: "Laundry" },
  { key: "plumber", label: "Repair" },
  { key: "tailor", label: "Tailor" },
  { key: "parlor", label: "Care" },
  { key: "electrician", label: "Power" },
  { key: "book", label: "Tuition" },
  { key: "heart", label: "Medical" },
  { key: "droplet", label: "Water" },
  { key: "wallet", label: "Other" },
];

function GroupIcon({ icon, className = "h-4 w-4" }: { icon: VendorGroupIcon; className?: string }) {
  switch (icon) {
    case "milk":
      return <Milk className={className} />;
    case "maid":
      return <UserCheck className={className} />;
    case "kirana":
      return <ShoppingBag className={className} />;
    case "laundry":
      return <Shirt className={className} />;
    case "plumber":
      return <Wrench className={className} />;
    case "tailor":
      return <Scissors className={className} />;
    case "parlor":
      return <Sparkles className={className} />;
    case "electrician":
      return <Zap className={className} />;
    case "book":
      return <BookOpen className={className} />;
    case "heart":
      return <Heart className={className} />;
    case "droplet":
      return <Droplet className={className} />;
    case "wallet":
    default:
      return <Wallet className={className} />;
  }
}

const OTHERS_OPTION = "Others";

function categoryForVendor(
  vendorName: string,
  vendors: VendorContact[]
): ExpenseCategory {
  if (vendorName === OTHERS_OPTION) return "Other";
  const found = vendors.find((v) => v.name === vendorName);
  if (!found) return "Other";
  if (found.category === "Milk" || found.category === "Kirana" || found.category === "Maid") {
    return found.category;
  }
  return "Other";
}

export default function GharHisabPage() {
  const {
    state,
    addExpense,
    updateExpense,
    deleteExpense,
    splitExpense,
    setMaidAttendance,
    addVendorGroup,
    updateVendorGroup,
    deleteVendorGroup,
    addVendor,
    updateVendor,
    updateVendorPhone,
    deleteVendor,
    monthlyTotal,
    todayTotal,
    categoryTotals,
  } = useSangini();

  // Manage Groups modal state
  const [showGroupManager, setShowGroupManager] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupIcon, setNewGroupIcon] = useState<VendorGroupIcon>("droplet");
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState("");
  const [editGroupIcon, setEditGroupIcon] = useState<VendorGroupIcon>("wallet");
  const [deletingGroup, setDeletingGroup] = useState<VendorGroup | null>(null);

  // Edit / Delete Vendor modal state
  const [editingVendor, setEditingVendor] = useState<VendorContact | null>(null);
  const [evName, setEvName] = useState("");
  const [evCategory, setEvCategory] = useState("");
  const [evPhone, setEvPhone] = useState("");
  const [evNote, setEvNote] = useState("");
  const [deletingVendor, setDeletingVendor] = useState<VendorContact | null>(null);

  const openEditVendor = (v: VendorContact) => {
    setEditingVendor(v);
    setEvName(v.name);
    setEvCategory(v.category);
    setEvPhone((v.phone || "").replace(/^91/, ""));
    setEvNote(v.statusNote || "");
  };

  const handleSaveEditVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVendor || !evName.trim()) return;
    updateVendor(editingVendor.id, {
      name: evName.trim(),
      category: evCategory || "Others",
      phone: evPhone,
      statusNote: evNote.trim(),
    });
    if (selectedVendor?.id === editingVendor.id) {
      const digits = evPhone.replace(/[^\d]/g, "");
      setSelectedVendor({
        ...editingVendor,
        name: evName.trim(),
        category: evCategory || "Others",
        phone: digits.length === 10 ? `91${digits}` : digits,
        statusNote: evNote.trim(),
      });
    }
    setEditingVendor(null);
    showToast("Vendor updated across all linked entries.");
  };

  const handleAddGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    addVendorGroup(newGroupName.trim(), newGroupIcon);
    setNewGroupName("");
    showToast("New group added.");
  };

  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [manualVendor, setManualVendor] = useState<string>(OTHERS_OPTION);

  // Voice entry drawer directly on /hisab
  const [showVoicePanel, setShowVoicePanel] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const stopRecRef = useRef<(() => void) | null>(null);

  // Vendor Tally modal
  const [selectedVendor, setSelectedVendor] = useState<VendorContact | null>(null);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editVendorName, setEditVendorName] = useState<string>(OTHERS_OPTION);

  // Split Bill state
  const [splittingEntry, setSplittingEntry] = useState<ExpenseEntry | null>(null);
  const [splitRows, setSplitRows] = useState<{ vendorName: string; amount: string }[]>([]);

  // WhatsApp Number Setup modal
  const [phoneModalVendor, setPhoneModalVendor] = useState<VendorContact | null>(null);
  const [phoneDraft, setPhoneDraft] = useState("");
  const [phoneModalAction, setPhoneModalAction] = useState<"tally" | "quick" | "save">(
    "tally"
  );

  // Add Staff / Vendor form
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [vName, setVName] = useState("");
  const [vRole, setVRole] = useState("");
  const [vCategory, setVCategory] = useState<VendorContact["category"]>("Maid");
  const [vPhone, setVPhone] = useState("");
  const [vNote, setVNote] = useState("");

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const langPack = LANG_PACKS[state.profile.language] || LANG_PACKS.en;
  const monthLabel = new Date().toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const todayIso = getTodayIsoDate();
  const todayAtt =
    state.maidAttendance.find(
      (a) => a.maidName === "Sunita Didi" && a.date === todayIso
    )?.status || "present";
  const presentCount = state.maidAttendance.filter((a) => a.status === "present").length;
  const absentCount = state.maidAttendance.filter((a) => a.status === "absent").length;
  const halfCount = state.maidAttendance.filter((a) => a.status === "half_day").length;

  const OTHERS_VENDOR: VendorContact = {
    id: "v-others",
    name: "Others (પરચુરણ ખર્ચ)",
    role: "Misc, Repairs, Bills & Other Expenses",
    phone: "",
    category: "Kirana",
    quickMessage: "",
    emoji: "O",
    statusNote: "All miscellaneous expenses",
  };

  const getVendorEntries = (vendor: VendorContact) => {
    if (vendor.id === "v-others") {
      return state.expenses.filter(
        (exp) =>
          exp.vendorName === OTHERS_OPTION ||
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

  const inferVendorName = (exp: ExpenseEntry): string => {
    if (exp.vendorName) return exp.vendorName;
    if (exp.category === "Milk") return "Ramesh Dudhwala";
    if (exp.category === "Kirana") return "Patel Kirana Store";
    if (exp.category === "Maid") return "Sunita Didi";
    return OTHERS_OPTION;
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

  const buildVendorTallyMessage = (vendor: VendorContact) => {
    const entries = getVendorEntries(vendor);
    const total = entries.reduce((sum, e) => sum + e.amount, 0);
    const lines =
      entries.length > 0
        ? entries
            .map(
              (e) =>
                `- ${formatEntryTimestamp(e.date)} — ${e.title}: Rs ${e.amount.toLocaleString(
                  "en-IN"
                )}`
            )
            .join("\n")
        : "- No entries logged yet.";
    return `Namaste ${vendor.name},\nSharing my Sangini Ghar Hisab tally (${monthLabel}) to cross-check:\n\n${lines}\n\nTotal Logged: Rs ${total.toLocaleString(
      "en-IN"
    )}\nPlease confirm if this matches your record. Thank you.`;
  };

  const triggerVendorWhatsApp = (vendor: VendorContact, mode: "tally" | "quick") => {
    if (vendor.id === "v-others") {
      openWhatsApp(buildVendorTallyMessage(vendor));
      return;
    }
    const cleanPhone = (vendor.phone || "").replace(/[^\d]/g, "");
    if (!cleanPhone) {
      setPhoneModalVendor(vendor);
      setPhoneDraft("");
      setPhoneModalAction(mode);
      return;
    }
    if (mode === "tally") {
      openWhatsApp(buildVendorTallyMessage(vendor), cleanPhone);
    } else {
      openWhatsApp(vendor.quickMessage || `Namaste ${vendor.name}, `, cleanPhone);
    }
  };

  const handleSaveVendorPhone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneModalVendor) return;
    const digits = phoneDraft.replace(/[^\d]/g, "");
    if (digits.length < 10) {
      showToast("Please enter a valid 10-digit WhatsApp number.");
      return;
    }
    const fullNumber = digits.length === 10 ? `91${digits}` : digits;
    updateVendorPhone(phoneModalVendor.id, fullNumber);
    const updatedVendor = { ...phoneModalVendor, phone: fullNumber };
    if (selectedVendor?.id === updatedVendor.id) {
      setSelectedVendor(updatedVendor);
    }
    setPhoneModalVendor(null);
    setPhoneDraft("");
    showToast(`Saved WhatsApp number for ${updatedVendor.name}`);
    if (phoneModalAction === "tally") {
      openWhatsApp(buildVendorTallyMessage(updatedVendor), fullNumber);
    } else if (phoneModalAction === "quick") {
      openWhatsApp(
        updatedVendor.quickMessage || `Namaste ${updatedVendor.name}, `,
        fullNumber
      );
    }
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;
    addExpense({
      title: title.trim(),
      amount: Math.round(num),
      category: categoryForVendor(manualVendor, state.vendors),
      vendorName: manualVendor,
      source: "manual",
    });
    setTitle("");
    setAmount("");
    setShowAdd(false);
    showToast(`Saved Rs ${Math.round(num)} under ${manualVendor}`);
  };

  const [pendingVoiceExpense, setPendingVoiceExpense] = useState<{
    title: string;
    amount: string;
    category: ExpenseCategory;
    vendorName: string;
    source: "voice" | "chip";
  } | null>(null);
  const savingVoiceRef = useRef(false);

  const confirmPendingVoiceExpense = () => {
    if (!pendingVoiceExpense || savingVoiceRef.current) return;
    const amt = Math.round(Number(pendingVoiceExpense.amount));
    if (!pendingVoiceExpense.title.trim() || !Number.isFinite(amt) || amt <= 0) {
      showToast("Please enter a valid description and amount.");
      return;
    }
    savingVoiceRef.current = true;
    try {
      addExpense({
        title: pendingVoiceExpense.title.trim(),
        amount: amt,
        category: pendingVoiceExpense.category,
        vendorName: pendingVoiceExpense.vendorName,
        source: pendingVoiceExpense.source,
      });
      setVoiceStatus(`Saved Rs ${amt} under ${pendingVoiceExpense.vendorName}`);
      showToast(`Saved Rs ${amt} under ${pendingVoiceExpense.vendorName}`);
      setPendingVoiceExpense(null);
    } finally {
      savingVoiceRef.current = false;
    }
  };

  const processVoiceText = (raw: string, source: "voice" | "chip") => {
    const parsed = parseMultilingualInput(raw, state.profile.language);
    if (parsed.amount && parsed.amount > 0) {
      const lower = raw.toLowerCase();
      const liveMatch = state.vendors.find((v) => {
        const firstWord = v.name.toLowerCase().split(" ")[0];
        return firstWord.length >= 3 && lower.includes(firstWord);
      });
      const targetVendor =
        liveMatch?.name ||
        (parsed.category === "Milk"
          ? state.vendors.find((v) => v.category === "Milk")?.name || OTHERS_OPTION
          : parsed.category === "Kirana"
          ? state.vendors.find((v) => v.category === "Kirana")?.name || OTHERS_OPTION
          : parsed.category === "Maid"
          ? state.vendors.find((v) => v.category === "Maid")?.name || OTHERS_OPTION
          : OTHERS_OPTION);
      // Explicit review & confirm before saving (never auto-save after speech!)
      setPendingVoiceExpense({
        title: parsed.title,
        amount: String(Math.round(parsed.amount)),
        category: parsed.category || "Other",
        vendorName: targetVendor,
        source,
      });
      setVoiceStatus("Review and confirm the expense below before saving.");
    } else {
      setVoiceStatus(parsed.replyText);
    }
  };

  const handleMicToggle = () => {
    if (listening) {
      stopRecRef.current?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setVoiceStatus("Mic not available here. Tap a sample chip below.");
      return;
    }
    setListening(true);
    setVoiceStatus(langPack.listeningLabel);
    stopRecRef.current = startVoiceRecognition({
      lang: state.profile.language,
      onResult: (transcript) => {
        setListening(false);
        processVoiceText(transcript, "voice");
      },
      onError: () => {
        setListening(false);
        setVoiceStatus("Mic blocked. Tap a sample chip below.");
      },
      onEnd: () => {
        setListening(false);
      },
    });
  };

  const handleShareHisab = () => {
    openWhatsApp(
      buildHisabShareText(state.profile.name, monthLabel, monthlyTotal, categoryTotals)
    );
  };

  const handleAddVendor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vName.trim()) return;
    const digits = vPhone.replace(/[^\d]/g, "");
    addVendor({
      name: vName.trim(),
      role: vRole.trim() || `${vCategory} Staff / Vendor`,
      category: vCategory,
      phone: digits.length === 10 ? `91${digits}` : digits,
      emoji: vName.trim().charAt(0).toUpperCase(),
      statusNote: vNote.trim() || "Added by you",
      quickMessage: `Namaste ${vName.trim()}, `,
    });
    setVName("");
    setVRole("");
    setVPhone("");
    setVNote("");
    setShowAddVendor(false);
    showToast("New staff or vendor saved.");
  };

  const openSplitCalculator = (exp: ExpenseEntry) => {
    setSplittingEntry(exp);
    const defaultTarget =
      state.vendors.find((v) => v.name !== inferVendorName(exp))?.name ||
      state.vendors[0]?.name ||
      OTHERS_OPTION;
    setSplitRows([{ vendorName: defaultTarget, amount: "" }]);
  };

  const totalSplitAllocated = splitRows.reduce(
    (sum, r) => sum + (Number(r.amount) || 0),
    0
  );
  const splitRemaining = splittingEntry
    ? splittingEntry.amount - totalSplitAllocated
    : 0;

  const handleSaveSplit = () => {
    if (!splittingEntry) return;
    const valid = splitRows
      .map((r) => ({
        vendorName: r.vendorName,
        category: categoryForVendor(r.vendorName, state.vendors),
        amount: Math.round(Number(r.amount) || 0),
      }))
      .filter((r) => r.amount > 0);
    if (valid.length === 0) {
      showToast("Enter at least one split amount.");
      return;
    }
    if (splitRemaining < 0) {
      showToast("Split amounts exceed the total bill.");
      return;
    }
    splitExpense(splittingEntry.id, valid);
    setSplittingEntry(null);
    setSplitRows([]);
    showToast("Bill split and updated across vendor accounts.");
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Header */}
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
            <h1 className="font-heading text-lg leading-tight">Ghar Hisab</h1>
            <p className="text-[11px] text-on-primary-container">{monthLabel}</p>
          </div>
        </div>
      </header>

      <main className="flex-1 space-y-4 p-4 pb-28">
        <SectionGuidanceTip
          tipId="hisab-intro-tip"
          section="hisab"
          title="સરળ ઘર હિસાબ"
          body="બોલીને કે હાથેથી ખર્ચ લખો. સેવ કરતા પહેલા હંમેશા રકમ અને ખાતું ચકાસી શકશો."
        />

        {toast && (
          <div className="rounded-xl bg-primary px-3.5 py-2.5 text-center text-xs font-semibold text-white shadow-md">
            {toast}
          </div>
        )}

        {/* Live Monthly Total & Today's Expense Card */}
        <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs text-on-surface-variant">
                {monthLabel} Household Total
              </p>
              <p className="mt-0.5 font-heading text-[28px] leading-tight text-primary tabular-nums">
                ₹{monthlyTotal.toLocaleString("en-IN")}
              </p>
            </div>
            <div className="rounded-xl bg-mint-soft px-3 py-1.5 text-right">
              <p className="text-[10px] font-medium text-on-surface-variant">
                આજનો ખર્ચ (Today)
              </p>
              <p className="font-mono text-sm font-bold text-primary tabular-nums">
                ₹{todayTotal.toLocaleString("en-IN")}
              </p>
            </div>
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

          {/* Prominent Side-by-Side Voice Mic + Add Manual Entry */}
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowVoicePanel((v) => !v);
                setShowAdd(false);
              }}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full bg-voice-mic px-3 text-xs font-semibold text-on-surface shadow-sm transition active:scale-95"
            >
              <Mic className="h-4 w-4" />
              Speak Entry (બોલીને લખો)
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAdd((v) => !v);
                setShowVoicePanel(false);
              }}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-xs font-semibold text-white shadow-sm transition active:scale-95"
            >
              <Plus className="h-4 w-4" />
              Add Manual Entry
            </button>
          </div>

          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={handleShareHisab}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-4 text-xs font-semibold text-primary transition active:scale-95"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share WhatsApp Hisab Card
            </button>
            <button
              type="button"
              disabled
              title="No verified vendor UPI ID configured"
              className="inline-flex min-h-[40px] cursor-not-allowed items-center justify-center gap-1 rounded-full bg-surface-container px-3.5 text-xs font-semibold text-on-surface-variant opacity-70"
            >
              <Wallet className="h-3.5 w-3.5" />
              UPI (No Verified ID)
            </button>
          </div>
          {state.expenses.length === 0 && (
            <p className="mt-2.5 rounded-xl bg-background px-3 py-2 text-center text-xs text-on-surface-variant">
              હજુ કોઈ ખર્ચ નોંધાયો નથી. પહેલો ખર્ચ ઉમેરો.
            </p>
          )}
        </section>

        {/* Direct Voice Recorder Panel on /hisab */}
        {showVoicePanel && (
          <section className="space-y-3 rounded-2xl border border-voice-mic/40 bg-surface-container-lowest p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-base text-on-surface">
                Speak Expense (બોલીને લખો)
              </h3>
              <button type="button" onClick={() => setShowVoicePanel(false)}>
                <X className="h-5 w-5 text-on-surface-variant" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleMicToggle}
              className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-sm font-semibold shadow-sm transition active:scale-95 ${
                listening
                  ? "animate-pulse bg-error text-white"
                  : "bg-voice-mic text-on-surface"
              }`}
            >
              {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              {listening ? "Stop Listening" : "Tap to Speak"}
            </button>
            {voiceStatus && (
              <p className="rounded-xl bg-mint-soft px-3 py-2 text-center text-xs font-medium text-primary">
                {voiceStatus}
              </p>
            )}
            <div className="flex flex-wrap gap-1.5">
              {langPack.voiceChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => processVoiceText(chip, "chip")}
                  className="min-h-[34px] rounded-full border border-outline-variant bg-surface-container-low px-3 text-[11px] font-semibold text-primary"
                >
                  {chip}
                </button>
              ))}
            </div>

            {pendingVoiceExpense && (
              <div className="space-y-2.5 rounded-xl border-2 border-primary bg-mint-soft/50 p-3">
                <p className="text-xs font-bold text-primary">
                  Confirm Expense Before Saving
                </p>
                <input
                  type="text"
                  value={pendingVoiceExpense.title}
                  onChange={(e) =>
                    setPendingVoiceExpense((p) =>
                      p ? { ...p, title: e.target.value } : p
                    )
                  }
                  className="min-h-[38px] w-full rounded-lg border border-outline-variant bg-white px-2.5 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    value={pendingVoiceExpense.amount}
                    onChange={(e) =>
                      setPendingVoiceExpense((p) =>
                        p ? { ...p, amount: e.target.value } : p
                      )
                    }
                    className="min-h-[38px] rounded-lg border border-outline-variant bg-white px-2.5 font-mono text-xs"
                  />
                  <select
                    value={pendingVoiceExpense.vendorName}
                    onChange={(e) =>
                      setPendingVoiceExpense((p) =>
                        p ? { ...p, vendorName: e.target.value } : p
                      )
                    }
                    className="min-h-[38px] rounded-lg border border-outline-variant bg-white px-2 text-xs"
                  >
                    <option value={OTHERS_OPTION}>{OTHERS_OPTION}</option>
                    {state.vendors.map((v) => (
                      <option key={v.id} value={v.name}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={confirmPendingVoiceExpense}
                    className="min-h-[40px] rounded-full bg-primary text-xs font-semibold text-white"
                  >
                    હા, સેવ કરો
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingVoiceExpense(null)}
                    className="min-h-[40px] rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface-variant"
                  >
                    રદ કરો
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Add Manual Entry Form (Full Saved Vendors Dropdown + Others) */}
        {showAdd && (
          <form
            onSubmit={handleAddManual}
            className="rounded-2xl border border-primary/20 bg-surface-container-lowest p-4 shadow-card"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-heading text-base text-on-surface">
                Add Manual Entry (હાથેથી લખો)
              </h3>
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
                placeholder="Item / Work name (e.g., 2L Milk, Tap repair)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="touch-target w-full rounded-xl border border-outline-variant px-3.5 text-sm outline-none focus:border-primary"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  required
                  min={1}
                  placeholder="Amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="touch-target w-28 rounded-xl border border-outline-variant px-3.5 font-mono text-sm outline-none focus:border-primary"
                />
                <select
                  value={manualVendor}
                  onChange={(e) => setManualVendor(e.target.value)}
                  className="touch-target flex-1 rounded-xl border border-outline-variant bg-white px-3 text-sm outline-none focus:border-primary"
                >
                  {state.vendors.map((v) => (
                    <option key={v.id} value={v.name}>
                      {v.name}
                    </option>
                  ))}
                  <option value={OTHERS_OPTION}>Others (પરચુરણ ખર્ચ)</option>
                </select>
              </div>
              <button
                type="submit"
                className="touch-target w-full rounded-full bg-primary text-sm font-semibold text-white transition active:scale-95"
              >
                Save Expense
              </button>
            </div>
          </form>
        )}

        {/* Maid Attendance Tracker */}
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
                {
                  id: "present",
                  label: "Present",
                  cls: "bg-mint-soft text-success border-success/40",
                },
                {
                  id: "half_day",
                  label: "Half Day",
                  cls: "bg-saffron-soft text-secondary border-secondary/40",
                },
                {
                  id: "absent",
                  label: "Absent",
                  cls: "bg-error-container text-on-error-container border-error/40",
                },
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
                  {active ? `${opt.label} (Saved)` : opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Local Vendor & Staff Hub */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-heading text-lg text-on-surface">
                Local Vendor &amp; Staff Hub
              </h2>
              <p className="text-xs text-on-surface-variant">
                Tap any name to view tally, edit, or split bill.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowGroupManager(true)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full border border-primary/30 bg-mint-soft px-3 text-[11px] font-semibold text-primary transition active:scale-95"
              >
                <FolderCog className="h-3.5 w-3.5" />
                Manage Groups
              </button>
              <button
                type="button"
                onClick={() => setShowAddVendor((v) => !v)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-primary px-3 text-[11px] font-semibold text-white transition active:scale-95"
              >
                {showAddVendor ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {showAddVendor ? "Close" : "Add Vendor"}
              </button>
            </div>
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
                  onChange={(e) => setVCategory(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
                >
                  {state.vendorGroups.map((g) => (
                    <option key={g.id} value={g.name}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  placeholder="10-digit WhatsApp (optional)"
                  value={vPhone}
                  onChange={(e) => setVPhone(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-outline-variant px-3 text-xs outline-none focus:border-primary"
                />
              </div>
              <input
                type="text"
                placeholder="Rate / Note (e.g., Rs 4,000/month)"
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
              const hasPhone = Boolean((v.phone || "").replace(/[^\d]/g, ""));
              return (
                <div
                  key={v.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-3 shadow-card"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedVendor(v)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition active:scale-[0.98]"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-saffron-soft text-sm font-bold text-secondary">
                      {v.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-1 truncate text-sm font-semibold text-on-surface hover:text-primary">
                        <span className="truncate">{v.name}</span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                      </h3>
                      <p className="truncate text-[11px] text-on-surface-variant">
                        {v.category} • {v.role}
                      </p>
                      <p className="truncate font-mono text-[10px] font-semibold text-primary tabular-nums">
                        {vEntries.length} {vEntries.length === 1 ? "entry" : "entries"} • ₹
                        {vTotal.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditVendor(v)}
                      aria-label={`Edit ${v.name}`}
                      title="Edit Vendor"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-outline-variant bg-surface-container-low text-primary transition active:scale-95"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeletingVendor(v)}
                      aria-label={`Delete ${v.name}`}
                      title="Delete Vendor"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-error-container/70 text-on-error-container transition active:scale-95"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPhoneModalVendor(v);
                        setPhoneDraft((v.phone || "").replace(/^91/, ""));
                        setPhoneModalAction("save");
                      }}
                      aria-label={`Edit WhatsApp number for ${v.name}`}
                      title={hasPhone ? `Phone: +${v.phone}` : "Add WhatsApp number"}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition active:scale-95 ${
                        hasPhone
                          ? "border-primary/25 bg-mint-soft text-primary"
                          : "border-outline-variant bg-surface-container-low text-on-surface-variant"
                      }`}
                    >
                      <Phone className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => triggerVendorWhatsApp(v, "tally")}
                      aria-label={`WhatsApp ${v.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-voice-mic text-on-surface shadow-sm transition active:scale-95"
                    >
                      <MessageCircle className="h-4 w-4" />
                    </button>
                  </div>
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
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-secondary shadow-sm">
                      <Wallet className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-1 truncate text-sm font-semibold text-on-surface">
                        <span className="truncate">{OTHERS_VENDOR.name}</span>
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-secondary" />
                      </h3>
                      <p className="truncate text-[11px] text-on-surface-variant">
                        {OTHERS_VENDOR.role}
                      </p>
                      <p className="truncate font-mono text-[11px] font-semibold text-secondary tabular-nums">
                        {otherEntries.length}{" "}
                        {otherEntries.length === 1 ? "entry" : "entries"} • ₹
                        {otherTotal.toLocaleString("en-IN")}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVendor(OTHERS_VENDOR)}
                    className="inline-flex min-h-[38px] shrink-0 items-center rounded-full bg-secondary px-3.5 text-xs font-semibold text-white shadow-sm transition active:scale-95"
                  >
                    View
                  </button>
                </div>
              );
            })()}
          </div>
        </section>
      </main>

      {/* Vendor / Others Tally & Timestamped History Modal */}
      {selectedVendor &&
        (() => {
          const entries = getVendorEntries(selectedVendor);
          const total = entries.reduce((sum, e) => sum + e.amount, 0);
          return (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
              onClick={() => {
                setSelectedVendor(null);
                setEditingEntryId(null);
              }}
            >
              <div
                className="flex max-h-[85vh] w-full max-w-[420px] flex-col rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-2 border-b border-outline-variant/60 pb-3">
                  <div>
                    <h2 className="font-heading text-lg leading-tight text-on-surface">
                      {selectedVendor.name}
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                      {selectedVendor.category} • {selectedVendor.role} • {monthLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {selectedVendor.id !== "v-others" && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditVendor(selectedVendor)}
                          aria-label="Edit vendor"
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-mint-soft text-primary"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const v = selectedVendor;
                            setSelectedVendor(null);
                            setDeletingVendor(v);
                          }}
                          aria-label="Delete vendor"
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-error-container text-on-error-container"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedVendor(null);
                        setEditingEntryId(null);
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-low"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                <div className="my-3 flex items-center justify-between rounded-xl bg-mint-soft px-3.5 py-2.5">
                  <div>
                    <p className="text-[11px] font-medium text-on-surface-variant">
                      Total Logged ({entries.length}{" "}
                      {entries.length === 1 ? "entry" : "entries"})
                    </p>
                    <p className="font-mono text-xl font-bold text-primary tabular-nums">
                      ₹{total.toLocaleString("en-IN")}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setManualVendor(
                        selectedVendor.id === "v-others"
                          ? OTHERS_OPTION
                          : selectedVendor.name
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

                <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
                  {entries.length === 0 ? (
                    <div className="rounded-xl bg-surface-container-low p-5 text-center text-xs text-on-surface-variant">
                      No entries logged yet. Use Speak Entry or Add Manual Entry.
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
                                <select
                                  value={editVendorName}
                                  onChange={(e) => setEditVendorName(e.target.value)}
                                  aria-label="Reassign vendor account"
                                  className="flex-1 rounded-lg border border-outline-variant bg-white px-2 py-1.5 text-xs outline-none focus:border-primary"
                                >
                                  {state.vendors.map((v) => (
                                    <option key={v.id} value={v.name}>
                                      {v.name}
                                    </option>
                                  ))}
                                  <option value={OTHERS_OPTION}>
                                    Others (પરચુરણ ખર્ચ)
                                  </option>
                                </select>
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const num = Number(editAmount);
                                    if (Number.isFinite(num) && num > 0) {
                                      updateExpense(exp.id, {
                                        title: editTitle.trim() || exp.title,
                                        amount: Math.round(num),
                                        vendorName: editVendorName,
                                        category: categoryForVendor(
                                          editVendorName,
                                          state.vendors
                                        ),
                                      });
                                      showToast(`Updated and moved to ${editVendorName}`);
                                    }
                                    setEditingEntryId(null);
                                  }}
                                  className="flex-1 rounded-lg bg-primary py-1.5 text-xs font-semibold text-white"
                                >
                                  Save Changes
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingEntryId(null)}
                                  className="rounded-lg bg-surface-container px-3 text-xs text-on-surface-variant"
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
                                <div className="flex flex-wrap justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingEntryId(exp.id);
                                      setEditTitle(exp.title);
                                      setEditAmount(String(exp.amount));
                                      setEditVendorName(inferVendorName(exp));
                                    }}
                                    className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-outline-variant bg-white px-2 text-[10px] font-semibold text-primary"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openSplitCalculator(exp)}
                                    className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-saffron-soft px-2 text-[10px] font-semibold text-secondary"
                                  >
                                    <Split className="h-3 w-3" />
                                    Split
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteExpense(exp.id)}
                                    className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-error-container px-2 text-[10px] font-semibold text-on-error-container"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}

                  {selectedVendor.category === "Maid" &&
                    state.maidAttendance.length > 0 && (
                      <div className="mt-3 space-y-1.5 border-t border-outline-variant/60 pt-3">
                        <p className="text-xs font-semibold text-on-surface">
                          Attendance Record ({state.maidAttendance.length} days)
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

                <button
                  type="button"
                  onClick={() => triggerVendorWhatsApp(selectedVendor, "tally")}
                  className="touch-target mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-voice-mic px-4 text-sm font-semibold text-on-surface shadow-sm transition active:scale-[0.98]"
                >
                  <MessageCircle className="h-4 w-4" />
                  Share WhatsApp Tally
                </button>
              </div>
            </div>
          );
        })()}

      {/* Split Bill Across Vendors Modal */}
      {splittingEntry && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center"
          onClick={() => setSplittingEntry(null)}
        >
          <div
            className="w-full max-w-[400px] rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-heading text-lg text-primary">
                  Split Bill (ભાગ પાડો)
                </h3>
                <p className="text-xs text-on-surface-variant">
                  {splittingEntry.title} • Original:{" "}
                  <span className="font-mono font-bold text-on-surface">
                    ₹{splittingEntry.amount}
                  </span>
                </p>
              </div>
              <button type="button" onClick={() => setSplittingEntry(null)}>
                <X className="h-5 w-5 text-on-surface-variant" />
              </button>
            </div>

            <div className="space-y-2">
              {splitRows.map((row, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={row.vendorName}
                    onChange={(e) =>
                      setSplitRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, vendorName: e.target.value } : r
                        )
                      )
                    }
                    className="min-h-[42px] flex-1 rounded-xl border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
                  >
                    {state.vendors.map((v) => (
                      <option key={v.id} value={v.name}>
                        {v.name}
                      </option>
                    ))}
                    <option value={OTHERS_OPTION}>Others (પરચુરણ ખર્ચ)</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    placeholder="Amount"
                    value={row.amount}
                    onChange={(e) =>
                      setSplitRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, amount: e.target.value } : r
                        )
                      )
                    }
                    className="min-h-[42px] w-24 rounded-xl border border-outline-variant px-2.5 font-mono text-xs outline-none focus:border-primary"
                  />
                  {splitRows.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSplitRows((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-error-container text-on-error-container"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}

              <button
                type="button"
                onClick={() =>
                  setSplitRows((prev) => [
                    ...prev,
                    {
                      vendorName: state.vendors[0]?.name || OTHERS_OPTION,
                      amount: "",
                    },
                  ])
                }
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-mint-soft px-3 text-xs font-semibold text-primary"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Another Vendor
              </button>
            </div>

            <div
              className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                splitRemaining < 0
                  ? "bg-error-container text-on-error-container"
                  : "bg-saffron-soft text-secondary"
              }`}
            >
              Remaining Balance:{" "}
              <span className="font-mono tabular-nums">₹{splitRemaining}</span>
              {splitRemaining < 0
                ? " (Exceeds total! Reduce an amount)"
                : splitRemaining === 0
                ? " (Original entry will be replaced completely)"
                : " (Will stay in original account)"}
            </div>

            <button
              type="button"
              disabled={splitRemaining < 0 || totalSplitAllocated <= 0}
              onClick={handleSaveSplit}
              className="touch-target mt-3 w-full rounded-full bg-primary text-sm font-semibold text-white disabled:opacity-50"
            >
              Save Split
            </button>
          </div>
        </div>
      )}

      {/* Manage Groups / Categories Modal */}
      {showGroupManager && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 sm:items-center"
          onClick={() => setShowGroupManager(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-[420px] flex-col rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-heading text-lg text-primary">
                  Manage Groups (કેટેગરી / ગ્રુપ મેનેજ કરો)
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Add, rename, or remove vendor categories safely
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGroupManager(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-low"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Add New Group Form */}
            <form
              onSubmit={handleAddGroup}
              className="mb-3 space-y-2 rounded-xl border border-primary/20 bg-mint-soft/45 p-3"
            >
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="New group (e.g., Sabziwala, Water Can)"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  className="min-h-[40px] flex-1 rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  className="min-h-[40px] rounded-xl bg-primary px-3.5 text-xs font-semibold text-white"
                >
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {GROUP_ICON_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setNewGroupIcon(opt.key)}
                    title={opt.label}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                      newGroupIcon === opt.key
                        ? "border-primary bg-primary text-white"
                        : "border-outline-variant bg-white text-on-surface-variant"
                    }`}
                  >
                    <GroupIcon icon={opt.key} className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </form>

            {/* Existing Groups List */}
            <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
              {state.vendorGroups.map((g) => {
                const isEditing = editingGroupId === g.id;
                const linkedCount = state.vendors.filter((v) => v.category === g.name).length;
                return (
                  <div
                    key={g.id}
                    className="rounded-xl border border-outline-variant/60 bg-background px-3 py-2.5"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={editGroupName}
                            onChange={(e) => setEditGroupName(e.target.value)}
                            className="min-h-[36px] flex-1 rounded-lg border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (editGroupName.trim()) {
                                updateVendorGroup(g.id, {
                                  name: editGroupName.trim(),
                                  icon: editGroupIcon,
                                });
                                showToast("Group updated.");
                              }
                              setEditingGroupId(null);
                            }}
                            className="rounded-lg bg-primary px-3 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingGroupId(null)}
                            className="rounded-lg bg-surface-container px-2 text-xs text-on-surface-variant"
                          >
                            Cancel
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {GROUP_ICON_OPTIONS.map((opt) => (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => setEditGroupIcon(opt.key)}
                              className={`flex h-7 w-7 items-center justify-center rounded-lg border ${
                                editGroupIcon === opt.key
                                  ? "border-primary bg-primary text-white"
                                  : "border-outline-variant bg-white text-on-surface-variant"
                              }`}
                            >
                              <GroupIcon icon={opt.key} className="h-3.5 w-3.5" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-mint-soft text-primary">
                            <GroupIcon icon={g.icon} />
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-on-surface">
                              {g.name}
                              {g.isSystem ? " (Default)" : ""}
                            </p>
                            <p className="text-[10px] text-on-surface-variant">
                              {linkedCount} linked {linkedCount === 1 ? "vendor" : "vendors"}
                            </p>
                          </div>
                        </div>

                        {!g.isSystem && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGroupId(g.id);
                                setEditGroupName(g.name);
                                setEditGroupIcon(g.icon);
                              }}
                              aria-label={`Edit group ${g.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-outline-variant bg-white text-primary"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingGroup(g)}
                              aria-label={`Delete group ${g.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-error-container text-on-error-container"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Delete Group Safe Reassignment Prompt */}
      {deletingGroup && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 px-4"
          onClick={() => setDeletingGroup(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] space-y-3 rounded-2xl bg-surface-container-lowest p-5 shadow-2xl"
          >
            <h3 className="font-heading text-lg text-error">
              Delete Group: {deletingGroup.name}?
            </h3>
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Any vendors or entries linked to <strong>{deletingGroup.name}</strong>{" "}
              will be safely moved to <strong>Others (પરચુરણ ખર્ચ)</strong> so no
              expense history is ever lost.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  deleteVendorGroup(deletingGroup.id);
                  setDeletingGroup(null);
                  showToast("Group deleted and linked vendors moved to Others.");
                }}
                className="min-h-[42px] flex-1 rounded-full bg-error px-3 text-xs font-semibold text-white"
              >
                Move to Others &amp; Delete
              </button>
              <button
                type="button"
                onClick={() => setDeletingGroup(null)}
                className="min-h-[42px] rounded-full bg-surface-container px-4 text-xs font-semibold text-on-surface"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modify Vendor Modal */}
      {editingVendor && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 px-4"
          onClick={() => setEditingVendor(null)}
        >
          <form
            onSubmit={handleSaveEditVendor}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] space-y-3 rounded-2xl bg-surface-container-lowest p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-lg text-primary">
                Edit Vendor (વેન્ડર સુધારો)
              </h3>
              <button type="button" onClick={() => setEditingVendor(null)}>
                <X className="h-5 w-5 text-on-surface-variant" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-on-surface-variant">
                Vendor Name
              </span>
              <input
                type="text"
                required
                value={evName}
                onChange={(e) => setEvName(e.target.value)}
                className="touch-target w-full rounded-xl border border-outline-variant px-3 text-sm outline-none focus:border-primary"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-on-surface-variant">
                Group / Category
              </span>
              <select
                value={evCategory}
                onChange={(e) => setEvCategory(e.target.value)}
                className="touch-target w-full rounded-xl border border-outline-variant bg-white px-3 text-sm outline-none focus:border-primary"
              >
                {state.vendorGroups.map((g) => (
                  <option key={g.id} value={g.name}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-on-surface-variant">
                WhatsApp Number (10 digits)
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="Enter 10-digit WhatsApp number"
                value={evPhone}
                onChange={(e) =>
                  setEvPhone(e.target.value.replace(/[^\d]/g, "").slice(0, 10))
                }
                className="touch-target w-full rounded-xl border border-outline-variant px-3 font-mono text-sm outline-none focus:border-primary"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-on-surface-variant">
                Default Rate / Note
              </span>
              <input
                type="text"
                placeholder="e.g., Rs 66/Liter or Rs 4,000/month"
                value={evNote}
                onChange={(e) => setEvNote(e.target.value)}
                className="touch-target w-full rounded-xl border border-outline-variant px-3 text-sm outline-none focus:border-primary"
              />
            </label>
            <button
              type="submit"
              className="touch-target w-full rounded-full bg-primary text-sm font-semibold text-white"
            >
              Save Vendor Changes
            </button>
          </form>
        </div>
      )}

      {/* Delete Vendor Safe Confirmation Modal */}
      {deletingVendor &&
        (() => {
          const linkedEntries = getVendorEntries(deletingVendor);
          return (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 px-4"
              onClick={() => setDeletingVendor(null)}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[380px] space-y-3 rounded-2xl bg-surface-container-lowest p-5 shadow-2xl"
              >
                <h3 className="font-heading text-lg text-error">
                  Delete {deletingVendor.name}?
                </h3>
                {linkedEntries.length > 0 ? (
                  <>
                    <p className="text-xs leading-relaxed text-on-surface-variant">
                      This vendor has{" "}
                      <strong>
                        {linkedEntries.length}{" "}
                        {linkedEntries.length === 1 ? "entry" : "entries"}
                      </strong>{" "}
                      logged. Choose how to handle past entries:
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        deleteVendor(deletingVendor.id, "move_to_others");
                        setDeletingVendor(null);
                        showToast("Entries moved to Others and vendor deleted.");
                      }}
                      className="min-h-[44px] w-full rounded-full bg-primary px-4 text-xs font-semibold text-white"
                    >
                      Move entries to Others &amp; Delete Vendor
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteVendor(deletingVendor.id, "delete_all");
                        setDeletingVendor(null);
                        showToast("Vendor and all its entries deleted.");
                      }}
                      className="min-h-[44px] w-full rounded-full bg-error px-4 text-xs font-semibold text-white"
                    >
                      Delete Vendor &amp; All Its Entries
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      deleteVendor(deletingVendor.id, "move_to_others");
                      setDeletingVendor(null);
                      showToast("Vendor deleted.");
                    }}
                    className="min-h-[44px] w-full rounded-full bg-error px-4 text-xs font-semibold text-white"
                  >
                    Confirm Delete Vendor
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDeletingVendor(null)}
                  className="min-h-[40px] w-full rounded-full bg-surface-container text-xs font-semibold text-on-surface"
                >
                  Cancel
                </button>
              </div>
            </div>
          );
        })()}

      {/* Add / Edit Vendor WhatsApp Number Popup */}
      {phoneModalVendor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
          onClick={() => setPhoneModalVendor(null)}
        >
          <form
            onSubmit={handleSaveVendorPhone}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] space-y-3 rounded-2xl bg-surface-container-lowest p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-lg text-primary">
                Add Vendor WhatsApp Number
              </h3>
              <button type="button" onClick={() => setPhoneModalVendor(null)}>
                <X className="h-5 w-5 text-on-surface-variant" />
              </button>
            </div>
            <p className="text-xs text-on-surface-variant">
              Enter <strong>{phoneModalVendor.name}</strong>&apos;s 10-digit mobile number
              (91 will be added automatically).
            </p>
            <div className="flex items-center gap-2 rounded-xl border border-outline-variant bg-white px-3">
              <span className="font-mono text-sm font-semibold text-primary">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                required
                maxLength={10}
                placeholder="Enter 10-digit WhatsApp number"
                value={phoneDraft}
                onChange={(e) =>
                  setPhoneDraft(e.target.value.replace(/[^\d]/g, "").slice(0, 10))
                }
                className="min-h-[46px] flex-1 bg-transparent font-mono text-sm outline-none"
              />
            </div>
            <button
              type="submit"
              className="touch-target w-full rounded-full bg-voice-mic text-sm font-semibold text-on-surface shadow-sm"
            >
              {phoneModalAction === "save"
                ? "Save WhatsApp Number"
                : "Save & Open WhatsApp Tally"}
            </button>
          </form>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
