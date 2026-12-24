import { describe, it, expect } from "vitest";
import {
  computeMonthlyExpenseSummary,
  getLocalDateKey,
  getLocalMonthKey,
  isIsoInLocalMonth,
  isValidUpiId,
} from "@/lib/dateFinance";
import type { ExpenseEntry } from "@/types/sangini";

describe("Stage 3 — Local calendar date & monthly financial calculations", () => {
  it("computes monthly total and category totals strictly for the specified local month", () => {
    const currentMonth = getLocalMonthKey(new Date(2026, 11, 24)); // 2026-12
    const expenses: ExpenseEntry[] = [
      {
        id: "e1",
        title: "Milk",
        amount: 130,
        category: "Milk",
        date: new Date(2026, 11, 24, 0, 15).toISOString(), // 12:15 AM local Dec 24
        source: "voice",
      },
      {
        id: "e2",
        title: "Kirana",
        amount: 500,
        category: "Kirana",
        date: new Date(2026, 11, 1, 0, 5).toISOString(), // 12:05 AM local Dec 1
        source: "manual",
      },
      {
        id: "e3",
        title: "Last Month Rent",
        amount: 8000,
        category: "Bills",
        date: new Date(2026, 10, 30, 23, 55).toISOString(), // Nov 30 local
        source: "manual",
      },
    ];

    const summary = computeMonthlyExpenseSummary(expenses, currentMonth);
    expect(summary.monthlyTotal).toBe(630);
    expect(summary.categoryTotals).toEqual({ Milk: 130, Kirana: 500 });
    expect(summary.monthExpenses).toHaveLength(2);
  });

  it("handles local midnight boundaries without shifting to previous UTC day", () => {
    const dec1Early = new Date(2026, 11, 1, 0, 30);
    expect(getLocalDateKey(dec1Early)).toBe("2026-12-01");
    expect(isIsoInLocalMonth(dec1Early.toISOString(), "2026-12")).toBe(true);
    expect(isIsoInLocalMonth(dec1Early.toISOString(), "2026-11")).toBe(false);
  });

  it("validates UPI VPA format strictly", () => {
    expect(isValidUpiId("shop.owner@okicici")).toBe(true);
    expect(isValidUpiId("9876543210@ybl")).toBe(true);
    expect(isValidUpiId("")).toBe(false);
    expect(isValidUpiId("invalid-upi")).toBe(false);
    expect(isValidUpiId("patel@")).toBe(false);
  });
});
