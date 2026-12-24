"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Plus,
  Users,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { getTodayIsoDate } from "@/lib/memoryProfiler";
import {
  computeHomeStaffDashboardSummary,
  STAFF_CATEGORIES,
} from "@/lib/homeStaff";
import type {
  AttendanceStatus,
  StaffCategory,
  StaffMember,
} from "@/types/sangini";

const STATUS_LABELS_GU: Record<AttendanceStatus, string> = {
  present: "હાજર",
  absent: "ગેરહાજર",
  half_day: "અડધો દિવસ",
};

const STATUS_BADGE_CLASSES: Record<AttendanceStatus, string> = {
  present: "bg-[#D9FDD3] text-[#075E54] border-[#075E54]/25",
  absent: "bg-[#FFDAD6] text-[#93000A] border-[#BA1A1A]/25",
  half_day: "bg-[#FFEDE3] text-[#663500] border-[#FE932C]/40",
};

interface FeedbackBanner {
  tone: "success" | "info" | "error";
  text: string;
}

/**
 * Prominent Home Dashboard card for Home Staff (ઘરનો સ્ટાફ).
 * Reuses the exact existing Home Staff store, attendance logs, and calculations.
 * Strictly separate from Ghar Hisab vendor ledgers — never creates financial transactions.
 */
export function HomeStaffDashboardCard() {
  const { state, hydrated, addHomeStaff, recordStaffAttendance } = useSangini();
  const todayIso = getTodayIsoDate();

  const summary = useMemo(
    () =>
      computeHomeStaffDashboardSummary(
        state.homeStaff || [],
        state.maidAttendance || [],
        todayIso
      ),
    [state.homeStaff, state.maidAttendance, todayIso]
  );

  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<StaffCategory>("કામવાળા");
  const [newPhone, setNewPhone] = useState("");
  const [newSalary, setNewSalary] = useState("");
  const [pendingChange, setPendingChange] = useState<{
    staff: StaffMember;
    currentStatus: AttendanceStatus;
    nextStatus: AttendanceStatus;
  } | null>(null);

  const showFeedback = (tone: FeedbackBanner["tone"], text: string) => {
    setFeedback({ tone, text });
  };

  const resetAddForm = () => {
    setNewName("");
    setNewCategory("કામવાળા");
    setNewPhone("");
    setNewSalary("");
  };

  const handleQuickAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (!cleaned) {
      showFeedback("error", "કૃપા કરીને સ્ટાફનું નામ લખો.");
      return;
    }
    const parsedSalary = Number(newSalary);
    const salaryAmount =
      newSalary.trim() && Number.isFinite(parsedSalary) && parsedSalary >= 0
        ? parsedSalary
        : 0;

    const res = addHomeStaff({
      name: cleaned,
      category: newCategory,
      phone: newPhone.trim() || undefined,
      salaryAmount,
      salaryFrequency: "monthly",
    });

    if (!res.ok) {
      showFeedback("error", res.error || "સ્ટાફ ઉમેરવામાં ભૂલ થઈ.");
      return;
    }
    if (res.duplicate) {
      showFeedback(
        "info",
        `${res.staff.name} પહેલેથી ${newCategory} માં ઉમેરેલા છે.`
      );
      return;
    }
    resetAddForm();
    setShowAddForm(false);
    showFeedback("success", `${res.staff.name} ઘરના સ્ટાફમાં ઉમેરાઈ ગયા.`);
  };

  const handleQuickMark = (
    staff: StaffMember,
    currentStatus: AttendanceStatus | null,
    nextStatus: AttendanceStatus
  ) => {
    if (currentStatus === nextStatus) {
      showFeedback(
        "info",
        `${staff.name} માટે આજે પહેલેથી "${STATUS_LABELS_GU[nextStatus]}" નોંધાયેલું છે.`
      );
      return;
    }

    // Always try non-overwriting upsert first to prevent accidental duplicates
    const res = recordStaffAttendance({
      staffId: staff.id,
      staffName: staff.name,
      date: todayIso,
      status: nextStatus,
      allowOverwrite: false,
    });

    if (res.ok) {
      setPendingChange(null);
      showFeedback(
        "success",
        `${staff.name} માટે આજે "${STATUS_LABELS_GU[nextStatus]}" નોંધાઈ ગયું.`
      );
      return;
    }

    if (res.duplicate) {
      setPendingChange({
        staff,
        currentStatus: currentStatus || "present",
        nextStatus,
      });
      return;
    }

    showFeedback("error", res.error || "હાજરી સેવ કરવામાં ભૂલ થઈ.");
  };

  const handleConfirmOverwrite = () => {
    if (!pendingChange) return;
    const { staff, nextStatus } = pendingChange;
    const res = recordStaffAttendance({
      staffId: staff.id,
      staffName: staff.name,
      date: todayIso,
      status: nextStatus,
      allowOverwrite: true,
    });
    if (res.ok) {
      showFeedback(
        "success",
        `${staff.name} ની આજની હાજરી બદલીને "${STATUS_LABELS_GU[nextStatus]}" કરી.`
      );
    } else {
      showFeedback("error", res.error || "હાજરી બદલવામાં ભૂલ થઈ.");
    }
    setPendingChange(null);
  };

  if (!hydrated) {
    return (
      <section
        aria-label="ઘરનો સ્ટાફ લોડ થઈ રહ્યું છે"
        className="animate-pulse rounded-[20px] border border-[#075E54]/15 bg-white p-4 shadow-card"
      >
        <div className="h-5 w-44 rounded bg-[#EFEAE2]" />
        <div className="mt-3 grid grid-cols-4 gap-2">
          <div className="h-14 rounded-xl bg-[#EFEAE2]" />
          <div className="h-14 rounded-xl bg-[#EFEAE2]" />
          <div className="h-14 rounded-xl bg-[#EFEAE2]" />
          <div className="h-14 rounded-xl bg-[#EFEAE2]" />
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="ઘરનો સ્ટાફ હાજરી"
      className="space-y-3.5 rounded-[20px] border border-[#075E54]/15 bg-white p-4 shadow-card"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#D9FDD3] text-[#075E54]">
            <Users className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <div className="min-w-0">
            <h2 className="font-heading text-lg leading-tight text-[#075E54]">
              ઘરનો સ્ટાફ
            </h2>
            <p className="text-xs text-on-surface-variant">
              આજની હાજરી ({summary.totalActive} સક્રિય)
            </p>
          </div>
        </div>
        <Link
          href="/staff"
          className="inline-flex min-h-[40px] shrink-0 items-center gap-0.5 rounded-full border border-[#075E54]/25 px-3 text-xs font-semibold text-[#075E54] transition active:scale-95"
        >
          <span>બધા જુઓ</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.tone === "error" ? "alert" : "status"}
          className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
            feedback.tone === "success"
              ? "border-[#075E54]/25 bg-[#D9FDD3] text-[#075E54]"
              : feedback.tone === "error"
              ? "border-[#BA1A1A]/30 bg-[#FFDAD6] text-[#93000A]"
              : "border-[#FE932C]/40 bg-[#FFEDE3] text-[#663500]"
          }`}
        >
          <span className="flex items-center gap-1.5">
            {feedback.tone === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="સંદેશ બંધ કરો"
            className="shrink-0 opacity-70"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* A. Today's Attendance Summary */}
      <div className="grid grid-cols-4 gap-2 text-center">
        <div className="rounded-xl bg-[#D9FDD3]/65 px-1.5 py-2.5">
          <p className="font-mono text-base font-bold text-[#075E54] tabular-nums">
            {summary.presentToday}
          </p>
          <p className="text-[11px] font-medium text-[#075E54]">હાજર</p>
        </div>
        <div className="rounded-xl bg-[#FFDAD6]/75 px-1.5 py-2.5">
          <p className="font-mono text-base font-bold text-[#93000A] tabular-nums">
            {summary.absentToday}
          </p>
          <p className="text-[11px] font-medium text-[#93000A]">ગેરહાજર</p>
        </div>
        <div className="rounded-xl bg-[#FFEDE3] px-1.5 py-2.5">
          <p className="font-mono text-base font-bold text-[#663500] tabular-nums">
            {summary.halfDayToday}
          </p>
          <p className="text-[11px] font-medium text-[#663500]">અડધો દિવસ</p>
        </div>
        <div className="rounded-xl bg-[#EFEAE2]/85 px-1.5 py-2.5">
          <p className="font-mono text-base font-bold text-on-surface tabular-nums">
            {summary.notMarkedToday}
          </p>
          <p className="text-[11px] font-medium text-on-surface-variant">
            નોંધ બાકી
          </p>
        </div>
      </div>

      {/* Intentional Attendance Change Confirmation */}
      {pendingChange && (
        <div
          role="dialog"
          aria-label="હાજરી બદલવાની પુષ્ટિ"
          className="space-y-2.5 rounded-2xl border-2 border-[#FE932C]/60 bg-[#FFEDE3]/70 p-3"
        >
          <p className="text-xs font-semibold leading-relaxed text-[#663500]">
            {pendingChange.staff.name} માટે આજે પહેલેથી{" "}
            <span className="font-bold">
              {STATUS_LABELS_GU[pendingChange.currentStatus]}
            </span>{" "}
            નોંધાયેલું છે. બદલીને{" "}
            <span className="font-bold">
              {STATUS_LABELS_GU[pendingChange.nextStatus]}
            </span>{" "}
            કરવું છે?
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleConfirmOverwrite}
              className="min-h-[48px] rounded-full bg-[#075E54] px-3 text-xs font-semibold text-white transition active:scale-95"
            >
              હા, બદલો
            </button>
            <button
              type="button"
              onClick={() => setPendingChange(null)}
              className="min-h-[48px] rounded-full border border-outline-variant bg-white px-3 text-xs font-semibold text-on-surface transition active:scale-95"
            >
              રદ કરો
            </button>
          </div>
        </div>
      )}

      {/* B. Active Staff-wise Quick Attendance OR Friendly Empty State */}
      {summary.totalActive === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#075E54]/30 bg-[#EFEAE2]/45 px-4 py-5 text-center">
          <p className="text-sm font-semibold text-on-surface">
            હજુ કોઈ ઘરનો સ્ટાફ ઉમેર્યો નથી
          </p>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
            કામવાળા, રસોઈયા, ડ્રાઈવર કે માળી ઉમેરો અને અહીંથી એક ટચમાં રોજની હાજરી નોંધો.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {summary.rows.map(({ staff, todayStatus }) => (
            <div
              key={staff.id}
              className="rounded-2xl border border-outline-variant/70 bg-[#FAF9F6] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-on-surface">
                    {staff.name}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    {staff.category}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                    todayStatus
                      ? STATUS_BADGE_CLASSES[todayStatus]
                      : "border-outline-variant bg-white text-on-surface-variant"
                  }`}
                >
                  {todayStatus ? STATUS_LABELS_GU[todayStatus] : "નોંધ બાકી"}
                </span>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {(["present", "absent", "half_day"] as AttendanceStatus[]).map(
                  (status) => {
                    const isActive = todayStatus === status;
                    const activeStyle =
                      status === "present"
                        ? "bg-[#075E54] text-white border-[#075E54]"
                        : status === "absent"
                        ? "bg-[#BA1A1A] text-white border-[#BA1A1A]"
                        : "bg-[#904D00] text-white border-[#904D00]";
                    return (
                      <button
                        key={status}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handleQuickMark(staff, todayStatus, status)}
                        className={`min-h-[48px] rounded-xl border px-2 text-xs font-semibold transition active:scale-95 ${
                          isActive
                            ? activeStyle
                            : "border-outline-variant bg-white text-on-surface"
                        }`}
                      >
                        {status === "half_day"
                          ? "અડધો દિવસ"
                          : STATUS_LABELS_GU[status]}
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Inline Quick Add Staff Form */}
      {showAddForm && (
        <form
          onSubmit={handleQuickAddStaff}
          className="space-y-2.5 rounded-2xl border border-[#075E54]/25 bg-[#ECF2EE]/60 p-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-[#075E54]">
              નવો સ્ટાફ ઉમેરો
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                resetAddForm();
              }}
              aria-label="ફોર્મ બંધ કરો"
              className="text-on-surface-variant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="સ્ટાફનું નામ લખો"
            aria-label="સ્ટાફનું નામ"
            className="min-h-[48px] w-full rounded-xl border border-outline-variant bg-white px-3 text-sm outline-none focus:border-[#075E54]"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as StaffCategory)}
              aria-label="કામનો પ્રકાર"
              className="min-h-[48px] rounded-xl border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-[#075E54]"
            >
              {STAFF_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.value}
                </option>
              ))}
            </select>
            <input
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="મોબાઈલ (વૈકલ્પિક)"
              aria-label="મોબાઈલ નંબર"
              className="min-h-[48px] rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-[#075E54]"
            />
          </div>
          <input
            type="number"
            min={0}
            inputMode="numeric"
            value={newSalary}
            onChange={(e) => setNewSalary(e.target.value)}
            placeholder="માસિક પગાર ₹ (વૈકલ્પિક)"
            aria-label="માસિક પગાર"
            className="min-h-[48px] w-full rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-[#075E54]"
          />
          <button
            type="submit"
            className="min-h-[48px] w-full rounded-full bg-[#075E54] text-sm font-semibold text-white transition active:scale-95"
          >
            સ્ટાફ સેવ કરો
          </button>
        </form>
      )}

      {/* C. Quick Actions */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-[#075E54] px-3 text-xs font-semibold text-white transition active:scale-95"
        >
          {showAddForm ? (
            <X className="h-4 w-4" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          <span>{showAddForm ? "બંધ કરો" : "સ્ટાફ ઉમેરો"}</span>
        </button>
        <Link
          href="/staff"
          className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-full border border-[#075E54]/30 bg-white px-3 text-xs font-semibold text-[#075E54] transition active:scale-95"
        >
          <span>બધા સ્ટાફ જુઓ</span>
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      {/* D. Compact Monthly Attendance Summary (no invented salaries!) */}
      {summary.totalActive > 0 && (
        <div className="rounded-xl bg-[#EFEAE2]/65 px-3 py-2.5 text-xs text-on-surface-variant">
          <p className="font-semibold text-on-surface">
            આ મહિનાનો સારાંશ (સક્રિય સ્ટાફ)
          </p>
          <p className="mt-0.5 tabular-nums">
            હાજર: <span className="font-semibold text-[#075E54]">{summary.monthlyPresentDays}</span>
            {" • "}અડધો દિવસ:{" "}
            <span className="font-semibold text-[#663500]">{summary.monthlyHalfDays}</span>
            {" • "}ગેરહાજર:{" "}
            <span className="font-semibold text-[#93000A]">{summary.monthlyAbsentDays}</span>
          </p>
        </div>
      )}
    </section>
  );
}
