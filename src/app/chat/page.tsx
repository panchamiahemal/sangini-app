"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Award,
  Bell,
  Camera,
  Check,
  CheckCheck,
  Download,
  Globe,
  HelpCircle,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MoreVertical,
  Pencil,
  Pin,
  Play,
  ReceiptText,
  Search,
  Send,
  Share2,
  Smartphone,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { SAMPLE_RECIPES, LANGUAGE_OPTIONS } from "@/lib/seed";
import { LANG_PACKS, parseMultilingualInput } from "@/lib/i18n";
import { getTimelyMealAlert, getCurrentSeason, resolvePrimaryFoodType, getRasoiPicks } from "@/lib/rasoiData";
import { buildFamilyPollText, openWhatsApp } from "@/lib/whatsapp";
import {
  startVoiceRecognition,
  isSpeechRecognitionSupported,
  stopSpeaking,
  speakText,
  getDefaultRateForLang,
} from "@/lib/speech";
import { STITCH_MEDIA } from "@/lib/media";
import { BottomNav } from "@/components/BottomNav";
import { LanguagePickerSheet } from "@/components/LanguagePickerSheet";
import { MealReminderChatCard } from "@/components/MealReminderChatCard";
import { StaffAttendanceChatCard } from "@/components/chat/StaffAttendanceChatCard";
import { ExpenseConfirmCard } from "@/components/chat/ExpenseConfirmCard";
import { InstallAppHelper } from "@/components/InstallAppHelper";
import { formatRelationLabel, getTodayIsoDate } from "@/lib/memoryProfiler";
import { parseAttendanceIntent, resolveStaffMatch } from "@/lib/homeStaff";
import {
  buildExpenseConfirmPrompt,
  parseConversationalExpense,
} from "@/lib/expenseIntent";
import { formatInrFromPaise } from "@/lib/ledger";
import type {
  DietaryPref,
  ExpenseCategory,
  ExpenseEntry,
  FamilyMember,
  MealSlotKey,
} from "@/types/sangini";

const DIETARY_CHIPS: DietaryPref[] = ["Veg", "Jain", "Swaminarayan", "Non-Veg"];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "Milk",
  "Kirana",
  "Maid",
  "Veggies",
  "Bills",
  "Other",
];

function formatTime(iso: string) {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "";
    const now = new Date();
    const sameDay =
      dt.getFullYear() === now.getFullYear() &&
      dt.getMonth() === now.getMonth() &&
      dt.getDate() === now.getDate();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const isYesterday =
      dt.getFullYear() === yesterday.getFullYear() &&
      dt.getMonth() === yesterday.getMonth() &&
      dt.getDate() === yesterday.getDate();
    const timeStr = dt.toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
    });
    if (sameDay) return `Today, ${timeStr}`;
    if (isYesterday) return `Yesterday, ${timeStr}`;
    const dateStr = dt.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    });
    return `${dateStr}, ${timeStr}`;
  } catch {
    return "";
  }
}

function ReceiptCard({
  expense,
  monthlyTotal,
  timestampLabel,
  onUpdate,
  onUndo,
}: {
  expense: ExpenseEntry;
  monthlyTotal: number;
  timestampLabel?: string;
  onUpdate: (patch: Partial<Pick<ExpenseEntry, "title" | "amount" | "category">>) => void;
  onUndo: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(expense.title);
  const [amount, setAmount] = useState(String(expense.amount));
  const [category, setCategory] = useState<ExpenseCategory>(expense.category);

  const handleSave = () => {
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onUpdate({
      title: title.trim() || expense.title,
      amount: Math.round(parsed),
      category,
    });
    setEditing(false);
  };

  return (
    <article className="max-w-[90%] rounded-2xl rounded-tl-sm border border-outline-variant bg-bubble-incoming p-3.5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Check className="h-4 w-4 text-success" />
          <h3 className="text-sm font-semibold text-on-surface">Ghar Hisab Logged</h3>
        </div>
        <span className="font-mono text-sm font-semibold text-primary tabular-nums">
          ₹{expense.amount.toLocaleString("en-IN")}
        </span>
      </div>

      {editing ? (
        <div className="mt-2.5 space-y-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-sm outline-none focus:border-primary"
          />
          <div className="flex gap-2">
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-24 rounded-lg border border-outline-variant px-2.5 py-1.5 font-mono text-sm outline-none focus:border-primary"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="flex-1 rounded-lg border border-outline-variant bg-white px-2 py-1.5 text-sm outline-none focus:border-primary"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleSave}
              className="flex-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-white"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-full bg-surface-container-low px-3 py-1.5 text-xs font-semibold text-on-surface-variant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-1 text-xs text-on-surface-variant">
            {expense.title} • {expense.category} • Offline total:{" "}
            <span className="font-mono font-semibold text-on-surface tabular-nums">
              ₹{monthlyTotal.toLocaleString("en-IN")}
            </span>
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTitle(expense.title);
                setAmount(String(expense.amount));
                setCategory(expense.category);
                setEditing(true);
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-primary transition active:scale-95"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-error-container px-3 text-xs font-semibold text-on-error-container transition active:scale-95"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
          </div>
        </>
      )}
      {timestampLabel && (
        <p className="mt-1.5 text-right text-[10px] text-on-surface-variant tabular-nums">
          {timestampLabel}
        </p>
      )}
    </article>
  );
}

export default function ChatHubPage() {
  const {
    state,
    updateProfile,
    toggleDietary,
    addExpense,
    updateExpense,
    deleteExpense,
    addVendor,
    clearChat,
    postMealReminderCard,
    addChatMessage,
    askNextMemoryQuestion,
    dismissMemoryQuestion,
    resolveMemoryConfirm,
    checkDueMealCheckIns,
    recordMealHistory,
    resolveMealCheckIn,
    resolveMealReason,
    updateFamilyMember,
    addCoins,
    lockApp,
    monthlyTotal,
  } = useSangini();

  const router = useRouter();
  const [view, setView] = useState<"list" | "thread">("thread");
  const [search, setSearch] = useState("");
  const [inputText, setInputText] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [langSheetOpen, setLangSheetOpen] = useState(false);
  const [alertSheetOpen, setAlertSheetOpen] = useState(false);
  const [resolvedPickIds, setResolvedPickIds] = useState<string[]>([]);
  const [newVendorForMsg, setNewVendorForMsg] = useState<string | null>(null);
  const [newVendorName, setNewVendorName] = useState("");
  const [activeMemoryQuestionId, setActiveMemoryQuestionId] = useState<string | null>(null);
  const [changingMemberMsgId, setChangingMemberMsgId] = useState<string | null>(null);
  const [selectedMemberOverride, setSelectedMemberOverride] = useState<Record<string, string>>({});
  const [editingConfirmMsgId, setEditingConfirmMsgId] = useState<string | null>(null);
  const [confirmValueDraft, setConfirmValueDraft] = useState("");
  const [otherDishOpenFor, setOtherDishOpenFor] = useState<string | null>(null);
  const [otherDishDraft, setOtherDishDraft] = useState("");
  const [dislikePickerMsgId, setDislikePickerMsgId] = useState<string | null>(null);
  const [skippedVeggieChoice, setSkippedVeggieChoice] = useState<Record<string, string>>({});
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [threadSearch, setThreadSearch] = useState("");
  const [aboutSanginiOpen, setAboutSanginiOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const assignPendingExpense = (
    msgId: string,
    pending: { title: string; amount: number; source: "voice" | "manual" | "chip" },
    vendorName: string,
    category: ExpenseCategory
  ) => {
    if (resolvedPickIds.includes(msgId)) return;
    setResolvedPickIds((prev) => [...prev, msgId]);
    const exp = addExpense({
      title: pending.title,
      amount: pending.amount,
      category,
      vendorName,
      source: pending.source,
    });
    addChatMessage({
      sender: "sangini",
      kind: "receipt",
      text: langPack.expenseSaved(pending.amount, category),
      expenseId: exp.id,
    });
    setTimeout(() => {
      askNextMemoryQuestion();
    }, 600);
  };
  const [timelyAlert, setTimelyAlert] = useState(() => {
    const now = new Date();
    return getTimelyMealAlert(now.getHours(), now.getMinutes());
  });
  const stopRecRef = useRef<(() => void) | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Check scheduled custom meal reminders on load and every 30s (posts within 60-min window, deduped)
  useEffect(() => {
    const checkDueReminders = () => {
      const now = new Date();
      const dateStr = getTodayIsoDate();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const slots: MealSlotKey[] = [
        "breakfast",
        "tiffin",
        "lunch",
        "snacks",
        "dinner",
        "dessert",
      ];
      slots.forEach((slot) => {
        const cfg = state.mealReminders?.[slot];
        if (!cfg?.enabled || !cfg.time) return;
        const [hh, mm] = cfg.time.split(":").map(Number);
        if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
        const schedMins = hh * 60 + mm;
        const diff = nowMins - schedMins;
        if (diff >= 0 && diff <= 60) {
          const key = `${slot}_${dateStr}_${cfg.time}`;
          if (!state.lastPostedReminderKeys?.[key]) {
            postMealReminderCard(slot, key);
          }
        }
      });
    };

    checkDueReminders();
    checkDueMealCheckIns();
    const id = setInterval(() => {
      checkDueReminders();
      checkDueMealCheckIns();
    }, 30000);
    return () => clearInterval(id);
  }, [state.mealReminders, state.lastPostedReminderKeys, postMealReminderCard, checkDueMealCheckIns]);

  // Live interval check so the timely meal nudge stays in sync while /chat is open
  useEffect(() => {
    const id = setInterval(() => {
      const now = new Date();
      setTimelyAlert(getTimelyMealAlert(now.getHours(), now.getMinutes()));
    }, 60000);
    return () => clearInterval(id);
  }, []);

  const handleExportChat = () => {
    setMenuOpen(false);
    const lines = state.chat.map((m) => {
      const sender = m.sender === "user" ? state.profile.name : "Sangini";
      const time = formatTime(m.timestamp);
      return `[${time}] ${sender}: ${m.text}`;
    });
    const content = `Sangini Chat Export (${new Date().toLocaleDateString("en-IN")})\n\n${lines.join("\n")}`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sangini-chat-${getTodayIsoDate()}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setVoiceNotice("Chat exported as .txt file.");
    setTimeout(() => setVoiceNotice(null), 2600);
  };

  const handleClearChat = () => {
    setMenuOpen(false);
    if (
      window.confirm(
        "Clear ALL chat messages? Your Ghar Hisab and Mera Hunar data will stay completely safe."
      )
    ) {
      clearChat();
      setActiveMemoryQuestionId(null);
      setThreadSearch("");
      setSearchOpen(false);
    }
  };

  const season = getCurrentSeason();
  const foodType = resolvePrimaryFoodType(state.profile.dietary);
  const topMealPick = getRasoiPicks({
    mealTime: timelyAlert.targetMeal,
    dayIndex: new Date().getDay(),
    foodType,
    dietaryMode: "regular",
  })[0];

  const triggerBrowserNotification = (title: string, body: string) => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "granted") {
      try {
        const notif = new Notification(title, {
          body,
          icon: "/images/welcome-hero.png",
        });
        notif.onclick = () => {
          window.focus();
          router.push("/chat");
          notif.close();
        };
      } catch {
        // ignore restricted environments
      }
    } else if (Notification.permission === "default") {
      Notification.requestPermission().then((perm) => {
        if (perm === "granted") {
          try {
            const notif = new Notification(title, {
              body,
              icon: "/images/welcome-hero.png",
            });
            notif.onclick = () => {
              window.focus();
              router.push("/chat");
              notif.close();
            };
          } catch {
            // ignore
          }
        }
      });
    }
  };

  const activeRate =
    state.profile.voiceRate ?? getDefaultRateForLang(state.profile.language);

  const handlePreviewAlert = (hour: number, minute: number) => {
    const next = getTimelyMealAlert(hour, minute);
    setTimelyAlert(next);
    setAlertSheetOpen(false);
    setView("thread");
    triggerBrowserNotification(`Sangini • ${next.title}`, next.message);
    if (state.profile.autoSpeak) {
      speakText(next.message, state.profile.language, {
        rate: activeRate,
        voiceName: state.profile.preferredVoiceName,
      });
    }
  };

  const dishes = SAMPLE_RECIPES.slice(0, 2);
  const currentLang =
    LANGUAGE_OPTIONS.find((l) => l.code === state.profile.language)?.label || "Gujarati";
  const langPack = LANG_PACKS[state.profile.language] || LANG_PACKS.en;
  const firstName = state.profile.name.split(" ")[0] || "";

  useEffect(() => {
    if (view === "thread") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [state.chat.length, view]);

  const handleToggleAutoSpeak = () => {
    const next = !state.profile.autoSpeak;
    updateProfile({ autoSpeak: next });
    if (next) {
      speakText(langPack.greeting(firstName), state.profile.language, {
        rate: activeRate,
        voiceName: state.profile.preferredVoiceName,
      });
    } else {
      stopSpeaking();
    }
  };

  const handleLanguageSelect = (code: typeof state.profile.language) => {
    updateProfile({ language: code });
    const nextPack = LANG_PACKS[code] || LANG_PACKS.en;
    if (state.profile.autoSpeak) {
      speakText(nextPack.languageSwitched, code, {
        rate: state.profile.voiceRate ?? getDefaultRateForLang(code),
        voiceName: undefined,
      });
    }
  };

  const handlePinClick = () => {
    if (!state.profile.pinEnabled) {
      if (!/^\d{4}$/.test(state.profile.pinCode)) {
        setVoiceNotice("Set a 4-digit PIN in Profile -> Privacy Lock first.");
        setTimeout(() => setVoiceNotice(null), 3200);
        return;
      }
      updateProfile({ pinEnabled: true });
      setVoiceNotice("4-Digit PIN Lock enabled. Tap again to lock.");
      setTimeout(() => setVoiceNotice(null), 3200);
      return;
    }
    lockApp();
  };

  const submitMessage = (rawText: string, source: "voice" | "manual" | "chip") => {
    const text = rawText.trim();
    if (!text) return;
    setInputText("");
    setView("thread");

    addChatMessage({ sender: "user", kind: "text", text });

    // If replying to an active Memory Question, ALWAYS show Mandatory Reconfirm Card first
    if (activeMemoryQuestionId) {
      const qMsg = state.chat.find(
        (m) => m.id === activeMemoryQuestionId && m.memoryQuestion && !m.memoryQuestion.dismissed
      );
      if (qMsg?.memoryQuestion) {
        const mq = qMsg.memoryQuestion;
        dismissMemoryQuestion(qMsg.id);
        setActiveMemoryQuestionId(null);
        const headerPrompt =
          state.profile.language === "gu" || state.profile.language === "gujlish"
            ? "કૃપા કરીને ખાતરી કરો — શું હું આ માહિતી નીચે મુજબ સેવ કરું?"
            : state.profile.language === "hi" || state.profile.language === "hinglish"
            ? "कृपया पुष्टि करें — क्या मैं यह जानकारी नीचे अनुसार सेव करूँ?"
            : "Please confirm before saving this family memory.";
        addChatMessage({
          sender: "sangini",
          kind: "memory_confirm",
          text: headerPrompt,
          memoryConfirm: {
            memberId: mq.memberId,
            memberName: mq.memberName,
            relationLabel: mq.relationLabel,
            fieldKey: mq.fieldKey,
            fieldLabel: mq.fieldLabel,
            value: text,
          },
        });
        return;
      }
      setActiveMemoryQuestionId(null);
    }

    const parsed = parseMultilingualInput(text, state.profile.language);

    // Check real Home Staff attendance intent BEFORE generic note/expense fallback
    const attIntent = parseAttendanceIntent(text);
    if (attIntent.isAttendance && (attIntent.category || attIntent.queryName)) {
      const todayIso = getTodayIsoDate();
      const match = resolveStaffMatch(state.homeStaff || [], attIntent);
      const statusText =
        attIntent.status === "absent"
          ? "Absent"
          : attIntent.status === "half_day"
          ? "Half Day"
          : "Present";

      if (match.kind === "single") {
        addChatMessage({
          sender: "sangini",
          kind: "staff_prompt",
          text: `Mark ${match.staff.name} (${match.staff.category}) as ${statusText} on ${todayIso}?`,
          staffPrompt: {
            step: "confirm_existing",
            status: attIntent.status,
            date: todayIso,
            selectedStaffId: match.staff.id,
            selectedStaffName: match.staff.name,
            category: match.staff.category,
          },
        });
        return;
      }

      if (match.kind === "multiple_category") {
        addChatMessage({
          sender: "sangini",
          kind: "staff_prompt",
          text: `Which ${match.category}?`,
          staffPrompt: {
            step: "choose_existing",
            status: attIntent.status,
            date: todayIso,
            category: match.category,
            candidateStaff: match.candidates.map((c) => ({
              id: c.id,
              name: c.name,
              category: c.category,
            })),
          },
        });
        return;
      }

      if (match.kind === "multiple_name") {
        addChatMessage({
          sender: "sangini",
          kind: "staff_prompt",
          text: `Multiple staff match "${match.queryName}". Please choose:`,
          staffPrompt: {
            step: "choose_existing",
            status: attIntent.status,
            date: todayIso,
            queryName: match.queryName,
            candidateStaff: match.candidates.map((c) => ({
              id: c.id,
              name: c.name,
              category: c.category,
            })),
          },
        });
        return;
      }

      if (match.kind === "inactive_single") {
        addChatMessage({
          sender: "sangini",
          kind: "staff_prompt",
          text: `${match.staff.name} (${match.staff.category}) is currently Inactive. Would you like to reactivate and mark ${statusText} on ${todayIso}?`,
          staffPrompt: {
            step: "confirm_reactivate",
            status: attIntent.status,
            date: todayIso,
            selectedStaffId: match.staff.id,
            selectedStaffName: match.staff.name,
            category: match.staff.category,
          },
        });
        return;
      }

      if (match.kind === "inactive_multiple") {
        addChatMessage({
          sender: "sangini",
          kind: "staff_prompt",
          text: `Multiple inactive staff match "${match.queryName}". Select one to reactivate:`,
          staffPrompt: {
            step: "choose_inactive",
            status: attIntent.status,
            date: todayIso,
            queryName: match.queryName,
            candidateStaff: match.candidates.map((c) => ({
              id: c.id,
              name: c.name,
              category: c.category,
              active: false,
            })),
          },
        });
        return;
      }

      if (match.kind === "not_found_name") {
        addChatMessage({
          sender: "sangini",
          kind: "staff_prompt",
          text: `${match.queryName} is not added under Home Staff. Would you like to add a new staff member?`,
          staffPrompt: {
            step: "ask_add_new",
            status: attIntent.status,
            date: todayIso,
            queryName: match.queryName,
          },
        });
        return;
      }

      // not_found_category: offer to add staff under Home Staff
      addChatMessage({
        sender: "sangini",
        kind: "staff_prompt",
        text: `No active staff found under ${match.category}. You can add them under Home Staff (/staff).`,
        staffPrompt: {
          step: "done",
          status: attIntent.status,
          date: todayIso,
          category: match.category,
          resolved: true,
        },
      });
      return;
    }

    // Conversational Gujarati / Gujlish / English expense, charge, and payment entry
    // ALWAYS shows mandatory Confirmation Preview Card before saving!
    const expIntent = parseConversationalExpense(text, state.vendors);
    if (expIntent.isFinancial && expIntent.amountPaise > 0) {
      const amountFormatted = formatInrFromPaise(expIntent.amountPaise);
      const clientRequestId = `chat-exp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      if (expIntent.vendorMatch.kind === "multiple") {
        addChatMessage({
          sender: "sangini",
          kind: "expense_confirm",
          text: `Which vendor is this ${amountFormatted} entry for?`,
          expenseConfirm: {
            clientRequestId,
            step: "choose_vendor",
            type: expIntent.type,
            amountPaise: expIntent.amountPaise,
            title: expIntent.title,
            dateIso: expIntent.dateIso,
            candidateVendors: expIntent.vendorMatch.candidates.map((v) => ({
              id: v.id,
              name: v.name,
            })),
            source,
          },
        });
        return;
      }

      if (expIntent.vendorMatch.kind === "unmatched_name") {
        const qName = expIntent.vendorMatch.queryName;
        addChatMessage({
          sender: "sangini",
          kind: "expense_confirm",
          text: `"${qName}" is not in your vendor list. Add as a new vendor or save as a household expense?`,
          expenseConfirm: {
            clientRequestId,
            step: "offer_add_vendor",
            type: expIntent.type,
            amountPaise: expIntent.amountPaise,
            title: expIntent.title,
            dateIso: expIntent.dateIso,
            vendorQuery: qName,
            source,
          },
        });
        return;
      }

      const matchedVendor =
        expIntent.vendorMatch.kind === "single"
          ? expIntent.vendorMatch.vendor
          : undefined;

      if (expIntent.ambiguousType) {
        addChatMessage({
          sender: "sangini",
          kind: "expense_confirm",
          text: matchedVendor
            ? `Is ${amountFormatted} a payment to ${matchedVendor.name} or a new charge/expense?`
            : `Is ${amountFormatted} a payment or a new household expense?`,
          expenseConfirm: {
            clientRequestId,
            step: "clarify_type",
            type: expIntent.type,
            amountPaise: expIntent.amountPaise,
            title: expIntent.title,
            dateIso: expIntent.dateIso,
            vendorId: matchedVendor?.id,
            vendorName: matchedVendor?.name,
            source,
          },
        });
        return;
      }

      const prompt = buildExpenseConfirmPrompt(state.profile.language, {
        type: expIntent.type,
        amountFormatted,
        vendorName: matchedVendor?.name,
        title: expIntent.title,
      });
      addChatMessage({
        sender: "sangini",
        kind: "expense_confirm",
        text: prompt,
        expenseConfirm: {
          clientRequestId,
          step: "confirm",
          type: expIntent.type,
          amountPaise: expIntent.amountPaise,
          title: expIntent.title,
          dateIso: expIntent.dateIso,
          vendorId: matchedVendor?.id,
          vendorName: matchedVendor?.name,
          source,
        },
      });
      return;
    }

    if (parsed.kind === "voice_helper") {
      addChatMessage({
        sender: "sangini",
        kind: "voice_helper",
        text: parsed.replyText,
      });
    } else if (parsed.kind === "fallback") {
      addChatMessage({
        sender: "sangini",
        kind: "fallback",
        text: parsed.replyText,
      });
    } else {
      addChatMessage({
        sender: "sangini",
        kind: "note",
        text: parsed.replyText,
        noteTag: parsed.noteTag || "Saved Note",
      });
    }
  };

  const handleShowVoiceHelper = () => {
    setView("thread");
    addChatMessage({
      sender: "sangini",
      kind: "voice_helper",
      text: langPack.voiceHelperReply,
    });
  };

  const handleMicToggle = () => {
    if (listening) {
      stopRecRef.current?.();
      setListening(false);
      return;
    }

    if (!isSpeechRecognitionSupported()) {
      setVoiceNotice(langPack.voiceFallback);
      handleShowVoiceHelper();
      setTimeout(() => setVoiceNotice(null), 3500);
      return;
    }

    setListening(true);
    setVoiceNotice(langPack.listeningLabel);
    stopRecRef.current = startVoiceRecognition({
      lang: state.profile.language,
      onResult: (transcript) => {
        setListening(false);
        setVoiceNotice(null);
        if (!transcript || transcript.trim().length < 2) {
          handleShowVoiceHelper();
          return;
        }
        submitMessage(transcript, "voice");
      },
      onError: () => {
        setListening(false);
        setVoiceNotice(langPack.voiceFallback);
        handleShowVoiceHelper();
        setTimeout(() => setVoiceNotice(null), 3500);
      },
      onEnd: () => {
        setListening(false);
      },
    });
  };

  const handleFamilyPoll = () => {
    openWhatsApp(
      buildFamilyPollText(dishes[0].name, dishes[1].name, state.profile.language, "Shravana Ekadashi")
    );
  };

  const matchSearch = (text: string) =>
    !search.trim() || text.toLowerCase().includes(search.toLowerCase());

  // ==================== VIEW 1: WHATSAPP-STYLE CHATS LIST ====================
  if (view === "list") {
    return (
      <div className="flex min-h-screen flex-col bg-surface-container-lowest">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-primary px-3 py-2.5 text-on-primary shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="relative shrink-0">
              <div className="h-10 w-10 overflow-hidden rounded-full border border-on-primary-container bg-white">
                <img
                  src={STITCH_MEDIA.sanginiAvatar}
                  alt="Sangini"
                  className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
                />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-primary bg-voice-mic" />
            </div>
            <div>
              <h1 className="font-heading text-xl leading-tight">Sangini</h1>
              <p className="text-[11px] text-on-primary-container">
                {state.profile.autoSpeak ? "Voice On" : "Tap to Speak"} • {currentLang}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <Link
              href="/guide"
              aria-label="How to use Sangini guide"
              title="How to Use / મદદ / मदद"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary-container text-white"
            >
              <HelpCircle className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={() => setAlertSheetOpen(true)}
              aria-label="Preview timely meal alert"
              title="Preview Timely Meal Alert"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary-container text-white"
            >
              <Bell className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setLangSheetOpen(true)}
              aria-label="Language"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary-container text-white"
            >
              <Globe className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleToggleAutoSpeak}
              aria-label="Toggle voice read-aloud"
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${
                state.profile.autoSpeak ? "bg-voice-mic text-white" : "bg-primary-container text-white"
              }`}
            >
              {state.profile.autoSpeak ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={handlePinClick}
              aria-label="Privacy PIN lock"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary-container text-white"
            >
              <Lock className="h-4 w-4" />
            </button>
          </div>
        </header>

        {voiceNotice && (
          <div className="mx-3 mt-2 rounded-xl bg-primary px-3 py-2 text-center text-xs font-medium text-white">
            {voiceNotice}
          </div>
        )}

        {/* WhatsApp-style search bar */}
        <div className="border-b border-outline-variant/60 bg-surface-container-lowest px-3 py-2">
          <div className="flex min-h-[40px] items-center gap-2 rounded-full bg-surface-container-low px-3.5">
            <Search className="h-4 w-4 text-on-surface-variant" />
            <input
              id="chat-search"
              name="chat-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Sangini chats or ask..."
              className="flex-1 bg-transparent text-sm text-on-surface outline-none placeholder:text-on-surface-variant"
            />
          </div>
        </div>

        {/* Chats List */}
        <main className="flex flex-1 flex-col divide-y divide-outline-variant/40 pb-28">
          {matchSearch("Sangini Daily Chat") && (
            <button
              type="button"
              onClick={() => setView("thread")}
              className="flex w-full items-center gap-3 px-3.5 py-3.5 text-left transition hover:bg-surface-container-low active:bg-surface-container"
            >
              <div className="relative shrink-0">
                <div className="h-12 w-12 overflow-hidden rounded-full border border-primary bg-white">
                  <img
                    src={STITCH_MEDIA.sanginiAvatar}
                    alt="Sangini Daily Chat"
                    className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
                  />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-voice-mic text-white">
                  <MessageSquare className="h-2.5 w-2.5 fill-white" />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[15px] font-semibold text-on-surface">
                    Sangini • Daily Chat
                  </span>
                  <span className="shrink-0 text-[11px] font-medium text-success tabular-nums">
                    {state.chat.length > 0
                      ? formatTime(state.chat[state.chat.length - 1].timestamp)
                      : ""}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className="truncate text-[13px] text-on-surface-variant">
                    {state.chat.length > 0
                      ? state.chat[state.chat.length - 1].text
                      : "No messages yet. Tap to talk with Sangini."}
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Pin className="h-3.5 w-3.5 text-on-surface-variant" />
                    {state.chat.length > 0 && (
                      <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-voice-mic px-1 text-[11px] font-semibold text-on-surface tabular-nums">
                        {state.chat.length}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </button>
          )}

          {matchSearch("Aaj Ki Rasoi Ekadashi Sabudana") && (
            <Link
              href="/rasoi"
              className="flex w-full items-center gap-3 px-3.5 py-3.5 transition hover:bg-surface-container-low"
            >
              <img
                src={STITCH_MEDIA.sabudanaKhichdi}
                alt="Aaj Ki Rasoi"
                className="h-12 w-12 shrink-0 rounded-full border border-outline-variant object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[15px] font-semibold text-on-surface">
                    Aaj Ki Rasoi
                  </span>
                  <span className="shrink-0 text-[11px] font-medium text-success tabular-nums">
                    Rasoi
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className="truncate text-[13px] text-on-surface-variant">
                    Daily menu, Tithi &amp; Family Poll
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Pin className="h-3.5 w-3.5 text-on-surface-variant" />
                  </div>
                </div>
              </div>
            </Link>
          )}

          {matchSearch("Ghar Hisab Milk Kirana Maid Vendors") && (
            <Link
              href="/hisab"
              className="flex w-full items-center gap-3 px-3.5 py-3.5 transition hover:bg-surface-container-low"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-mint-soft text-primary">
                <ReceiptText className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[15px] font-semibold text-on-surface">
                    Ghar Hisab
                  </span>
                  <span className="shrink-0 text-[11px] text-on-surface-variant tabular-nums">
                    8:15 AM
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className="flex truncate text-[13px] text-on-surface-variant items-center gap-1">
                    <CheckCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
                    <span className="truncate">
                      Total logged: ₹{monthlyTotal.toLocaleString("en-IN")} • {state.expenses.length} entries
                    </span>
                  </p>
                  <Pin className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
                </div>
              </div>
            </Link>
          )}

          {matchSearch("AI Room Organizer Kitchen Makeover") && (
            <Link
              href="/organizer"
              className="flex w-full items-center gap-3 px-3.5 py-3.5 transition hover:bg-surface-container-low"
            >
              <img
                src={STITCH_MEDIA.kitchenAfter}
                alt="Organizer"
                className="h-12 w-12 shrink-0 rounded-full border border-outline-variant object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[15px] font-semibold text-on-surface">
                    Organizer
                  </span>
                  <span className="shrink-0 text-[11px] text-on-surface-variant">
                    AI Vision
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[13px] text-on-surface-variant">
                  Snap a photo for Before/After organizing steps
                </p>
              </div>
            </Link>
          )}

          {matchSearch("Inam Rewards Coins Streak Certificate") && (
            <Link
              href="/rewards"
              className="flex w-full items-center gap-3 px-3.5 py-3.5 transition hover:bg-surface-container-low"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-saffron-soft text-secondary">
                <Award className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[15px] font-semibold text-on-surface">
                    Inam &amp; Rewards
                  </span>
                  <span className="shrink-0 text-[11px] font-medium text-success">Yesterday</span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className="truncate text-[13px] text-on-surface-variant">
                    {state.rewards.coins} coins • {state.rewards.streakDays}-day streak • Pride Card
                  </p>
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-voice-mic text-[11px] font-semibold text-on-surface tabular-nums">
                    1
                  </span>
                </div>
              </div>
            </Link>
          )}

          {matchSearch("Mera Hunar Bandhani Rangoli Story") && (
            <Link
              href="/hunar"
              className="flex w-full items-center gap-3 px-3.5 py-3.5 transition hover:bg-surface-container-low"
            >
              <img
                src={STITCH_MEDIA.hunarThumb}
                alt="Mera Hunar"
                className="h-12 w-12 shrink-0 rounded-full border border-outline-variant object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[15px] font-semibold text-on-surface">
                    Mera Hunar
                  </span>
                  <span className="shrink-0 text-[11px] text-on-surface-variant">Yesterday</span>
                </div>
                <p className="mt-0.5 truncate text-[13px] text-on-surface-variant">
                  {state.hunarPosts.length} stories live • 24h Web Story viewer
                </p>
              </div>
            </Link>
          )}
        </main>

        {/* Floating rounded-square WhatsApp Mic button */}
        <div className="pointer-events-none fixed bottom-[78px] left-1/2 z-20 flex w-full max-w-[420px] -translate-x-1/2 justify-end px-4">
          <button
            type="button"
            onClick={() => setView("thread")}
            aria-label="Talk to Sangini"
            className="pointer-events-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-voice-mic text-on-surface shadow-md transition active:scale-95"
          >
            <Mic className="h-6 w-6" />
          </button>
        </div>

        <BottomNav />

        {/* About Sangini Profile Sheet */}
      {aboutSanginiOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setAboutSanginiOpen(false)}
        >
          <div
            className="w-full max-w-[400px] rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-primary">
                About Sangini (સંગીની પરિચય)
              </span>
              <button
                type="button"
                onClick={() => setAboutSanginiOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-background text-on-surface-variant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col items-center text-center">
              <div className="h-24 w-24 overflow-hidden rounded-full border-2 border-primary bg-white shadow-md">
                <img
                  src={STITCH_MEDIA.sanginiAvatar}
                  alt="Sangini"
                  className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
                />
              </div>
              <h3 className="mt-3 font-heading text-xl text-on-surface">
                Sangini — તમારી ઘરની સાચી સહેલી
              </h3>
              <p className="mt-0.5 text-xs font-semibold text-primary">
                AI Home, Kitchen &amp; Hunar Companion
              </p>
              <p className="mt-3 rounded-2xl bg-mint-soft/60 p-3.5 text-xs leading-relaxed text-on-surface">
                A supportive, non-judgmental digital friend built to reduce daily kitchen stress, simplify household accounts (Ghar Hisab), protect personal wellness, and celebrate every homemaker&apos;s hidden talents (Mera Hunar). All your personal data stays 100 percent private on your own phone.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <Link
                href="/guide"
                onClick={() => setAboutSanginiOpen(false)}
                className="flex min-h-[40px] items-center justify-center rounded-xl bg-mint-soft px-2 text-center text-[11px] font-semibold text-primary"
              >
                Open App Guide
              </Link>
              <button
                type="button"
                onClick={() => {
                  setAboutSanginiOpen(false);
                  setSearchOpen(true);
                }}
                className="flex min-h-[40px] items-center justify-center rounded-xl bg-background px-2 text-[11px] font-semibold text-on-surface"
              >
                Search Chat
              </button>
              <button
                type="button"
                onClick={() => {
                  setAboutSanginiOpen(false);
                  handleClearChat();
                }}
                className="flex min-h-[40px] items-center justify-center rounded-xl bg-error-container/40 px-2 text-[11px] font-semibold text-error"
              >
                Clear Chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Shortcut to Homescreen Modal */}
      {installOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setInstallOpen(false)}
        >
          <div
            className="w-full max-w-[400px] space-y-3 rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-lg text-primary">
                Add Shortcut to Homescreen
              </h3>
              <button
                type="button"
                onClick={() => setInstallOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-background text-on-surface-variant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <InstallAppHelper language={state.profile.language} />
          </div>
        </div>
      )}

      <LanguagePickerSheet
          open={langSheetOpen}
          selected={state.profile.language}
          onSelect={handleLanguageSelect}
          onClose={() => setLangSheetOpen(false)}
        />

        {alertSheetOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center"
            onClick={() => setAlertSheetOpen(false)}
          >
            <div
              className="w-full max-w-[400px] rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="font-heading text-lg text-primary">
                    🔔 Preview Timely Meal Alert
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    See how Sangini nudges you at each meal time
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAlertSheetOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-low"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-2">
                {[
                  { label: "Morning (6:00 – 10:30 AM)", h: 8, m: 30, emoji: "🌅" },
                  { label: "Lunch (10:31 AM – 3:30 PM)", h: 12, m: 0, emoji: "🍽️" },
                  { label: "Snacks (3:31 – 6:30 PM)", h: 16, m: 30, emoji: "☕" },
                  { label: "Dinner (6:31 – 10:30 PM)", h: 19, m: 30, emoji: "🌙" },
                ].map((slot) => (
                  <button
                    key={slot.label}
                    type="button"
                    onClick={() => handlePreviewAlert(slot.h, slot.m)}
                    className="flex min-h-[46px] w-full items-center justify-between rounded-xl border border-outline-variant bg-surface-container-low px-3.5 text-left text-xs font-semibold text-on-surface transition active:scale-[0.98]"
                  >
                    <span>
                      {slot.emoji} {slot.label}
                    </span>
                    <span className="text-primary">Preview →</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const startMemoryReplyWithMic = (msgId: string, questionLabel: string) => {
    setActiveMemoryQuestionId(msgId);
    inputRef.current?.focus();

    if (!isSpeechRecognitionSupported()) {
      setVoiceNotice(`Type your answer for ${questionLabel} below.`);
      setTimeout(() => setVoiceNotice(null), 3500);
      return;
    }

    if (listening) {
      stopRecRef.current?.();
      setListening(false);
    }

    setListening(true);
    setVoiceNotice("Listening now — speak your answer...");
    stopRecRef.current = startVoiceRecognition({
      lang: state.profile.language,
      onResult: (transcript) => {
        setListening(false);
        setVoiceNotice(null);
        if (!transcript || transcript.trim().length < 1) {
          setVoiceNotice("Could not hear clearly. Please type or tap mic again.");
          setTimeout(() => setVoiceNotice(null), 3200);
          return;
        }
        submitMessage(transcript, "voice");
      },
      onError: () => {
        setListening(false);
        setVoiceNotice("Mic permission blocked. Please type your answer below.");
        setTimeout(() => setVoiceNotice(null), 3500);
      },
      onEnd: () => {
        setListening(false);
      },
    });
  };

  // ==================== VIEW 2: SANGINI LIVE CHAT THREAD ====================
  return (
    <div className="flex min-h-screen flex-col chat-wallpaper">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-primary px-2.5 py-2.5 text-on-primary shadow-sm">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              router.push("/chats");
            }}
            aria-label="Back to All Chats"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition active:bg-primary-container"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setAboutSanginiOpen(true);
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-0.5 text-left transition active:opacity-85"
          >
            <div className="relative shrink-0">
              <div className="h-10 w-10 overflow-hidden rounded-full border border-on-primary-container bg-white">
                <img
                  src={STITCH_MEDIA.sanginiAvatar}
                  alt="Sangini"
                  className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
                />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-primary bg-voice-mic" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate font-heading text-lg leading-tight">
                Sangini
              </h2>
              <p className="truncate text-[11px] text-on-primary-container">
                Online • Aapni Saheli
              </p>
            </div>
          </button>
        </div>

        <div className="relative flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleToggleAutoSpeak}
            aria-label="Toggle voice read-aloud"
            title={state.profile.autoSpeak ? "Mute Voice" : "Unmute Voice"}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition ${
              state.profile.autoSpeak
                ? "bg-voice-mic text-white"
                : "text-white hover:bg-primary-container"
            }`}
          >
            {state.profile.autoSpeak ? (
              <Volume2 className="h-5 w-5" />
            ) : (
              <VolumeX className="h-5 w-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="More options"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-primary-container"
          >
            <MoreVertical className="h-5 w-5" />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest py-1.5 text-on-surface shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setSearchOpen(true);
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 px-4 text-left text-xs font-semibold hover:bg-background"
                >
                  <Search className="h-4 w-4 text-primary" />
                  Search Chat (ચેટમાં શોધો)
                </button>
                <button
                  type="button"
                  onClick={handleExportChat}
                  className="flex min-h-[42px] w-full items-center gap-2.5 px-4 text-left text-xs font-semibold hover:bg-background"
                >
                  <Download className="h-4 w-4 text-primary" />
                  Export Chat (ચેટ એક્સપોર્ટ કરો)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setInstallOpen(true);
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 px-4 text-left text-xs font-semibold hover:bg-background"
                >
                  <Smartphone className="h-4 w-4 text-primary" />
                  Add Shortcut to Homescreen
                </button>
                <button
                  type="button"
                  onClick={handleClearChat}
                  className="flex min-h-[42px] w-full items-center gap-2.5 px-4 text-left text-xs font-semibold text-error hover:bg-error-container/30"
                >
                  <Trash2 className="h-4 w-4" />
                  Clear All Chat (બધી ચેટ સાફ કરો)
                </button>
                <div className="my-1 border-t border-outline-variant/60" />
                <Link
                  href="/guide"
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-medium hover:bg-background"
                >
                  <HelpCircle className="h-4 w-4 text-on-surface-variant" />
                  App Guide
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    handlePinClick();
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 px-4 text-left text-xs font-medium hover:bg-background"
                >
                  <Lock className="h-4 w-4 text-on-surface-variant" />
                  {state.profile.pinEnabled ? "Lock App (PIN)" : "Enable PIN Lock"}
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {searchOpen && (
        <div className="sticky top-[60px] z-20 flex items-center gap-2 border-b border-outline-variant bg-surface-container-lowest px-3 py-2 shadow-sm">
          <Search className="h-4 w-4 shrink-0 text-primary" />
          <input
            type="text"
            autoFocus
            value={threadSearch}
            onChange={(e) => setThreadSearch(e.target.value)}
            placeholder="Search messages in chat..."
            className="min-h-[34px] flex-1 bg-transparent text-xs outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setThreadSearch("");
              setSearchOpen(false);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-background text-on-surface-variant"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <main className="flex flex-1 flex-col gap-3 overflow-y-auto px-3 pb-36 pt-4">
        {/* Dynamic Chat Stream (Voice/Text entries, reminders & live Receipts — zero hardcoded sample cards) */}
        {(() => {
          const visibleMessages = state.chat
            .filter((m) => m.kind !== "tithi" && m.kind !== "dishes")
            .filter(
              (m) =>
                !threadSearch.trim() ||
                m.text.toLowerCase().includes(threadSearch.trim().toLowerCase())
            );
          if (visibleMessages.length === 0) {
            return (
              <div className="my-auto flex flex-col items-center justify-center px-6 py-16 text-center">
                <p className="text-sm font-semibold text-on-surface">
                  {threadSearch.trim()
                    ? "No matching messages found."
                    : state.profile.language === "gu" || state.profile.language === "gujlish"
                    ? "કોઈ સંદેશ નથી. નીચે લખીને અથવા માઈક દબાવીને સંગીની સાથે વાત કરો."
                    : state.profile.language === "hi" || state.profile.language === "hinglish"
                    ? "अभी कोई संदेश नहीं है। नीचे लिखकर या माइक दबाकर संगीनी से बात करें।"
                    : "No messages yet. Type or tap the mic below to chat with Sangini."}
                </p>
              </div>
            );
          }
          return visibleMessages.map((msg) => {
            if (msg.sender === "user") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-bubble-outgoing px-3.5 py-2 text-sm text-on-surface shadow-sm">
                    <div className="flex items-start gap-1.5">
                      <Mic className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      <span>{msg.text}</span>
                    </div>
                    <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-on-surface-variant">
                      {formatTime(msg.timestamp)}
                      <CheckCheck className="h-3.5 w-3.5 text-primary" />
                    </p>
                  </div>
                </div>
              );
            }

            if (msg.kind === "receipt" && msg.expenseId) {
              const expense = state.expenses.find((e) => e.id === msg.expenseId);
              if (!expense) return null;
              return (
                <div key={msg.id} className="flex justify-start">
                  <ReceiptCard
                    expense={expense}
                    monthlyTotal={monthlyTotal}
                    timestampLabel={formatTime(msg.timestamp)}
                    onUpdate={(patch) => updateExpense(expense.id, patch)}
                    onUndo={() => deleteExpense(expense.id)}
                  />
                </div>
              );
            }

            if (msg.kind === "expense_confirm" && msg.expenseConfirm) {
              return (
                <div key={msg.id} className="flex justify-start">
                  <ExpenseConfirmCard
                    msg={msg}
                    timestampLabel={formatTime(msg.timestamp)}
                  />
                </div>
              );
            }

            if (msg.kind === "staff_prompt" && msg.staffPrompt) {
              return (
                <div key={msg.id} className="flex justify-start">
                  <StaffAttendanceChatCard
                    msg={msg}
                    timestampLabel={formatTime(msg.timestamp)}
                  />
                </div>
              );
            }

            if (msg.kind === "meal_reminder_card" && msg.mealReminder) {
              return (
                <div key={msg.id} className="flex justify-start">
                  <MealReminderChatCard
                    mealTime={msg.mealReminder.mealTime}
                    forTomorrow={msg.mealReminder.forTomorrow}
                    dayIndex={msg.mealReminder.dayIndex}
                    timestampLabel={formatTime(msg.timestamp)}
                  />
                </div>
              );
            }

            if (msg.kind === "vendor_pick" && msg.pendingExpense) {
              const pending = msg.pendingExpense;
              const isResolved = resolvedPickIds.includes(msg.id);
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-[95%] rounded-2xl rounded-tl-sm border border-primary/25 bg-bubble-incoming p-3.5 shadow-sm">
                    <p className="text-sm font-semibold text-on-surface">{msg.text}</p>
                    {isResolved ? (
                      <p className="mt-2 text-xs font-medium text-success">
                        Assigned and saved. See receipt below.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {state.vendors.map((v) => (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() =>
                                assignPendingExpense(
                                  msg.id,
                                  pending,
                                  v.name,
                                  "Other"
                                )
                              }
                              className="min-h-[36px] rounded-full border border-outline-variant bg-surface-container-low px-3 text-xs font-semibold text-on-surface transition active:scale-95"
                            >
                              {v.name}
                            </button>
                          ))}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              assignPendingExpense(msg.id, pending, "Others", "Other")
                            }
                            className="min-h-[40px] flex-1 rounded-full bg-saffron-soft px-3 text-xs font-semibold text-secondary transition active:scale-95"
                          >
                            Others (પરચુરણ ખર્ચ)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setNewVendorForMsg(
                                newVendorForMsg === msg.id ? null : msg.id
                              )
                            }
                            className="min-h-[40px] rounded-full border border-primary/30 bg-mint-soft px-3 text-xs font-semibold text-primary transition active:scale-95"
                          >
                            + Add New Vendor
                          </button>
                        </div>

                        {newVendorForMsg === msg.id && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (!newVendorName.trim()) return;
                              const created = addVendor({
                                name: newVendorName.trim(),
                              });
                              setNewVendorName("");
                              setNewVendorForMsg(null);
                              assignPendingExpense(msg.id, pending, created.name, "Other");
                            }}
                            className="flex gap-2"
                          >
                            <input
                              type="text"
                              required
                              value={newVendorName}
                              onChange={(e) => setNewVendorName(e.target.value)}
                              placeholder="Vendor name"
                              className="min-h-[38px] flex-1 rounded-xl border border-outline-variant px-3 text-xs outline-none focus:border-primary"
                            />
                            <button
                              type="submit"
                              className="min-h-[38px] rounded-xl bg-primary px-3 text-xs font-semibold text-white"
                            >
                              Save
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                    <p className="mt-1.5 text-right text-[10px] text-on-surface-variant tabular-nums">
                      {formatTime(msg.timestamp)}
                    </p>
                  </div>
                </div>
              );
            }

            if (msg.kind === "meal_checkin" && msg.mealCheckIn) {
              const ci = msg.mealCheckIn;
              const isOtherOpen = otherDishOpenFor === msg.id;

              const submitCheckInDish = (dishName: string) => {
                const cleaned = dishName.trim();
                if (!cleaned || ci.resolved) return;
                const skippedDishes = ci.suggestedDishes.filter(
                  (d) => d.toLowerCase() !== cleaned.toLowerCase()
                );
                resolveMealCheckIn(msg.id, cleaned);
                recordMealHistory({
                  mealTime: ci.mealTime,
                  dishName: cleaned,
                  skippedDishes,
                });
                setOtherDishOpenFor(null);
                setOtherDishDraft("");

                const lang = state.profile.language;
                const reasonText =
                  lang === "gu" || lang === "gujlish"
                    ? "આ કારણ જણાવવાથી ભવિષ્યમાં હું તમારી પસંદ મુજબ વધુ સારી વાનગીઓ બતાવી શકીશ — +15 Smart Rasoi Coins મેળવો"
                    : lang === "hi" || lang === "hinglish"
                    ? "यह कारण बताने से भविष्य में मैं आपकी पसंद के अनुसार बेहतर डिश सुझा पाऊँगी — +15 Smart Rasoi Coins पाएँ"
                    : "Sharing this reason helps me suggest better meals for your family next time — earn +15 Smart Rasoi Coins.";
                addChatMessage({
                  sender: "sangini",
                  kind: "meal_reason",
                  text: reasonText,
                  mealReason: {
                    mealTime: ci.mealTime,
                    chosenDish: cleaned,
                    skippedDishes,
                  },
                });
              };

              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="w-full max-w-[95%] rounded-2xl rounded-tl-sm border border-primary/25 bg-bubble-incoming p-3.5 shadow-sm">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-primary">
                      +30 Min Meal Check-In
                    </p>
                    <p className="mt-1 text-sm font-semibold leading-snug text-on-surface">
                      {msg.text}
                    </p>

                    {!ci.resolved ? (
                      <div className="mt-2.5 space-y-1.5">
                        {ci.suggestedDishes.map((dish) => (
                          <button
                            key={dish}
                            type="button"
                            onClick={() => submitCheckInDish(dish)}
                            className="flex min-h-[38px] w-full items-center justify-between rounded-xl border border-primary/20 bg-mint-soft/70 px-3 text-left text-xs font-semibold text-primary transition active:scale-[0.98]"
                          >
                            <span>{dish}</span>
                            <span className="text-[10px] font-normal">Select</span>
                          </button>
                        ))}
                        {!isOtherOpen ? (
                          <button
                            type="button"
                            onClick={() => setOtherDishOpenFor(msg.id)}
                            className="min-h-[38px] w-full rounded-xl border border-dashed border-secondary/50 bg-saffron-soft/60 px-3 text-xs font-semibold text-secondary"
                          >
                            બીજું કંઈક બનાવ્યું (Something Else)
                          </button>
                        ) : (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              submitCheckInDish(otherDishDraft);
                            }}
                            className="flex gap-1.5"
                          >
                            <input
                              type="text"
                              autoFocus
                              required
                              value={otherDishDraft}
                              onChange={(e) => setOtherDishDraft(e.target.value)}
                              placeholder="Type dish name..."
                              className="min-h-[38px] flex-1 rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
                            />
                            <button
                              type="submit"
                              className="min-h-[38px] rounded-xl bg-primary px-3 text-xs font-semibold text-white"
                            >
                              Save
                            </button>
                          </form>
                        )}
                      </div>
                    ) : (
                      <p className="mt-2 rounded-lg bg-mint-soft px-2.5 py-1.5 text-xs font-semibold text-primary">
                        Cooked Today: {ci.chosenDish}
                      </p>
                    )}
                    <p className="mt-1.5 text-right text-[10px] text-on-surface-variant tabular-nums">
                      {formatTime(msg.timestamp)}
                    </p>
                  </div>
                </div>
              );
            }

            if (msg.kind === "meal_reason" && msg.mealReason) {
              const mr = msg.mealReason;
              const pickerOpen = dislikePickerMsgId === msg.id;
              const skippedOptions =
                mr.skippedDishes.length > 0
                  ? mr.skippedDishes
                  : ["Bhindi", "Karela", "Ringan", "Dudhi"];
              const selectedSkip =
                skippedVeggieChoice[msg.id] || skippedOptions[0];

              const finishReason = (label: string) => {
                resolveMealReason(msg.id);
                addCoins(15);
                addChatMessage({
                  sender: "sangini",
                  kind: "text",
                  text: `Thank you for sharing (${label}). You earned 15 Smart Rasoi Coins.`,
                });
              };

              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="w-full max-w-[95%] rounded-2xl rounded-tl-sm border border-secondary/35 bg-saffron-soft p-3.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-secondary">
                        Smart Rasoi Learning
                      </span>
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-white">
                        +15 Smart Rasoi Coins
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs font-medium leading-snug text-on-surface">
                      {msg.text}
                    </p>

                    {!mr.resolved ? (
                      <div className="mt-2.5 space-y-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDislikePickerMsgId((prev) =>
                              prev === msg.id ? null : msg.id
                            )
                          }
                          className="min-h-[38px] w-full rounded-xl border border-secondary/30 bg-white px-3 py-2 text-left text-xs font-semibold text-on-surface"
                        >
                          ઘરના સભ્યોને સૂચવેલ શાક નથી ભાવતું (Family member dislikes suggested veggie)
                        </button>

                        {pickerOpen && (
                          <div className="space-y-2 rounded-xl border border-primary/25 bg-white p-2.5">
                            <p className="text-[11px] font-semibold text-primary">
                              1. Select skipped veggie / dish:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {skippedOptions.map((veg) => (
                                <button
                                  key={veg}
                                  type="button"
                                  onClick={() =>
                                    setSkippedVeggieChoice((prev) => ({
                                      ...prev,
                                      [msg.id]: veg,
                                    }))
                                  }
                                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                    selectedSkip === veg
                                      ? "bg-secondary text-white"
                                      : "border border-outline-variant bg-background text-on-surface"
                                  }`}
                                >
                                  {veg}
                                </button>
                              ))}
                            </div>
                            <p className="pt-1 text-[11px] font-semibold text-primary">
                              2. Which family member dislikes {selectedSkip}?
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {state.familyMembers.map((m) => {
                                const relLabel = formatRelationLabel(
                                  m.relation,
                                  m.gender
                                );
                                return (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => {
                                      resolveMealReason(msg.id);
                                      setDislikePickerMsgId(null);
                                      addChatMessage({
                                        sender: "sangini",
                                        kind: "memory_confirm",
                                        text: "કૃપા કરીને ખાતરી કરો — શું હું આ માહિતી નીચે મુજબ સેવ કરું?",
                                        memoryConfirm: {
                                          memberId: m.id,
                                          memberName: m.name,
                                          relationLabel: relLabel,
                                          fieldKey: "dislikedVeggies",
                                          fieldLabel: "Disliked Veggies",
                                          value: selectedSkip,
                                        },
                                      });
                                    }}
                                    className="rounded-full border border-primary/30 bg-mint-soft px-2.5 py-1 text-[11px] font-semibold text-primary"
                                  >
                                    {m.name} ({relLabel})
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            finishReason("Used available fridge veggies")
                          }
                          className="min-h-[38px] w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-left text-xs font-semibold text-on-surface"
                        >
                          ઘરમાં હાજર શાકભાજી વાપરી (Used available fridge veggies)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            finishReason("Guests / Special occasion")
                          }
                          className="min-h-[38px] w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-left text-xs font-semibold text-on-surface"
                        >
                          મહેમાન આવ્યા હતા / ખાસ દિવસ (Guests / Special occasion)
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            finishReason("Wanted something quick & light")
                          }
                          className="min-h-[38px] w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-left text-xs font-semibold text-on-surface"
                        >
                          ઝડપી અને હળવું બનાવવું હતું (Wanted something quick &amp; light)
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] font-semibold text-primary">
                        Noted in Smart Rasoi memory.
                      </p>
                    )}
                    <p className="mt-1.5 text-right text-[10px] text-on-surface-variant tabular-nums">
                      {formatTime(msg.timestamp)}
                    </p>
                  </div>
                </div>
              );
            }

            if (msg.kind === "memory_question" && msg.memoryQuestion) {
              const mq = msg.memoryQuestion;
              const isActive = activeMemoryQuestionId === msg.id;
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="w-full max-w-[95%] rounded-2xl rounded-tl-sm border border-secondary/35 bg-saffron-soft p-3.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-secondary">
                        Family Taste Vault
                      </span>
                      <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[10px] font-semibold text-white">
                        +15 Memory Coins
                      </span>
                    </div>

                    <p className="mt-2 text-sm font-semibold leading-snug text-on-surface">
                      {msg.text}
                    </p>

                    <div className="mt-2.5 space-y-1.5 rounded-xl bg-white/85 p-2.5 text-[11px] leading-snug text-on-surface-variant">
                      <p>
                        <strong className="text-primary">Privacy: </strong>
                        {mq.privacyNote}
                      </p>
                      <p>
                        <strong className="text-secondary">
                          આનાથી તમને શું ફાયદો થશે?{" "}
                        </strong>
                        {mq.benefitNote}
                      </p>
                    </div>

                    {!mq.dismissed && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => startMemoryReplyWithMic(msg.id, mq.fieldLabel)}
                          className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold text-white transition active:scale-95 ${
                            isActive && listening
                              ? "animate-pulse bg-error"
                              : "bg-primary"
                          }`}
                        >
                          <Mic className="h-3.5 w-3.5" />
                          {isActive && listening
                            ? "Listening now — speak..."
                            : "Reply (જવાબ આપો)"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            speakText(
                              `${msg.text} ${mq.benefitNote}`,
                              state.profile.language,
                              {
                                rate:
                                  state.profile.voiceRate ??
                                  getDefaultRateForLang(state.profile.language),
                                voiceName: state.profile.preferredVoiceName,
                              }
                            );
                          }}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-full border border-primary/30 bg-white px-3 text-xs font-semibold text-primary"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          Listen
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            dismissMemoryQuestion(msg.id);
                            if (activeMemoryQuestionId === msg.id) {
                              setActiveMemoryQuestionId(null);
                            }
                          }}
                          className="min-h-[38px] rounded-full border border-outline-variant bg-white px-3 text-xs font-semibold text-on-surface-variant"
                        >
                          પછી કહીશ
                        </button>
                      </div>
                    )}
                    <p className="mt-1.5 text-right text-[10px] text-on-surface-variant tabular-nums">
                      {formatTime(msg.timestamp)}
                    </p>
                  </div>
                </div>
              );
            }

            if (msg.kind === "memory_confirm" && msg.memoryConfirm) {
              const mc = msg.memoryConfirm;
              const targetMemberId = selectedMemberOverride[msg.id] || mc.memberId;
              const targetMember =
                state.familyMembers.find((m) => m.id === targetMemberId) || null;
              const displayMemberName = targetMember?.name || mc.memberName;
              const displayRelation = targetMember
                ? formatRelationLabel(targetMember.relation, targetMember.gender)
                : mc.relationLabel;
              const isEditingVal = editingConfirmMsgId === msg.id;
              const finalValue = isEditingVal ? confirmValueDraft : mc.value;

              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="w-full max-w-[95%] rounded-2xl rounded-tl-sm border-2 border-primary bg-bubble-incoming p-3.5 shadow-md">
                    <p className="text-xs font-bold leading-snug text-primary">
                      કૃપા કરીને ખાતરી કરો — શું હું આ માહિતી નીચે મુજબ સેવ કરું? (Please confirm before saving)
                    </p>

                    <div className="mt-2.5 space-y-1.5 rounded-xl bg-mint-soft/60 p-3 text-xs text-on-surface">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-on-surface-variant">
                          Member Name &amp; Relation:
                        </span>
                        <span className="font-bold text-on-surface">
                          {displayMemberName} ({displayRelation})
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-on-surface-variant">
                          Field Being Updated:
                        </span>
                        <span className="font-bold text-on-surface">
                          {mc.fieldLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-on-surface-variant">
                          Value to Save:
                        </span>
                        {!isEditingVal ? (
                          <span className="font-bold text-primary">
                            {finalValue}
                          </span>
                        ) : (
                          <input
                            type="text"
                            value={confirmValueDraft}
                            onChange={(e) => setConfirmValueDraft(e.target.value)}
                            className="min-h-[32px] w-40 rounded-lg border border-primary bg-white px-2 text-xs font-semibold text-on-surface outline-none"
                          />
                        )}
                      </div>
                    </div>

                    {changingMemberMsgId === msg.id && !mc.resolved && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 rounded-xl border border-outline-variant bg-background p-2">
                        {state.familyMembers.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSelectedMemberOverride((prev) => ({
                                ...prev,
                                [msg.id]: m.id,
                              }));
                              setChangingMemberMsgId(null);
                            }}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                              m.id === targetMemberId
                                ? "bg-primary text-white"
                                : "border border-outline-variant bg-white text-on-surface"
                            }`}
                          >
                            {m.name} ({formatRelationLabel(m.relation, m.gender)})
                          </button>
                        ))}
                      </div>
                    )}

                    {!mc.resolved ? (
                      <div className="mt-3 space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            const trimmedVal = finalValue.trim();
                            if (!trimmedVal) return;
                            updateFamilyMember(targetMemberId, {
                              [mc.fieldKey]: trimmedVal,
                            } as Partial<FamilyMember>);
                            addCoins(15);
                            resolveMemoryConfirm(msg.id);
                            setEditingConfirmMsgId(null);
                            setChangingMemberMsgId(null);
                            addChatMessage({
                              sender: "sangini",
                              kind: "text",
                              text: `Saved ${mc.fieldLabel} (${trimmedVal}) for ${displayMemberName}. You earned 15 Memory Coins.`,
                            });
                          }}
                          className="min-h-[40px] w-full rounded-full bg-primary px-4 text-xs font-semibold text-white transition active:scale-[0.98]"
                        >
                          Confirm &amp; Save (+15 Coins)
                        </button>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setChangingMemberMsgId((prev) =>
                                prev === msg.id ? null : msg.id
                              )
                            }
                            className="min-h-[36px] rounded-full border border-primary/30 bg-mint-soft px-2.5 text-[11px] font-semibold text-primary"
                          >
                            સભ્ય બદલો (Change)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!isEditingVal) {
                                setConfirmValueDraft(mc.value);
                                setEditingConfirmMsgId(msg.id);
                              } else {
                                resolveMemoryConfirm(msg.id);
                                setEditingConfirmMsgId(null);
                              }
                            }}
                            className="min-h-[36px] rounded-full border border-outline-variant bg-white px-2.5 text-[11px] font-semibold text-on-surface-variant"
                          >
                            {isEditingVal ? "Cancel" : "સુધારો / રદ કરો (Edit)"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-2.5 text-[11px] font-semibold text-primary">
                        Completed
                      </p>
                    )}
                    <p className="mt-1.5 text-right text-[10px] text-on-surface-variant tabular-nums">
                      {formatTime(msg.timestamp)}
                    </p>
                  </div>
                </div>
              );
            }

            if (msg.kind === "organizer_result" && msg.organizerResult) {
              const org = msg.organizerResult;
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="w-full max-w-[95%] overflow-hidden rounded-2xl rounded-tl-sm border border-primary/20 bg-bubble-incoming shadow-sm">
                    <div className="flex items-center justify-between gap-2 bg-mint-soft px-3.5 py-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                          Completed Makeover
                        </p>
                        <p className="truncate text-sm font-semibold text-on-surface">
                          {org.detectedSpace}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-[10px] font-semibold text-white">
                        +{org.coinsEarned} Organizer Coins Earned
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 p-2.5">
                      <div className="relative h-28 overflow-hidden rounded-xl bg-background">
                        <img
                          src={org.beforeThumb}
                          alt="Before"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[9px] font-semibold text-white">
                          BEFORE
                        </span>
                      </div>
                      <div className="relative h-28 overflow-hidden rounded-xl bg-background">
                        <img
                          src={org.afterThumb}
                          alt="After"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute left-1.5 top-1.5 rounded-full bg-primary/90 px-2 py-0.5 text-[9px] font-semibold text-white">
                          {org.isRealAi ? "AFTER (AI)" : "AFTER"}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 px-3.5 pb-3.5">
                      <ol className="space-y-1 text-xs leading-snug text-on-surface">
                        {org.steps.slice(0, 3).map((step, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-mint-soft text-[10px] font-bold text-primary">
                              {i + 1}
                            </span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ol>

                      <Link
                        href="/organizer"
                        className="inline-flex min-h-[38px] w-full items-center justify-center rounded-full bg-primary px-4 text-xs font-semibold text-white"
                      >
                        View &amp; Download After Photo
                      </Link>
                      <p className="pt-0.5 text-right text-[10px] text-on-surface-variant tabular-nums">
                        {formatTime(msg.timestamp)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            }

            if (msg.kind === "voice_helper") {
              const examples = [
                { icon: "🥛", text: "2 liter doodh ₹130" },
                { icon: "🧹", text: "Kamlabai aaj chutti par che" },
                { icon: "🥬", text: "Batata ane tameta ₹80" },
                { icon: "👕", text: "Presswala 10 kapda ₹100" },
              ];
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-[94%] rounded-2xl rounded-tl-sm border border-secondary/30 bg-bubble-incoming p-3.5 shadow-sm">
                    <p className="text-sm font-medium leading-snug text-on-surface">
                      {msg.text}
                    </p>
                    <div className="mt-2.5 flex flex-col gap-1.5">
                      {examples.map((ex) => (
                        <button
                          key={ex.text}
                          type="button"
                          onClick={() => submitMessage(ex.text, "chip")}
                          className="flex min-h-[38px] w-full items-center gap-2 rounded-xl border border-primary/20 bg-mint-soft/70 px-3 text-left text-xs font-semibold text-primary transition active:scale-[0.98]"
                        >
                          <span>{ex.icon}</span>
                          <span>&ldquo;{ex.text}&rdquo;</span>
                        </button>
                      ))}
                    </div>
                    <Link
                      href="/guide"
                      className="mt-2.5 inline-flex min-h-[34px] w-full items-center justify-center rounded-full bg-saffron-soft text-xs font-semibold text-secondary"
                    >
                      📖 Open Full App Guide
                    </Link>
                    <p className="mt-1.5 text-right text-[10px] text-on-surface-variant tabular-nums">
                      {formatTime(msg.timestamp)}
                    </p>
                  </div>
                </div>
              );
            }

            if (msg.kind === "fallback") {
              return (
                <div key={msg.id} className="flex flex-col items-start gap-2">
                  <div className="max-w-[90%] rounded-2xl rounded-tl-sm border border-primary/20 bg-bubble-incoming p-3.5 text-sm leading-relaxed text-on-surface shadow-sm">
                    <p>{msg.text}</p>
                    <p className="mt-1 text-right text-[10px] text-on-surface-variant tabular-nums">
                      {formatTime(msg.timestamp)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Link
                      href="/rasoi"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-primary/25 bg-saffron-soft px-3 text-xs font-semibold text-secondary"
                    >
                      🍽️ Aaj Ki Rasoi
                    </Link>
                    <Link
                      href="/hisab"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-primary/25 bg-mint-soft px-3 text-xs font-semibold text-primary"
                    >
                      📒 Log Ghar Hisab
                    </Link>
                    <Link
                      href="/hunar"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-tertiary/25 bg-[#FCECE4] px-3 text-xs font-semibold text-tertiary"
                    >
                      ✨ Mera Hunar
                    </Link>
                  </div>
                </div>
              );
            }

            if (msg.kind === "note") {
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-[86%] rounded-2xl rounded-tl-sm border border-outline-variant bg-bubble-incoming p-3 shadow-sm">
                    <span className="inline-block rounded-full bg-saffron-soft px-2 py-0.5 text-[10px] font-semibold text-secondary">
                      ✓ {msg.noteTag || "Note Saved"}
                    </span>
                    <p className="mt-1 text-sm text-on-surface">{msg.text}</p>
                    <p className="mt-1 text-right text-[10px] text-on-surface-variant tabular-nums">
                      {formatTime(msg.timestamp)}
                    </p>
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex justify-start">
                <div className="max-w-[86%] rounded-2xl rounded-tl-sm border border-outline-variant bg-bubble-incoming px-3.5 py-2.5 text-sm text-on-surface shadow-sm">
                  <p>{msg.text}</p>
                  <p className="mt-1 text-right text-[10px] text-on-surface-variant tabular-nums">
                    {formatTime(msg.timestamp)}
                  </p>
                </div>
              </div>
            );
          });
        })()}

        <div ref={bottomRef} />
      </main>

      {voiceNotice && (
        <div className="mx-3 mb-1.5 rounded-xl bg-primary px-3 py-2 text-center text-xs font-medium text-white">
          {voiceNotice}
        </div>
      )}

      {/* Fixed Bottom Dock (always pinned to screen bottom) */}
      <footer className="fixed bottom-0 left-1/2 z-30 flex w-full max-w-[420px] -translate-x-1/2 flex-col gap-2 border-t border-outline-variant bg-surface-container-low/95 px-3 py-2 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] backdrop-blur-sm">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={handleShowVoiceHelper}
            className="min-h-[36px] shrink-0 rounded-full border border-secondary/35 bg-saffron-soft px-3 text-xs font-semibold text-secondary transition active:scale-95"
          >
            {langPack.howToSpeakLabel}
          </button>
          {langPack.voiceChips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => submitMessage(chip, "chip")}
              className="min-h-[36px] shrink-0 rounded-full border border-outline-variant bg-surface-container-lowest px-3 text-xs font-medium text-primary transition active:scale-95"
            >
              {chip}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitMessage(inputText, "manual");
            }}
            className="flex min-h-[48px] flex-1 items-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5"
          >
            <input
              ref={inputRef}
              id="chat-message-input"
              name="chat-message-input"
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                listening
                  ? "Listening now — speak your answer..."
                  : "Type or hold mic to speak..."
              }
              className="flex-1 bg-transparent text-sm text-on-surface outline-none"
            />
            {inputText.trim() ? (
              <button
                type="submit"
                aria-label="Send"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white"
              >
                <Send className="h-4 w-4" />
              </button>
            ) : (
              <Link
                href="/organizer"
                aria-label="Open camera for Room Organizer"
                className="text-on-surface-variant hover:text-primary"
              >
                <Camera className="h-5 w-5" />
              </Link>
            )}
          </form>

          <button
            type="button"
            onClick={handleMicToggle}
            aria-label="Hold to speak"
            className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-md transition active:scale-95 ${
              listening ? "animate-pulse bg-error text-white" : "bg-voice-mic text-on-surface"
            }`}
          >
            {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
        </div>

        {/* WhatsApp In-App Browser Mic Fallback Tip */}
        <p className="text-center text-[10px] leading-tight text-on-surface-variant">
          {state.profile.language === "gu"
            ? "માઈક કામ ન કરે તો ઉપર ⋮ દબાવી 'Open in Chrome' કરો, અથવા ઉપરના ઉદાહરણ પર ટેપ કરો."
            : state.profile.language === "hi"
            ? "माइक काम न करे तो ऊपर ⋮ दबाकर 'Open in Chrome' करें, या ऊपर दिए उदाहरण पर टैप करें।"
            : "Mic not working? Tap ⋮ → 'Open in Chrome', or tap any sample chip above."}
        </p>
      </footer>

      {/* About Sangini Profile Sheet */}
      {aboutSanginiOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setAboutSanginiOpen(false)}
        >
          <div
            className="w-full max-w-[400px] rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-primary">
                About Sangini (સંગીની પરિચય)
              </span>
              <button
                type="button"
                onClick={() => setAboutSanginiOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-background text-on-surface-variant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col items-center text-center">
              <div className="h-24 w-24 overflow-hidden rounded-full border-2 border-primary bg-white shadow-md">
                <img
                  src={STITCH_MEDIA.sanginiAvatar}
                  alt="Sangini"
                  className="h-full w-full scale-125 rounded-full object-cover object-[50%_22%]"
                />
              </div>
              <h3 className="mt-3 font-heading text-xl text-on-surface">
                Sangini — તમારી ઘરની સાચી સહેલી
              </h3>
              <p className="mt-0.5 text-xs font-semibold text-primary">
                AI Home, Kitchen &amp; Hunar Companion
              </p>
              <p className="mt-3 rounded-2xl bg-mint-soft/60 p-3.5 text-xs leading-relaxed text-on-surface">
                A supportive, non-judgmental digital friend built to reduce daily kitchen stress, simplify household accounts (Ghar Hisab), protect personal wellness, and celebrate every homemaker&apos;s hidden talents (Mera Hunar). All your personal data stays 100 percent private on your own phone.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <Link
                href="/guide"
                onClick={() => setAboutSanginiOpen(false)}
                className="flex min-h-[40px] items-center justify-center rounded-xl bg-mint-soft px-2 text-center text-[11px] font-semibold text-primary"
              >
                Open App Guide
              </Link>
              <button
                type="button"
                onClick={() => {
                  setAboutSanginiOpen(false);
                  setSearchOpen(true);
                }}
                className="flex min-h-[40px] items-center justify-center rounded-xl bg-background px-2 text-[11px] font-semibold text-on-surface"
              >
                Search Chat
              </button>
              <button
                type="button"
                onClick={() => {
                  setAboutSanginiOpen(false);
                  handleClearChat();
                }}
                className="flex min-h-[40px] items-center justify-center rounded-xl bg-error-container/40 px-2 text-[11px] font-semibold text-error"
              >
                Clear Chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Shortcut to Homescreen Modal */}
      {installOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setInstallOpen(false)}
        >
          <div
            className="w-full max-w-[400px] space-y-3 rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-lg text-primary">
                Add Shortcut to Homescreen
              </h3>
              <button
                type="button"
                onClick={() => setInstallOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-background text-on-surface-variant"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <InstallAppHelper language={state.profile.language} />
          </div>
        </div>
      )}

      <LanguagePickerSheet
        open={langSheetOpen}
        selected={state.profile.language}
        onSelect={handleLanguageSelect}
        onClose={() => setLangSheetOpen(false)}
      />

      {alertSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center"
          onClick={() => setAlertSheetOpen(false)}
        >
          <div
            className="w-full max-w-[400px] rounded-t-3xl bg-surface-container-lowest p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-heading text-lg text-primary">
                  🔔 Preview Timely Meal Alert
                </h3>
                <p className="text-xs text-on-surface-variant">
                  See how Sangini nudges you at each meal time
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAlertSheetOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-low"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2">
              {[
                { label: "Morning (6:00 – 10:30 AM)", h: 8, m: 30, emoji: "🌅" },
                { label: "Lunch (10:31 AM – 3:30 PM)", h: 12, m: 0, emoji: "🍽️" },
                { label: "Snacks (3:31 – 6:30 PM)", h: 16, m: 30, emoji: "☕" },
                { label: "Dinner (6:31 – 10:30 PM)", h: 19, m: 30, emoji: "🌙" },
              ].map((slot) => (
                <button
                  key={slot.label}
                  type="button"
                  onClick={() => handlePreviewAlert(slot.h, slot.m)}
                  className="flex min-h-[46px] w-full items-center justify-between rounded-xl border border-outline-variant bg-surface-container-low px-3.5 text-left text-xs font-semibold text-on-surface transition active:scale-[0.98]"
                >
                  <span>
                    {slot.emoji} {slot.label}
                  </span>
                  <span className="text-primary">Preview →</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
