"use client";

import React, { useState, useRef } from "react";
import { Check, Mic, MicOff, UserPlus, Users } from "lucide-react";
import { useSangini } from "@/lib/store";
import {
  resolveStaffCategoryFromText,
  STAFF_CATEGORIES,
} from "@/lib/homeStaff";
import {
  isSpeechRecognitionSupported,
  startVoiceRecognition,
} from "@/lib/speech";
import type { ChatMessage, StaffCategory } from "@/types/sangini";

/**
 * Interactive card driving Scenarios A, B, C, and D for Home Staff resolution & attendance.
 * Strictly obeys the transaction rule:
 *  - Never creates staff or attendance before required category + confirmation.
 *  - Handles duplicate retries safely.
 *  - Reports partial results honestly if staff creation succeeds but attendance fails.
 */
export function StaffAttendanceChatCard({
  msg,
  timestampLabel,
}: {
  msg: ChatMessage;
  timestampLabel?: string;
}) {
  const {
    state,
    addHomeStaff,
    toggleHomeStaffActive,
    recordStaffAttendance,
    updateChatMessage,
  } = useSangini();
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const busyRef = useRef(false);

  const sp = msg.staffPrompt;
  if (!sp) return null;

  const statusLabel =
    sp.status === "absent"
      ? "Absent (ગૈરહાજર)"
      : sp.status === "half_day"
      ? "Half Day (અડધો દિવસ)"
      : "Present (હાજર)";

  const saveAttendanceForExisting = (
    staffId: string,
    staffName: string,
    category?: StaffCategory,
    allowOverwrite = false
  ) => {
    if (busyRef.current || sp.resolved) return;
    busyRef.current = true;
    try {
      const res = recordStaffAttendance({
        staffId,
        staffName,
        date: sp.date,
        status: sp.status,
        allowOverwrite,
      });
      if (!res.ok && res.duplicate) {
        updateChatMessage(msg.id, {
          text: `${staffName} already has attendance logged for ${sp.date}. Update it to ${statusLabel}?`,
          staffPrompt: {
            ...sp,
            selectedStaffId: staffId,
            selectedStaffName: staffName,
            category,
            step: "partial_retry",
            errorNote: `Duplicate entry detected for ${sp.date}.`,
          },
        });
        return;
      }
      if (!res.ok) {
        updateChatMessage(msg.id, {
          text: `Could not save attendance for ${staffName}. Please retry.`,
          staffPrompt: {
            ...sp,
            selectedStaffId: staffId,
            selectedStaffName: staffName,
            category,
            step: "partial_retry",
            errorNote: res.error || "save_failed",
          },
        });
        return;
      }
      updateChatMessage(msg.id, {
        text: `Attendance saved: ${staffName}${category ? ` (${category})` : ""} — ${statusLabel} on ${sp.date}.`,
        staffPrompt: {
          ...sp,
          selectedStaffId: staffId,
          selectedStaffName: staffName,
          category,
          step: "done",
          resolved: true,
          errorNote: undefined,
        },
      });
    } finally {
      busyRef.current = false;
    }
  };

  const handleConfirmNewAndAttend = () => {
    if (busyRef.current || sp.resolved || !sp.queryName || !sp.category) return;
    busyRef.current = true;
    try {
      const staffRes = addHomeStaff({
        name: sp.queryName,
        category: sp.category,
      });
      if (!staffRes.ok) {
        updateChatMessage(msg.id, {
          text: `Could not add ${sp.queryName}: ${staffRes.error}`,
          staffPrompt: {
            ...sp,
            errorNote: staffRes.error,
          },
        });
        return;
      }
      const created = staffRes.staff;
      const attRes = recordStaffAttendance({
        staffId: created.id,
        staffName: created.name,
        date: sp.date,
        status: sp.status,
      });
      if (!attRes.ok) {
        updateChatMessage(msg.id, {
          text: `${created.name} (${created.category}) is saved under Home Staff, but attendance for ${sp.date} was NOT saved (${attRes.duplicate ? "already logged today" : "please retry"}).`,
          staffPrompt: {
            ...sp,
            selectedStaffId: created.id,
            selectedStaffName: created.name,
            category: created.category,
            step: "partial_retry",
            errorNote: attRes.duplicate
              ? "Attendance already exists for this date."
              : attRes.error || "attendance_failed",
          },
        });
        return;
      }
      updateChatMessage(msg.id, {
        text: `Done! Added ${created.name} (${created.category}) to Home Staff and marked ${statusLabel} on ${sp.date}.`,
        staffPrompt: {
          ...sp,
          selectedStaffId: created.id,
          selectedStaffName: created.name,
          category: created.category,
          step: "done",
          resolved: true,
          errorNote: undefined,
        },
      });
    } finally {
      busyRef.current = false;
    }
  };

  const handleSpeakCategory = () => {
    if (listening) {
      stopRef.current?.();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setVoiceError("Mic unavailable — please tap a Gujarati category below.");
      return;
    }
    setVoiceError(null);
    setListening(true);
    stopRef.current = startVoiceRecognition({
      lang: state.profile.language,
      onResult: (transcript) => {
        setListening(false);
        const cat = resolveStaffCategoryFromText(transcript);
        if (!cat) {
          setVoiceError(
            `Could not match category "${transcript}". Please tap one below.`
          );
          return;
        }
        updateChatMessage(msg.id, {
          text: `Confirm adding ${sp.queryName} under ${cat} and marking ${statusLabel} on ${sp.date}?`,
          staffPrompt: { ...sp, category: cat, step: "confirm_new" },
        });
      },
      onError: () => {
        setListening(false);
        setVoiceError("Mic blocked — please tap a category below.");
      },
      onEnd: () => setListening(false),
    });
  };

  return (
    <div className="w-full max-w-[95%] rounded-2xl rounded-tl-sm border border-primary/25 bg-bubble-incoming p-3.5 shadow-sm">
      <div className="mb-1.5 flex items-center gap-1.5">
        {sp.step === "done" ? (
          <Check className="h-4 w-4 text-success" />
        ) : sp.step === "ask_add_new" || sp.step === "ask_category" ? (
          <UserPlus className="h-4 w-4 text-primary" />
        ) : (
          <Users className="h-4 w-4 text-primary" />
        )}
        <span className="text-[11px] font-bold uppercase tracking-wide text-primary">
          Home Staff • Attendance
        </span>
      </div>

      <p className="text-sm font-medium leading-snug text-on-surface">
        {msg.text}
      </p>

      {sp.errorNote && sp.step !== "done" && (
        <p className="mt-1.5 rounded-lg bg-saffron-soft px-2.5 py-1.5 text-[11px] font-medium text-secondary">
          {sp.errorNote}
        </p>
      )}

      {/* Inactive Staff Reactivation Confirmation (NEVER silently marks attendance for inactive person) */}
      {sp.step === "confirm_reactivate" && !sp.resolved && sp.selectedStaffId && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              toggleHomeStaffActive(sp.selectedStaffId!, true);
              saveAttendanceForExisting(
                sp.selectedStaffId!,
                sp.selectedStaffName || "",
                sp.category
              );
            }}
            className="min-h-[40px] rounded-full bg-primary text-xs font-semibold text-white"
          >
            Reactivate &amp; Save
          </button>
          <button
            type="button"
            onClick={() =>
              updateChatMessage(msg.id, {
                text: `${sp.selectedStaffName} remains Inactive. No attendance recorded.`,
                staffPrompt: { ...sp, step: "done", resolved: true },
              })
            }
            className="min-h-[40px] rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface-variant"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Multiple Inactive Matches Selection */}
      {sp.step === "choose_inactive" && !sp.resolved && sp.candidateStaff && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {sp.candidateStaff.map((cand) => (
            <button
              key={cand.id}
              type="button"
              onClick={() =>
                updateChatMessage(msg.id, {
                  text: `${cand.name} (${cand.category}) is currently Inactive. Reactivate and mark ${statusLabel} on ${sp.date}?`,
                  staffPrompt: {
                    ...sp,
                    selectedStaffId: cand.id,
                    selectedStaffName: cand.name,
                    category: cand.category,
                    step: "confirm_reactivate",
                  },
                })
              }
              className="min-h-[38px] rounded-full border border-secondary/40 bg-saffron-soft px-3.5 text-xs font-semibold text-secondary transition active:scale-95"
            >
              {cand.name} (Inactive)
            </button>
          ))}
        </div>
      )}

      {/* Scenario A / C (single match): confirm before saving */}
      {sp.step === "confirm_existing" && !sp.resolved && sp.selectedStaffId && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              saveAttendanceForExisting(
                sp.selectedStaffId!,
                sp.selectedStaffName || "",
                sp.category
              )
            }
            className="min-h-[40px] rounded-full bg-primary text-xs font-semibold text-white"
          >
            Confirm &amp; Save
          </button>
          <button
            type="button"
            onClick={() =>
              updateChatMessage(msg.id, {
                text: "Cancelled. No attendance record was saved.",
                staffPrompt: { ...sp, step: "done", resolved: true },
              })
            }
            className="min-h-[40px] rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface-variant"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Scenario B / Ambiguous C: multiple active matches */}
      {sp.step === "choose_existing" && !sp.resolved && sp.candidateStaff && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {sp.candidateStaff.map((cand) => (
            <button
              key={cand.id}
              type="button"
              onClick={() =>
                updateChatMessage(msg.id, {
                  text: `Mark ${cand.name} (${cand.category}) as ${statusLabel} on ${sp.date}?`,
                  staffPrompt: {
                    ...sp,
                    selectedStaffId: cand.id,
                    selectedStaffName: cand.name,
                    category: cand.category,
                    step: "confirm_existing",
                  },
                })
              }
              className="min-h-[38px] rounded-full border border-primary/30 bg-mint-soft px-3.5 text-xs font-semibold text-primary transition active:scale-95"
            >
              {cand.name}
            </button>
          ))}
        </div>
      )}

      {/* Scenario D Step 1: Not found -> Ask Yes/No */}
      {sp.step === "ask_add_new" && !sp.resolved && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              updateChatMessage(msg.id, {
                text: `Which category should ${sp.queryName || "this person"} be added under?`,
                staffPrompt: { ...sp, step: "ask_category" },
              })
            }
            className="min-h-[40px] rounded-full bg-primary text-xs font-semibold text-white"
          >
            Yes, Add Staff
          </button>
          <button
            type="button"
            onClick={() =>
              updateChatMessage(msg.id, {
                text: "Okay, no staff member or attendance entry was created.",
                staffPrompt: { ...sp, step: "done", resolved: true },
              })
            }
            className="min-h-[40px] rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface-variant"
          >
            No
          </button>
        </div>
      )}

      {/* Scenario D Step 2: Ask Category (tap Gujarati category OR speak it) */}
      {sp.step === "ask_category" && !sp.resolved && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {STAFF_CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() =>
                  updateChatMessage(msg.id, {
                    text: `Confirm adding ${sp.queryName} under ${c.value} and marking ${statusLabel} on ${sp.date}?`,
                    staffPrompt: { ...sp, category: c.value, step: "confirm_new" },
                  })
                }
                className="min-h-[36px] rounded-full border border-primary/25 bg-mint-soft px-3 text-xs font-semibold text-primary transition active:scale-95"
              >
                {c.value}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleSpeakCategory}
            className={`inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full text-xs font-semibold ${
              listening
                ? "animate-pulse bg-error text-white"
                : "bg-voice-mic text-on-surface"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {listening ? "Stop — Listening..." : "Speak Category"}
          </button>
          {voiceError && (
            <p className="text-[11px] font-medium text-secondary">{voiceError}</p>
          )}
        </div>
      )}

      {/* Scenario D Step 3: Mandatory Confirmation before creating staff + attendance */}
      {sp.step === "confirm_new" && !sp.resolved && sp.category && (
        <div className="mt-3 space-y-2">
          <div className="rounded-xl bg-mint-soft/60 p-2.5 text-xs text-on-surface">
            <p>
              <strong>Name:</strong> {sp.queryName}
            </p>
            <p>
              <strong>Category:</strong> {sp.category}
            </p>
            <p>
              <strong>Date &amp; Status:</strong> {sp.date} • {statusLabel}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleConfirmNewAndAttend}
              className="min-h-[40px] rounded-full bg-primary text-xs font-semibold text-white"
            >
              Confirm &amp; Save
            </button>
            <button
              type="button"
              onClick={() =>
                updateChatMessage(msg.id, {
                  text: `Which category should ${sp.queryName} be added under?`,
                  staffPrompt: { ...sp, step: "ask_category" },
                })
              }
              className="min-h-[40px] rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface-variant"
            >
              Change Category
            </button>
          </div>
        </div>
      )}

      {/* Safe Retry for Duplicate or Partial Attendance Failure */}
      {sp.step === "partial_retry" && !sp.resolved && sp.selectedStaffId && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              saveAttendanceForExisting(
                sp.selectedStaffId!,
                sp.selectedStaffName || "",
                sp.category,
                true
              )
            }
            className="min-h-[40px] rounded-full bg-primary text-xs font-semibold text-white"
          >
            Update / Retry Attendance
          </button>
          <button
            type="button"
            onClick={() =>
              updateChatMessage(msg.id, {
                text: `Kept existing record unchanged for ${sp.selectedStaffName}.`,
                staffPrompt: { ...sp, step: "done", resolved: true },
              })
            }
            className="min-h-[40px] rounded-full border border-outline-variant bg-white text-xs font-semibold text-on-surface-variant"
          >
            Keep Existing
          </button>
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
