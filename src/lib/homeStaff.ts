import type {
  AttendanceStatus,
  MaidAttendanceLog,
  SalaryFrequency,
  StaffCategory,
  StaffMember,
} from "@/types/sangini";

export interface StaffCategoryMeta {
  value: StaffCategory;
  english: string;
  localAliases: string[];
}

export const STAFF_CATEGORIES: StaffCategoryMeta[] = [
  {
    value: "કામવાળા",
    english: "Housemaid / Helper",
    localAliases: [
      "કામવાળા",
      "કામવાળી",
      "kamwali",
      "kamwala",
      "kaamwali",
      "kaamwala",
      "maid",
      "housemaid",
      "bai",
      "kamwali bai",
      "कामवाली",
      "कामवाला",
    ],
  },
  {
    value: "રસોઈયા",
    english: "Cook",
    localAliases: [
      "રસોઈયા",
      "રસોઈવાળા",
      "રસોયા",
      "cook",
      "rasoiya",
      "rasoi",
      "maharaj",
      "रसोइया",
      "कुक",
    ],
  },
  {
    value: "ડ્રાઈવર",
    english: "Driver",
    localAliases: ["ડ્રાઈવર", "driver", "ड्राइवर"],
  },
  {
    value: "ગાડી સફાઈ",
    english: "Car Cleaner",
    localAliases: [
      "ગાડી સફાઈ",
      "ગાડી ધોવા",
      "car cleaner",
      "car wash",
      "gadi safai",
      "gaadi safai",
      "carwala",
      "गाड़ी सफाई",
    ],
  },
  {
    value: "માળી",
    english: "Gardener",
    localAliases: ["માળી", "mali", "maali", "gardener", "माली"],
  },
  {
    value: "આયા / બેબી કેર",
    english: "Nanny / Baby Care",
    localAliases: [
      "આયા / બેબી કેર",
      "આયા",
      "બેબી કેર",
      "aaya",
      "aya",
      "nanny",
      "baby care",
      "babysitter",
      "आया",
    ],
  },
  {
    value: "અન્ય",
    english: "Other",
    localAliases: ["અન્ય", "other", "bija", "anya", "अन्य"],
  },
];

export const SALARY_FREQUENCY_LABELS: Record<SalaryFrequency, string> = {
  monthly: "Monthly (માસિક)",
  daily: "Daily (દૈનિક)",
  other: "Other (અન્ય)",
};

export function normalizeText(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Resolve spoken or typed category input into one of the 7 StaffCategory values. */
export function resolveStaffCategoryFromText(input: string): StaffCategory | null {
  const norm = normalizeText(input);
  if (!norm) return null;

  for (const cat of STAFF_CATEGORIES) {
    if (normalizeText(cat.value) === norm || normalizeText(cat.english) === norm) {
      return cat.value;
    }
    for (const alias of cat.localAliases) {
      if (norm === normalizeText(alias) || norm.includes(normalizeText(alias))) {
        return cat.value;
      }
    }
  }
  return null;
}

export interface ParsedAttendanceIntent {
  isAttendance: boolean;
  status: AttendanceStatus;
  category: StaffCategory | null;
  queryName: string | null;
}

const ABSENT_KEYWORDS = [
  "absent",
  "leave",
  "raja",
  "rja",
  "chutti",
  "chhutti",
  "nahi aavi",
  "nahi aaya",
  "nahi aavya",
  "not came",
  "off today",
  "રજા",
  "નથી આવ્યા",
  "નથી આવી",
  "ગૈરહાજર",
  "छुट्टी",
  "नहीं आई",
  "नहीं आया",
];

const HALF_DAY_KEYWORDS = [
  "half day",
  "halfday",
  "half-day",
  "ardho divas",
  "અડધો દિવસ",
  "हाफ डे",
];

const PRESENT_KEYWORDS = [
  "present",
  "aavi gaya",
  "aavi gai",
  "aaya",
  "came today",
  "હાજર",
  "આવી ગયા",
  "આવી ગઈ",
  "आ गई",
  "आ गया",
];

/**
 * Parse natural language attendance commands WITHOUT hardcoding any fictional staff names.
 * Examples:
 *  - "kamwali absent" => category="કામવાળા", status="absent"
 *  - "Rameshbhai absent" => queryName="Rameshbhai", status="absent"
 *  - "Sunita Didi half day" => queryName="Sunita Didi", status="half_day"
 */
export function parseAttendanceIntent(input: string): ParsedAttendanceIntent {
  const cleaned = input.trim();
  const lower = cleaned.toLowerCase();

  let status: AttendanceStatus | null = null;
  if (HALF_DAY_KEYWORDS.some((kw) => lower.includes(kw))) {
    status = "half_day";
  } else if (ABSENT_KEYWORDS.some((kw) => lower.includes(kw))) {
    status = "absent";
  } else if (PRESENT_KEYWORDS.some((kw) => lower.includes(kw))) {
    status = "present";
  }

  if (!status) {
    return {
      isAttendance: false,
      status: "absent",
      category: null,
      queryName: null,
    };
  }

  // Strip status & filler words to isolate category or person name
  let subject = cleaned;
  const allStripTokens = [
    ...HALF_DAY_KEYWORDS,
    ...ABSENT_KEYWORDS,
    ...PRESENT_KEYWORDS,
    "today",
    "aaje",
    "aaj",
    "par",
    "che",
    "chhe",
    "hai",
    "is",
    "was",
    "on",
    "આજે",
    "પર",
    "છે",
    "आज",
    "है",
  ];
  for (const token of allStripTokens) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    subject = subject.replace(new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, "gi"), " ");
  }
  subject = subject.replace(/[.,!?]+/g, "").replace(/\s+/g, " ").trim();

  // Check if subject matches a category alias
  const category = resolveStaffCategoryFromText(subject);
  if (category) {
    const isExactCategoryWord = STAFF_CATEGORIES.some((c) => {
      if (normalizeText(c.value) === normalizeText(subject)) return true;
      if (normalizeText(c.english) === normalizeText(subject)) return true;
      return c.localAliases.some((a) => normalizeText(a) === normalizeText(subject));
    });
    if (isExactCategoryWord) {
      return { isAttendance: true, status, category, queryName: null };
    }
  }

  return {
    isAttendance: true,
    status,
    category: null,
    queryName: subject.length >= 2 ? subject : null,
  };
}

export type StaffMatchResult =
  | { kind: "single"; staff: StaffMember }
  | { kind: "multiple_category"; category: StaffCategory; candidates: StaffMember[] }
  | { kind: "multiple_name"; queryName: string; candidates: StaffMember[] }
  | { kind: "inactive_single"; staff: StaffMember }
  | { kind: "inactive_multiple"; queryName: string; candidates: StaffMember[] }
  | { kind: "not_found_category"; category: StaffCategory }
  | { kind: "not_found_name"; queryName: string };

/**
 * Resolve parsed attendance intent against REAL Home Staff records.
 * - Active staff matched first: 1 => single, >1 => multiple_category / multiple_name.
 * - Inactive (non-deleted) staff are NEVER silently treated as active matches!
 *   Returns `inactive_single` or `inactive_multiple` so the UI asks for explicit reactivation.
 */
export function resolveStaffMatch(
  staffList: StaffMember[],
  intent: ParsedAttendanceIntent
): StaffMatchResult {
  const activeStaff = staffList.filter((s) => s.active && !s.deletedAt);
  const inactiveStaff = staffList.filter((s) => !s.active && !s.deletedAt);

  if (intent.category && !intent.queryName) {
    const byCat = activeStaff.filter((s) => s.category === intent.category);
    if (byCat.length === 1) return { kind: "single", staff: byCat[0] };
    if (byCat.length > 1) {
      return {
        kind: "multiple_category",
        category: intent.category,
        candidates: byCat,
      };
    }
    const inactiveByCat = inactiveStaff.filter((s) => s.category === intent.category);
    if (inactiveByCat.length === 1) {
      return { kind: "inactive_single", staff: inactiveByCat[0] };
    }
    if (inactiveByCat.length > 1) {
      return {
        kind: "inactive_multiple",
        queryName: intent.category,
        candidates: inactiveByCat,
      };
    }
    return { kind: "not_found_category", category: intent.category };
  }

  const query = (intent.queryName || "").trim();
  if (!query) {
    return { kind: "not_found_name", queryName: "" };
  }
  const normQ = normalizeText(query);
  const firstToken = normQ.split(" ")[0];

  const matchesMember = (m: StaffMember) => {
    const normName = normalizeText(m.name);
    if (normName === normQ) return true;
    if (normName.includes(normQ) || normQ.includes(normName)) return true;
    const memberFirst = normName.split(" ")[0];
    return firstToken.length >= 3 && memberFirst === firstToken;
  };

  const activeMatches = activeStaff.filter(matchesMember);
  if (activeMatches.length === 1) return { kind: "single", staff: activeMatches[0] };
  if (activeMatches.length > 1) {
    return { kind: "multiple_name", queryName: query, candidates: activeMatches };
  }

  // Inactive records MUST ask for explicit reactivation — never auto-match as active
  const inactiveMatches = inactiveStaff.filter(matchesMember);
  if (inactiveMatches.length === 1) {
    return { kind: "inactive_single", staff: inactiveMatches[0] };
  }
  if (inactiveMatches.length > 1) {
    return {
      kind: "inactive_multiple",
      queryName: query,
      candidates: inactiveMatches,
    };
  }

  return { kind: "not_found_name", queryName: query };
}

/**
 * Prevent duplicate attendance entries for the same staff member + date
 * unless explicitly editing (`allowOverwrite: true`).
 */
export function upsertStaffAttendanceLog(
  logs: MaidAttendanceLog[],
  entry: {
    staffId?: string;
    maidName: string;
    date: string;
    status: AttendanceStatus;
    note?: string;
    allowOverwrite?: boolean;
  }
): { ok: true; logs: MaidAttendanceLog[]; updatedExisting: boolean } | { ok: false; duplicate: true } {
  const existingIdx = logs.findIndex((l) => {
    const samePerson = entry.staffId
      ? l.staffId === entry.staffId ||
        (!l.staffId && normalizeText(l.maidName) === normalizeText(entry.maidName))
      : normalizeText(l.maidName) === normalizeText(entry.maidName);
    return samePerson && l.date === entry.date;
  });

  if (existingIdx >= 0) {
    if (!entry.allowOverwrite) {
      return { ok: false, duplicate: true };
    }
    const next = logs.map((l, idx) =>
      idx === existingIdx
        ? {
            ...l,
            staffId: entry.staffId ?? l.staffId,
            maidName: entry.maidName,
            status: entry.status,
            note: entry.note !== undefined ? entry.note : l.note,
          }
        : l
    );
    return { ok: true, logs: next, updatedExisting: true };
  }

  const created: MaidAttendanceLog = {
    id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    staffId: entry.staffId,
    maidName: entry.maidName,
    date: entry.date,
    status: entry.status,
    note: entry.note?.trim() || undefined,
  };
  return { ok: true, logs: [created, ...logs], updatedExisting: false };
}

export interface StaffAttendanceSummary {
  presentDays: number;
  halfDays: number;
  absentDays: number;
  effectiveDays: number;
  estimatedSalary: number | null; // null if no salary amount or frequency = "other"
  note: string;
}

/**
 * Compute transparent attendance summary strictly from actual saved records.
 * Never invents deductions or payment records.
 */
export function calculateStaffAttendanceSummary(
  member: StaffMember,
  logs: MaidAttendanceLog[],
  monthPrefix: string // e.g., "2026-12"
): StaffAttendanceSummary {
  const relevant = logs.filter((l) => {
    if (!l.date.startsWith(monthPrefix)) return false;
    return l.staffId
      ? l.staffId === member.id
      : normalizeText(l.maidName) === normalizeText(member.name);
  });

  const presentDays = relevant.filter((l) => l.status === "present").length;
  const halfDays = relevant.filter((l) => l.status === "half_day").length;
  const absentDays = relevant.filter((l) => l.status === "absent").length;
  const effectiveDays = presentDays + halfDays * 0.5;

  if (!Number.isFinite(member.salaryAmount) || member.salaryAmount <= 0) {
    return {
      presentDays,
      halfDays,
      absentDays,
      effectiveDays,
      estimatedSalary: null,
      note: "Salary amount not configured.",
    };
  }

  if (member.salaryFrequency === "daily") {
    return {
      presentDays,
      halfDays,
      absentDays,
      effectiveDays,
      estimatedSalary: Math.round(member.salaryAmount * effectiveDays),
      note: `Calculated strictly from ${effectiveDays} logged day(s) × ₹${member.salaryAmount.toLocaleString("en-IN")}.`,
    };
  }

  if (member.salaryFrequency === "monthly") {
    return {
      presentDays,
      halfDays,
      absentDays,
      effectiveDays,
      estimatedSalary: Math.round(member.salaryAmount),
      note: "Fixed monthly salary shown (no automatic deductions invented).",
    };
  }

  return {
    presentDays,
    halfDays,
    absentDays,
    effectiveDays,
    estimatedSalary: null,
    note: `Custom rate: ₹${member.salaryAmount.toLocaleString("en-IN")} (${member.salaryFrequency}).`,
  };
}

export interface HomeStaffDashboardRow {
  staff: StaffMember;
  todayStatus: AttendanceStatus | null;
  monthSummary: StaffAttendanceSummary;
}

export interface HomeStaffDashboardSummary {
  totalActive: number;
  presentToday: number;
  absentToday: number;
  halfDayToday: number;
  notMarkedToday: number;
  monthlyPresentDays: number;
  monthlyHalfDays: number;
  monthlyAbsentDays: number;
  monthlyEffectiveDays: number;
  rows: HomeStaffDashboardRow[];
}

/**
 * Look up a staff member's saved attendance status for a given date (`YYYY-MM-DD`).
 * Matches by `staffId` first, with legacy name fallback only when `staffId` is absent.
 */
export function getTodayStaffAttendanceStatus(
  member: StaffMember,
  logs: MaidAttendanceLog[],
  dateIso: string
): AttendanceStatus | null {
  const match = logs.find((l) => {
    if (l.date !== dateIso) return false;
    return l.staffId
      ? l.staffId === member.id
      : normalizeText(l.maidName) === normalizeText(member.name);
  });
  return match ? match.status : null;
}

/**
 * Compute live Home Dashboard summary strictly from active, non-deleted staff
 * and real stored attendance logs. Reuses `calculateStaffAttendanceSummary`.
 * Never includes inactive or soft-deleted staff in today's active list,
 * and never invents salary figures or attendance data.
 */
export function computeHomeStaffDashboardSummary(
  staffList: StaffMember[],
  logs: MaidAttendanceLog[],
  todayIso: string
): HomeStaffDashboardSummary {
  const monthPrefix = todayIso.slice(0, 7);
  const activeStaff = staffList.filter((s) => s.active && !s.deletedAt);

  let presentToday = 0;
  let absentToday = 0;
  let halfDayToday = 0;
  let notMarkedToday = 0;
  let monthlyPresentDays = 0;
  let monthlyHalfDays = 0;
  let monthlyAbsentDays = 0;
  let monthlyEffectiveDays = 0;

  const rows: HomeStaffDashboardRow[] = activeStaff.map((staff) => {
    const todayStatus = getTodayStaffAttendanceStatus(staff, logs, todayIso);
    if (todayStatus === "present") presentToday += 1;
    else if (todayStatus === "absent") absentToday += 1;
    else if (todayStatus === "half_day") halfDayToday += 1;
    else notMarkedToday += 1;

    const monthSummary = calculateStaffAttendanceSummary(staff, logs, monthPrefix);
    monthlyPresentDays += monthSummary.presentDays;
    monthlyHalfDays += monthSummary.halfDays;
    monthlyAbsentDays += monthSummary.absentDays;
    monthlyEffectiveDays += monthSummary.effectiveDays;

    return { staff, todayStatus, monthSummary };
  });

  return {
    totalActive: activeStaff.length,
    presentToday,
    absentToday,
    halfDayToday,
    notMarkedToday,
    monthlyPresentDays,
    monthlyHalfDays,
    monthlyAbsentDays,
    monthlyEffectiveDays,
    rows,
  };
}
