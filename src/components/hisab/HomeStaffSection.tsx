"use client";

import React, { useState } from "react";
import {
  Calendar,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from "lucide-react";
import { useSangini } from "@/lib/store";
import { getTodayIsoDate } from "@/lib/memoryProfiler";
import {
  calculateStaffAttendanceSummary,
  SALARY_FREQUENCY_LABELS,
  STAFF_CATEGORIES,
} from "@/lib/homeStaff";
import type {
  AttendanceStatus,
  SalaryFrequency,
  StaffCategory,
  StaffMember,
} from "@/types/sangini";

export function HomeStaffSection({
  onToast,
}: {
  onToast: (msg: string) => void;
}) {
  const {
    state,
    addHomeStaff,
    updateHomeStaff,
    toggleHomeStaffActive,
    deleteHomeStaff,
    recordStaffAttendance,
  } = useSangini();

  const staffList = (state.homeStaff || []).filter((s) => !s.deletedAt);
  const todayIso = getTodayIsoDate();
  const monthPrefix = todayIso.slice(0, 7);

  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [deleting, setDeleting] = useState<StaffMember | null>(null);
  const [attDateByStaff, setAttDateByStaff] = useState<Record<string, string>>({});
  const [attNoteByStaff, setAttNoteByStaff] = useState<Record<string, string>>({});
  const [duplicateConfirm, setDuplicateConfirm] = useState<{
    staff: StaffMember;
    date: string;
    status: AttendanceStatus;
    note?: string;
  } | null>(null);

  // Add / Edit form state
  const [name, setName] = useState("");
  const [category, setCategory] = useState<StaffCategory>("કામવાળા");
  const [phone, setPhone] = useState("");
  const [salaryAmount, setSalaryAmount] = useState("");
  const [salaryFrequency, setSalaryFrequency] = useState<SalaryFrequency>("monthly");
  const [joiningDate, setJoiningDate] = useState("");

  const resetForm = () => {
    setName("");
    setCategory("કામવાળા");
    setPhone("");
    setSalaryAmount("");
    setSalaryFrequency("monthly");
    setJoiningDate("");
  };

  const openEdit = (member: StaffMember) => {
    setEditing(member);
    setName(member.name);
    setCategory(member.category);
    setPhone((member.phone || "").replace(/^91/, ""));
    setSalaryAmount(member.salaryAmount > 0 ? String(member.salaryAmount) : "");
    setSalaryFrequency(member.salaryFrequency);
    setJoiningDate(member.joiningDate || "");
    setShowAdd(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedSalary = Number(salaryAmount);
    const validSalary =
      Number.isFinite(parsedSalary) && parsedSalary >= 0 ? parsedSalary : 0;

    if (editing) {
      updateHomeStaff(editing.id, {
        name: name.trim(),
        category,
        phone,
        salaryAmount: validSalary,
        salaryFrequency,
        joiningDate: joiningDate || undefined,
      });
      setEditing(null);
      resetForm();
      onToast("Staff details updated.");
      return;
    }

    const res = addHomeStaff({
      name: name.trim(),
      category,
      phone,
      salaryAmount: validSalary,
      salaryFrequency,
      joiningDate: joiningDate || undefined,
    });
    if (!res.ok) {
      onToast(res.error);
      return;
    }
    if (res.duplicate) {
      onToast(`${res.staff.name} is already added under ${category}.`);
      return;
    }
    setShowAdd(false);
    resetForm();
    onToast(`${res.staff.name} added to Home Staff.`);
  };

  const handleMarkAttendance = (member: StaffMember, status: AttendanceStatus) => {
    const date = attDateByStaff[member.id] || todayIso;
    const note = attNoteByStaff[member.id]?.trim() || undefined;
    const res = recordStaffAttendance({
      staffId: member.id,
      staffName: member.name,
      date,
      status,
      note,
      allowOverwrite: false,
    });
    if (!res.ok && res.duplicate) {
      setDuplicateConfirm({ staff: member, date, status, note });
      return;
    }
    if (res.ok) {
      setAttNoteByStaff((prev) => ({ ...prev, [member.id]: "" }));
      onToast(`Saved ${status.replace("_", " ")} for ${member.name} (${date}).`);
    }
  };

  const confirmOverwriteAttendance = () => {
    if (!duplicateConfirm) return;
    const res = recordStaffAttendance({
      staffId: duplicateConfirm.staff.id,
      staffName: duplicateConfirm.staff.name,
      date: duplicateConfirm.date,
      status: duplicateConfirm.status,
      note: duplicateConfirm.note,
      allowOverwrite: true,
    });
    if (res.ok) {
      onToast(
        `Updated attendance for ${duplicateConfirm.staff.name} (${duplicateConfirm.date}).`
      );
      setAttNoteByStaff((prev) => ({ ...prev, [duplicateConfirm.staff.id]: "" }));
    }
    setDuplicateConfirm(null);
  };

  return (
    <section
      aria-label="Home Staff Attendance and Salary"
      className="space-y-3 rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-heading text-lg leading-tight text-on-surface">
            Home Staff
          </h2>
          <p className="text-xs font-medium text-primary">
            Attendance + Salary
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            resetForm();
            setShowAdd((v) => !v);
          }}
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-full bg-primary px-3.5 text-xs font-semibold text-white transition active:scale-95"
        >
          {showAdd ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showAdd ? "Close" : "Add Staff"}
        </button>
      </div>

      {/* Add / Edit Staff Form */}
      {(showAdd || editing) && (
        <form
          onSubmit={handleSubmit}
          className="space-y-2.5 rounded-xl border border-primary/25 bg-background p-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-primary">
              {editing ? `Edit ${editing.name}` : "Add Household Staff"}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setShowAdd(false);
                resetForm();
              }}
              className="text-on-surface-variant"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Staff Name (e.g., Name)"
            className="min-h-[40px] w-full rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as StaffCategory)}
              aria-label="Staff Category"
              className="min-h-[40px] rounded-xl border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
            >
              {STAFF_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.value} ({c.english})
                </option>
              ))}
            </select>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Mobile (optional)"
              className="min-h-[40px] rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              value={salaryAmount}
              onChange={(e) => setSalaryAmount(e.target.value)}
              placeholder="Salary ₹ (optional)"
              className="min-h-[40px] rounded-xl border border-outline-variant bg-white px-3 font-mono text-xs outline-none focus:border-primary"
            />
            <select
              value={salaryFrequency}
              onChange={(e) => setSalaryFrequency(e.target.value as SalaryFrequency)}
              aria-label="Salary Frequency"
              className="min-h-[40px] rounded-xl border border-outline-variant bg-white px-2.5 text-xs outline-none focus:border-primary"
            >
              {(Object.keys(SALARY_FREQUENCY_LABELS) as SalaryFrequency[]).map(
                (f) => (
                  <option key={f} value={f}>
                    {SALARY_FREQUENCY_LABELS[f]}
                  </option>
                )
              )}
            </select>
          </div>
          <label className="block text-[11px] text-on-surface-variant">
            Joining Date (optional)
            <input
              type="date"
              value={joiningDate}
              onChange={(e) => setJoiningDate(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-xl border border-outline-variant bg-white px-3 text-xs outline-none focus:border-primary"
            />
          </label>
          <button
            type="submit"
            className="min-h-[42px] w-full rounded-full bg-primary text-xs font-semibold text-white transition active:scale-95"
          >
            {editing ? "Save Changes" : "Save Staff Member"}
          </button>
        </form>
      )}

      {/* Clean Empty State (ZERO hardcoded/fictional staff) */}
      {staffList.length === 0 && !showAdd && (
        <div className="rounded-xl border border-dashed border-primary/30 bg-mint-soft/40 p-5 text-center">
          <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-primary shadow-sm">
            <Users className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-on-surface">
            No Home Staff Added Yet
          </p>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
            Add household staff (કામવાળા, રસોઈયા, ડ્રાઈવર, માળી, etc.) to track
            attendance and salary accurately.
          </p>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowAdd(true);
            }}
            className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-white shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Add Staff
          </button>
        </div>
      )}

      {/* Multiple Staff Cards */}
      {staffList.length > 0 && (
        <div className="space-y-2.5">
          {staffList.map((member) => {
            const selectedDate = attDateByStaff[member.id] || todayIso;
            const dateLog = state.maidAttendance.find((l) => {
              const same = l.staffId
                ? l.staffId === member.id
                : l.maidName.trim().toLowerCase() === member.name.trim().toLowerCase();
              return same && l.date === selectedDate;
            });
            const summary = calculateStaffAttendanceSummary(
              member,
              state.maidAttendance,
              monthPrefix
            );

            return (
              <div
                key={member.id}
                className={`rounded-xl border p-3 ${
                  member.active
                    ? "border-outline-variant bg-background"
                    : "border-outline-variant/60 bg-surface-container-low opacity-80"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="truncate text-sm font-semibold text-on-surface">
                        {member.name}
                      </h3>
                      <span className="rounded-full bg-mint-soft px-2 py-0.5 text-[10px] font-semibold text-primary">
                        {member.category}
                      </span>
                      {!member.active && (
                        <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[10px] font-semibold text-secondary">
                          Inactive
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-on-surface-variant">
                      {member.salaryAmount > 0
                        ? `₹${member.salaryAmount.toLocaleString("en-IN")} / ${member.salaryFrequency}`
                        : "Salary not set"}
                      {member.phone ? ` • +${member.phone}` : ""}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-primary tabular-nums">
                      This month: {summary.presentDays}P • {summary.halfDays}H •{" "}
                      {summary.absentDays}A
                      {summary.estimatedSalary !== null
                        ? ` • Est: ₹${summary.estimatedSalary.toLocaleString("en-IN")}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(member)}
                      aria-label={`Edit ${member.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-outline-variant bg-white text-primary"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleHomeStaffActive(member.id, !member.active);
                        onToast(
                          `${member.name} marked ${member.active ? "Inactive" : "Active"}. History preserved.`
                        );
                      }}
                      aria-label={
                        member.active
                          ? `Deactivate ${member.name}`
                          : `Reactivate ${member.name}`
                      }
                      title={member.active ? "Deactivate" : "Reactivate"}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-outline-variant bg-white text-secondary"
                    >
                      {member.active ? (
                        <UserX className="h-3.5 w-3.5" />
                      ) : (
                        <UserCheck className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(member)}
                      aria-label={`Delete ${member.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-error-container/70 text-on-error-container"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {member.active && (
                  <div className="mt-2.5 space-y-2 border-t border-outline-variant/60 pt-2.5">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
                      <input
                        type="date"
                        value={selectedDate}
                        onChange={(e) =>
                          setAttDateByStaff((prev) => ({
                            ...prev,
                            [member.id]: e.target.value,
                          }))
                        }
                        aria-label={`Attendance date for ${member.name}`}
                        className="min-h-[32px] rounded-lg border border-outline-variant bg-white px-2 text-[11px]"
                      />
                      <input
                        type="text"
                        value={attNoteByStaff[member.id] || ""}
                        onChange={(e) =>
                          setAttNoteByStaff((prev) => ({
                            ...prev,
                            [member.id]: e.target.value,
                          }))
                        }
                        placeholder="Note (optional)"
                        className="min-h-[32px] flex-1 rounded-lg border border-outline-variant bg-white px-2 text-[11px] outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          {
                            id: "present",
                            label: "Present",
                            activeCls: "border-success/50 bg-mint-soft text-success",
                          },
                          {
                            id: "half_day",
                            label: "Half Day",
                            activeCls: "border-secondary/50 bg-saffron-soft text-secondary",
                          },
                          {
                            id: "absent",
                            label: "Absent",
                            activeCls: "border-error/50 bg-error-container text-on-error-container",
                          },
                        ] as { id: AttendanceStatus; label: string; activeCls: string }[]
                      ).map((opt) => {
                        const isSaved = dateLog?.status === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleMarkAttendance(member, opt.id)}
                            className={`min-h-[36px] rounded-lg border text-[11px] font-semibold transition active:scale-95 ${
                              isSaved
                                ? opt.activeCls
                                : "border-outline-variant bg-white text-on-surface-variant"
                            }`}
                          >
                            {isSaved ? `${opt.label} ✓` : opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <p className="mt-1.5 text-[10px] text-on-surface-variant">
                  {summary.note}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Duplicate Attendance Confirmation Modal */}
      {duplicateConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setDuplicateConfirm(null)}
        >
          <div
            className="w-full max-w-[380px] space-y-3 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-heading text-base text-on-surface">
              Attendance Already Recorded
            </h3>
            <p className="text-xs text-on-surface-variant">
              {duplicateConfirm.staff.name} already has an attendance entry for{" "}
              <strong>{duplicateConfirm.date}</strong>. Do you want to update it to{" "}
              <strong>{duplicateConfirm.status.replace("_", " ")}</strong>?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={confirmOverwriteAttendance}
                className="min-h-[40px] rounded-full bg-primary text-xs font-semibold text-white"
              >
                Yes, Update Entry
              </button>
              <button
                type="button"
                onClick={() => setDuplicateConfirm(null)}
                className="min-h-[40px] rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface-variant"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Staff Confirmation (explicitly explains history retention!) */}
      {deleting && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center"
          onClick={() => setDeleting(null)}
        >
          <div
            className="w-full max-w-[380px] space-y-3 rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-heading text-base text-error">
              Remove {deleting.name}?
            </h3>
            <p className="text-xs leading-relaxed text-on-surface-variant">
              {deleting.name} will be removed from your active Home Staff list.
              Existing attendance logs and salary history will be{" "}
              <strong>safely retained</strong> so past household records remain accurate.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  deleteHomeStaff(deleting.id);
                  onToast(`${deleting.name} removed. Attendance history preserved.`);
                  setDeleting(null);
                }}
                className="min-h-[40px] rounded-full bg-error text-xs font-semibold text-white"
              >
                Remove Staff
              </button>
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="min-h-[40px] rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface-variant"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
