import type { ExpenseEntry } from "@/types/sangini";

/** Format a Date into device-local YYYY-MM-DD */
export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Parse an ISO timestamp into device-local YYYY-MM-DD (never UTC slice) */
export function getLocalDateKeyFromIso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return getLocalDateKey(d);
}

/** Format a Date into device-local YYYY-MM */
export function getLocalMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/** Check whether an ISO timestamp falls inside the given local YYYY-MM month */
export function isIsoInLocalMonth(
  iso: string,
  monthKey: string = getLocalMonthKey()
): boolean {
  const dateKey = getLocalDateKeyFromIso(iso);
  return dateKey.length >= 7 && dateKey.slice(0, 7) === monthKey;
}

/** Centralised expense aggregation scoped strictly to the specified local calendar month */
export function computeMonthlyExpenseSummary(
  expenses: ExpenseEntry[],
  monthKey: string = getLocalMonthKey()
): {
  monthExpenses: ExpenseEntry[];
  monthlyTotal: number;
  categoryTotals: Record<string, number>;
  todayTotal: number;
} {
  const todayKey = getLocalDateKey();
  const monthExpenses = expenses.filter((e) => e.date && isIsoInLocalMonth(e.date, monthKey));
  const categoryTotals: Record<string, number> = {};
  let monthlyTotal = 0;
  let todayTotal = 0;

  for (const item of monthExpenses) {
    const amt = Number.isFinite(item.amount) ? item.amount : 0;
    monthlyTotal += amt;
    categoryTotals[item.category] = (categoryTotals[item.category] || 0) + amt;
    if (getLocalDateKeyFromIso(item.date) === todayKey) {
      todayTotal += amt;
    }
  }

  return { monthExpenses, monthlyTotal, categoryTotals, todayTotal };
}

/** Validate basic UPI VPA format (name@handle) */
export function isValidUpiId(upi: string | undefined): boolean {
  if (!upi) return false;
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(upi.trim());
}
