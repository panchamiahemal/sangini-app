import { describe, it, expect } from "vitest";
import {
  calculateStaffAttendanceSummary,
  computeHomeStaffDashboardSummary,
  getTodayStaffAttendanceStatus,
  parseAttendanceIntent,
  resolveStaffCategoryFromText,
  resolveStaffMatch,
  STAFF_CATEGORIES,
  upsertStaffAttendanceLog,
} from "@/lib/homeStaff";
import { createCleanInitialState, createSeedState } from "@/lib/seed";
import type { MaidAttendanceLog, StaffMember } from "@/types/sangini";

const makeStaff = (overrides: Partial<StaffMember>): StaffMember => ({
  id: overrides.id || "s1",
  name: overrides.name || "Helper A",
  category: overrides.category || "કામવાળા",
  salaryAmount: overrides.salaryAmount ?? 4000,
  salaryFrequency: overrides.salaryFrequency || "monthly",
  active: overrides.active ?? true,
  createdAt: "2026-12-01T00:00:00.000Z",
  ...overrides,
});

describe("Home Staff — models, resolution, attendance & salary", () => {
  it("starts completely empty for ordinary new users (zero hardcoded Sunita Didi)", () => {
    const clean = createCleanInitialState();
    expect(clean.homeStaff).toEqual([]);
    expect(clean.maidAttendance).toEqual([]);
    expect(clean.vendors).toEqual([]);
  });

  it("keeps sample staff isolated inside Demo Mode seed only", () => {
    const demo = createSeedState();
    expect((demo.homeStaff || []).length).toBeGreaterThan(0);
    expect(createCleanInitialState().homeStaff).toEqual([]);
  });

  it("supports all 7 required initial Gujarati staff categories", () => {
    const values = STAFF_CATEGORIES.map((c) => c.value);
    expect(values).toEqual([
      "કામવાળા",
      "રસોઈયા",
      "ડ્રાઈવર",
      "ગાડી સફાઈ",
      "માળી",
      "આયા / બેબી કેર",
      "અન્ય",
    ]);
  });

  it("resolves spoken/typed Gujarati, English, and local category aliases", () => {
    expect(resolveStaffCategoryFromText("kamwali")).toBe("કામવાળા");
    expect(resolveStaffCategoryFromText("કામવાળા")).toBe("કામવાળા");
    expect(resolveStaffCategoryFromText("driver")).toBe("ડ્રાઈવર");
    expect(resolveStaffCategoryFromText("gadi safai")).toBe("ગાડી સફાઈ");
    expect(resolveStaffCategoryFromText("mali")).toBe("માળી");
    expect(resolveStaffCategoryFromText("baby care")).toBe("આયા / બેબી કેર");
    expect(resolveStaffCategoryFromText("cook")).toBe("રસોઈયા");
    expect(resolveStaffCategoryFromText("other")).toBe("અન્ય");
    expect(resolveStaffCategoryFromText("random xyz")).toBeNull();
  });

  it("Scenario A: single active staff in category auto-resolves", () => {
    const staff = [makeStaff({ id: "s1", name: "Sunita Didi", category: "કામવાળા" })];
    const intent = parseAttendanceIntent("kamwali absent");
    expect(intent.isAttendance).toBe(true);
    expect(intent.status).toBe("absent");
    expect(intent.category).toBe("કામવાળા");

    const match = resolveStaffMatch(staff, intent);
    expect(match.kind).toBe("single");
    if (match.kind === "single") {
      expect(match.staff.name).toBe("Sunita Didi");
    }
  });

  it("Scenario B: multiple active staff in same category require explicit user choice", () => {
    const staff = [
      makeStaff({ id: "s1", name: "Sunita Didi", category: "કામવાળા" }),
      makeStaff({ id: "s2", name: "Rekhaben", category: "કામવાળા" }),
    ];
    const intent = parseAttendanceIntent("kamwali absent");
    const match = resolveStaffMatch(staff, intent);
    expect(match.kind).toBe("multiple_category");
    if (match.kind === "multiple_category") {
      expect(match.candidates.map((c) => c.name)).toEqual([
        "Sunita Didi",
        "Rekhaben",
      ]);
    }
  });

  it("Scenario C: named existing staff resolves cleanly or asks choice if ambiguous", () => {
    const unique = [makeStaff({ id: "s1", name: "Rameshbhai", category: "ડ્રાઈવર" })];
    const intent = parseAttendanceIntent("Rameshbhai absent");
    expect(intent.isAttendance).toBe(true);
    expect(intent.queryName).toBe("Rameshbhai");

    const m1 = resolveStaffMatch(unique, intent);
    expect(m1.kind).toBe("single");

    const ambiguous = [
      makeStaff({ id: "s1", name: "Rameshbhai Patel", category: "ડ્રાઈવર" }),
      makeStaff({ id: "s2", name: "Rameshbhai Solanki", category: "માળી" }),
    ];
    const m2 = resolveStaffMatch(ambiguous, intent);
    expect(m2.kind).toBe("multiple_name");
  });

  it("Scenario D: unknown named staff returns not_found_name (never invents a staff record)", () => {
    const staff = [makeStaff({ id: "s1", name: "Sunita Didi", category: "કામવાળા" })];
    const intent = parseAttendanceIntent("Rameshbhai absent");
    const match = resolveStaffMatch(staff, intent);
    expect(match.kind).toBe("not_found_name");
    if (match.kind === "not_found_name") {
      expect(match.queryName).toBe("Rameshbhai");
    }
  });

  it("prevents duplicate attendance for same staff + date unless explicitly edited", () => {
    const first = upsertStaffAttendanceLog([], {
      staffId: "s1",
      maidName: "Rekhaben",
      date: "2026-12-24",
      status: "absent",
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const dup = upsertStaffAttendanceLog(first.logs, {
      staffId: "s1",
      maidName: "Rekhaben",
      date: "2026-12-24",
      status: "present",
      allowOverwrite: false,
    });
    expect(dup.ok).toBe(false);

    const edited = upsertStaffAttendanceLog(first.logs, {
      staffId: "s1",
      maidName: "Rekhaben",
      date: "2026-12-24",
      status: "half_day",
      note: "Came afternoon",
      allowOverwrite: true,
    });
    expect(edited.ok).toBe(true);
    if (edited.ok) {
      expect(edited.logs).toHaveLength(1);
      expect(edited.updatedExisting).toBe(true);
      expect(edited.logs[0].status).toBe("half_day");
      expect(edited.logs[0].note).toBe("Came afternoon");
    }
  });

  it("calculates salary transparently from actual attendance without inventing deductions", () => {
    const dailyStaff = makeStaff({
      id: "d1",
      name: "Mahesh",
      category: "માળી",
      salaryAmount: 400,
      salaryFrequency: "daily",
    });
    const logs = [
      { id: "1", staffId: "d1", maidName: "Mahesh", date: "2026-12-01", status: "present" as const },
      { id: "2", staffId: "d1", maidName: "Mahesh", date: "2026-12-02", status: "half_day" as const },
      { id: "3", staffId: "d1", maidName: "Mahesh", date: "2026-12-03", status: "absent" as const },
    ];
    const dailySummary = calculateStaffAttendanceSummary(dailyStaff, logs, "2026-12");
    expect(dailySummary.effectiveDays).toBe(1.5);
    expect(dailySummary.estimatedSalary).toBe(600);

    const monthlyStaff = makeStaff({
      id: "m1",
      name: "Savita",
      category: "રસોઈયા",
      salaryAmount: 6000,
      salaryFrequency: "monthly",
    });
    const monthlySummary = calculateStaffAttendanceSummary(
      monthlyStaff,
      [{ id: "4", staffId: "m1", maidName: "Savita", date: "2026-12-01", status: "absent" as const }],
      "2026-12"
    );
    expect(monthlySummary.estimatedSalary).toBe(6000); // no invented deductions!
  });

  it("never silently matches inactive staff as active (returns inactive_single / inactive_multiple)", () => {
    const inactiveOne = [
      makeStaff({ id: "i1", name: "Kavita Ben", category: "કામવાળા", active: false }),
    ];
    const byCat = resolveStaffMatch(inactiveOne, parseAttendanceIntent("kamwali absent"));
    expect(byCat.kind).toBe("inactive_single");
    if (byCat.kind === "inactive_single") {
      expect(byCat.staff.id).toBe("i1");
    }

    const byName = resolveStaffMatch(inactiveOne, parseAttendanceIntent("Kavita absent"));
    expect(byName.kind).toBe("inactive_single");

    const inactiveTwo = [
      makeStaff({ id: "i1", name: "Kavita Patel", category: "કામવાળા", active: false }),
      makeStaff({ id: "i2", name: "Kavita Joshi", category: "કામવાળા", active: false }),
    ];
    const multiCat = resolveStaffMatch(inactiveTwo, parseAttendanceIntent("kamwali absent"));
    expect(multiCat.kind).toBe("inactive_multiple");
    if (multiCat.kind === "inactive_multiple") {
      expect(multiCat.candidates.map((c) => c.id)).toEqual(["i1", "i2"]);
    }

    const multiName = resolveStaffMatch(inactiveTwo, parseAttendanceIntent("Kavita absent"));
    expect(multiName.kind).toBe("inactive_multiple");
  });

  it("prefers active staff over inactive staff and completely ignores soft-deleted records", () => {
    const staff = [
      makeStaff({ id: "old-inactive", name: "Kavita", category: "કામવાળા", active: false }),
      makeStaff({ id: "active-one", name: "Kavita", category: "કામવાળા", active: true }),
      makeStaff({
        id: "deleted-one",
        name: "Gopal",
        category: "ડ્રાઈવર",
        active: false,
        deletedAt: "2026-12-10T00:00:00.000Z",
      }),
    ];

    const kavita = resolveStaffMatch(staff, parseAttendanceIntent("Kavita absent"));
    expect(kavita.kind).toBe("single");
    if (kavita.kind === "single") {
      expect(kavita.staff.id).toBe("active-one");
    }

    const gopal = resolveStaffMatch(staff, parseAttendanceIntent("Gopal absent"));
    expect(gopal.kind).toBe("not_found_name");
  });

  it("computes empty Home Dashboard summary when no active staff exist", () => {
    const empty = computeHomeStaffDashboardSummary([], [], "2026-12-24");
    expect(empty).toEqual({
      totalActive: 0,
      presentToday: 0,
      absentToday: 0,
      halfDayToday: 0,
      notMarkedToday: 0,
      monthlyPresentDays: 0,
      monthlyHalfDays: 0,
      monthlyAbsentDays: 0,
      monthlyEffectiveDays: 0,
      rows: [],
    });

    // Only inactive / deleted staff => still empty active dashboard state
    const onlyInactive = computeHomeStaffDashboardSummary(
      [
        makeStaff({ id: "i1", name: "Old Maid", active: false }),
        makeStaff({
          id: "d1",
          name: "Removed Driver",
          active: false,
          deletedAt: "2026-12-10T00:00:00.000Z",
        }),
      ],
      [{ id: "l1", staffId: "i1", maidName: "Old Maid", date: "2026-12-24", status: "present" }],
      "2026-12-24"
    );
    expect(onlyInactive.totalActive).toBe(0);
    expect(onlyInactive.rows).toEqual([]);
    expect(onlyInactive.presentToday).toBe(0);
  });

  it("computes Present, Absent, Half Day, Not Marked and monthly totals excluding inactive staff", () => {
    const staffList = [
      makeStaff({ id: "s1", name: "Rekhaben", category: "કામવાળા", active: true }),
      makeStaff({ id: "s2", name: "Maheshbhai", category: "ડ્રાઈવર", active: true }),
      makeStaff({ id: "s3", name: "Savitaben", category: "રસોઈયા", active: true }),
      makeStaff({ id: "s4", name: "Kiranbhai", category: "માળી", active: true }),
      makeStaff({ id: "inactive", name: "Old Helper", category: "કામવાળા", active: false }),
    ];
    const logs = [
      // Today (2026-12-24)
      { id: "a1", staffId: "s1", maidName: "Rekhaben", date: "2026-12-24", status: "present" as const },
      { id: "a2", staffId: "s2", maidName: "Maheshbhai", date: "2026-12-24", status: "absent" as const },
      { id: "a3", maidName: "Savitaben", date: "2026-12-24", status: "half_day" as const }, // legacy no-staffId
      // Inactive staff log must NOT pollute active dashboard counts
      { id: "a4", staffId: "inactive", maidName: "Old Helper", date: "2026-12-24", status: "present" as const },
      // Earlier in the same month (history)
      { id: "h1", staffId: "s1", maidName: "Rekhaben", date: "2026-12-20", status: "present" as const },
      { id: "h2", staffId: "s2", maidName: "Maheshbhai", date: "2026-12-21", status: "half_day" as const },
    ];

    expect(getTodayStaffAttendanceStatus(staffList[2], logs, "2026-12-24")).toBe("half_day");
    expect(getTodayStaffAttendanceStatus(staffList[3], logs, "2026-12-24")).toBeNull();

    const summary = computeHomeStaffDashboardSummary(staffList, logs, "2026-12-24");
    expect(summary.totalActive).toBe(4);
    expect(summary.presentToday).toBe(1);
    expect(summary.absentToday).toBe(1);
    expect(summary.halfDayToday).toBe(1);
    expect(summary.notMarkedToday).toBe(1);
    expect(summary.rows.map((r) => r.staff.id)).toEqual(["s1", "s2", "s3", "s4"]);
    expect(summary.monthlyPresentDays).toBe(2); // s1: 20th + 24th
    expect(summary.monthlyHalfDays).toBe(2); // s2: 21st + s3: 24th
    expect(summary.monthlyAbsentDays).toBe(1); // s2: 24th
    expect(summary.monthlyEffectiveDays).toBe(3); // 2 + 2*0.5
  });

  it("supports quick mark, prevents duplicate, allows intentional status change, and keeps history intact", () => {
    const staffList = [
      makeStaff({ id: "s1", name: "Rekhaben", category: "કામવાળા", active: true }),
    ];
    let logs: MaidAttendanceLog[] = [
      { id: "prev-day", staffId: "s1", maidName: "Rekhaben", date: "2026-12-23", status: "present" },
    ];

    // Quick mark today as present
    const mark1 = upsertStaffAttendanceLog(logs, {
      staffId: "s1",
      maidName: "Rekhaben",
      date: "2026-12-24",
      status: "present",
      allowOverwrite: false,
    });
    expect(mark1.ok).toBe(true);
    if (!mark1.ok) return;
    logs = mark1.logs;
    expect(computeHomeStaffDashboardSummary(staffList, logs, "2026-12-24").presentToday).toBe(1);

    // Duplicate mark without overwrite is blocked
    const dup = upsertStaffAttendanceLog(logs, {
      staffId: "s1",
      maidName: "Rekhaben",
      date: "2026-12-24",
      status: "absent",
      allowOverwrite: false,
    });
    expect(dup.ok).toBe(false);
    expect(logs).toHaveLength(2);

    // Intentional overwrite updates status immediately and preserves previous-day history
    const overwrite = upsertStaffAttendanceLog(logs, {
      staffId: "s1",
      maidName: "Rekhaben",
      date: "2026-12-24",
      status: "absent",
      allowOverwrite: true,
    });
    expect(overwrite.ok).toBe(true);
    if (!overwrite.ok) return;
    logs = overwrite.logs;

    expect(logs).toHaveLength(2); // NO duplicate record created
    expect(logs.find((l) => l.date === "2026-12-23")?.status).toBe("present"); // history untouched
    const updatedSummary = computeHomeStaffDashboardSummary(staffList, logs, "2026-12-24");
    expect(updatedSummary.presentToday).toBe(0);
    expect(updatedSummary.absentToday).toBe(1);
    expect(updatedSummary.monthlyPresentDays).toBe(1);
    expect(updatedSummary.monthlyAbsentDays).toBe(1);
  });
});
