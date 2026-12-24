import { describe, it, expect } from "vitest";
import {
  buildVendorLedgerWhatsAppText,
  buildWhatsAppLedgerShareUrl,
  calculateMonthlySpendingSummary,
  calculateVendorLedger,
  describeBalanceStatus,
  findPossibleDuplicateVendors,
  formatInrFromPaise,
  getEntryPaise,
  getEntryType,
  matchVendorsByQuery,
  normalizeLegacyExpense,
  normalizeLegacyVendor,
  paiseToRupees,
  rupeesToPaise,
  vendorHasFinancialHistory,
} from "@/lib/ledger";
import { createCleanInitialState, createSeedState } from "@/lib/seed";
import type { ExpenseEntry, VendorContact } from "@/types/sangini";

const makeVendor = (overrides: Partial<VendorContact> = {}): VendorContact => ({
  id: overrides.id || "v1",
  name: overrides.name || "Ramesh Dudhwala",
  phone: overrides.phone,
  note: overrides.note,
  archived: overrides.archived ?? false,
  createdAt: "2026-12-01T00:00:00.000Z",
});

const makeTx = (overrides: Partial<ExpenseEntry>): ExpenseEntry => ({
  id: overrides.id || `tx-${Math.random().toString(36).slice(2, 6)}`,
  title: overrides.title || "Test entry",
  amount: overrides.amount ?? 100,
  category: overrides.category || "Other",
  date: overrides.date || "2026-12-10T12:00:00.000Z",
  source: overrides.source || "manual",
  ...overrides,
});

describe("Ghar Hisab — Integer-Paise Ledger Engine", () => {
  it("avoids floating-point drift (0.10 + 0.20 === 0.30 exactly in paise)", () => {
    const vendor = makeVendor({ id: "v-fp", name: "Kirana" });
    const entries: ExpenseEntry[] = [
      makeTx({ id: "1", type: "vendor_charge", vendorId: "v-fp", amount: 0.1, date: "2026-12-01T12:00:00.000Z" }),
      makeTx({ id: "2", type: "vendor_charge", vendorId: "v-fp", amount: 0.2, date: "2026-12-02T12:00:00.000Z" }),
    ];
    const ledger = calculateVendorLedger(vendor, entries);
    expect(rupeesToPaise(0.1) + rupeesToPaise(0.2)).toBe(30);
    expect(ledger.totalChargesPaise).toBe(30);
    expect(ledger.closingBalancePaise).toBe(30);
    expect(paiseToRupees(ledger.closingBalancePaise)).toBe(0.3);
    expect(formatInrFromPaise(ledger.closingBalancePaise)).toBe("₹0.30");
  });

  it("derives charges (+), payments (-), advance/credit (<0), and settled (0)", () => {
    const vendor = makeVendor({ id: "v1", name: "Ramesh Dudhwala" });
    const entries: ExpenseEntry[] = [
      makeTx({ id: "c1", type: "vendor_charge", vendorId: "v1", amount: 650, title: "Milk week 1", date: "2026-12-01T12:00:00.000Z" }),
      makeTx({ id: "c2", type: "vendor_charge", vendorId: "v1", amount: 350, title: "Milk week 2", date: "2026-12-05T12:00:00.000Z" }),
      makeTx({ id: "p1", type: "vendor_payment", vendorId: "v1", amount: 400, title: "Part payment", date: "2026-12-08T12:00:00.000Z" }),
    ];

    const partial = calculateVendorLedger(vendor, entries);
    expect(partial.totalChargesPaise).toBe(100000);
    expect(partial.totalPaymentsPaise).toBe(40000);
    expect(partial.closingBalancePaise).toBe(60000);
    expect(describeBalanceStatus(partial.closingBalancePaise).tone).toBe("payable");

    // Full settlement
    const settled = calculateVendorLedger(vendor, [
      ...entries,
      makeTx({ id: "p2", type: "vendor_payment", vendorId: "v1", amount: 600, date: "2026-12-10T12:00:00.000Z" }),
    ]);
    expect(settled.closingBalancePaise).toBe(0);
    expect(describeBalanceStatus(settled.closingBalancePaise).tone).toBe("settled");

    // Overpayment => Advance / Credit
    const advance = calculateVendorLedger(vendor, [
      ...entries,
      makeTx({ id: "p3", type: "vendor_payment", vendorId: "v1", amount: 850, date: "2026-12-11T12:00:00.000Z" }),
    ]);
    expect(advance.closingBalancePaise).toBe(-25000);
    expect(describeBalanceStatus(advance.closingBalancePaise).tone).toBe("credit");
    expect(formatInrFromPaise(advance.closingBalancePaise)).toBe("-₹250");
  });

  it("handles increase and decrease adjustments with reason and updates on edit/delete", () => {
    const vendor = makeVendor({ id: "v1", name: "Patel Kirana" });
    const baseEntries: ExpenseEntry[] = [
      makeTx({ id: "c1", type: "vendor_charge", vendorId: "v1", amount: 1200, date: "2026-12-01T12:00:00.000Z" }),
      makeTx({
        id: "a1",
        type: "adjustment",
        vendorId: "v1",
        amount: 200,
        adjustmentDirection: "decrease",
        adjustmentReason: "Returned damaged oil tin",
        title: "Return credit",
        date: "2026-12-03T12:00:00.000Z",
      }),
      makeTx({
        id: "a2",
        type: "adjustment",
        vendorId: "v1",
        amount: 50,
        adjustmentDirection: "increase",
        adjustmentReason: "Delivery charge missed",
        title: "Missed delivery",
        date: "2026-12-04T12:00:00.000Z",
      }),
    ];

    const l1 = calculateVendorLedger(vendor, baseEntries);
    expect(l1.totalAdjustmentsNetPaise).toBe(-15000);
    expect(l1.closingBalancePaise).toBe(105000); // 1200 - 200 + 50

    // Edit c1 to 1000
    const edited = baseEntries.map((e) => (e.id === "c1" ? { ...e, amount: 1000 } : e));
    expect(calculateVendorLedger(vendor, edited).closingBalancePaise).toBe(85000);

    // Delete a2
    const deleted = edited.filter((e) => e.id !== "a2");
    expect(calculateVendorLedger(vendor, deleted).closingBalancePaise).toBe(80000);
  });

  it("computes opening balance accurately when filtering by date range", () => {
    const vendor = makeVendor({ id: "v1", name: "Ramesh Dudhwala" });
    const entries: ExpenseEntry[] = [
      makeTx({ id: "1", type: "vendor_charge", vendorId: "v1", amount: 500, date: "2026-11-28T12:00:00.000Z" }),
      makeTx({ id: "2", type: "vendor_payment", vendorId: "v1", amount: 200, date: "2026-11-30T12:00:00.000Z" }),
      makeTx({ id: "3", type: "vendor_charge", vendorId: "v1", amount: 400, date: "2026-12-05T12:00:00.000Z" }),
      makeTx({ id: "4", type: "vendor_payment", vendorId: "v1", amount: 100, date: "2026-12-09T12:00:00.000Z" }),
      makeTx({ id: "5", type: "vendor_charge", vendorId: "v1", amount: 999, date: "2026-12-20T12:00:00.000Z" }),
    ];

    const ranged = calculateVendorLedger(vendor, entries, {
      startDate: "2026-12-01",
      endDate: "2026-12-15",
    });
    expect(ranged.openingBalancePaise).toBe(30000); // 500 - 200
    expect(ranged.totalChargesPaise).toBe(40000);
    expect(ranged.totalPaymentsPaise).toBe(10000);
    expect(ranged.closingBalancePaise).toBe(60000); // 300 + 400 - 100
    expect(ranged.rows.map((r) => r.entry.id)).toEqual(["3", "4"]);
  });

  it("never double-counts vendor_payment in monthly spending summary", () => {
    const refNow = new Date("2026-12-15T10:00:00+05:30");
    const entries: ExpenseEntry[] = [
      // Standalone household expense (no vendor)
      makeTx({ id: "e1", type: "expense", title: "Parking", amount: 50, category: "Other", date: "2026-12-15T09:00:00+05:30" }),
      // Vendor charge (counts as spending!)
      makeTx({ id: "c1", type: "vendor_charge", vendorId: "v1", title: "Monthly milk", amount: 1500, category: "Milk", date: "2026-12-02T09:00:00+05:30" }),
      // Vendor payment (MUST NOT double-count as new spending!)
      makeTx({ id: "p1", type: "vendor_payment", vendorId: "v1", title: "Paid milk bill", amount: 1500, category: "Milk", date: "2026-12-15T09:30:00+05:30" }),
      // Adjustment decrease (-100)
      makeTx({ id: "a1", type: "adjustment", vendorId: "v1", title: "Spoiled milk credit", amount: 100, adjustmentDirection: "decrease", adjustmentReason: "Spoiled", category: "Milk", date: "2026-12-10T09:00:00+05:30" }),
      // Previous month entry (ignored)
      makeTx({ id: "old", type: "expense", title: "Nov bill", amount: 900, date: "2026-11-20T09:00:00+05:30" }),
    ];

    const summary = calculateMonthlySpendingSummary(entries, refNow);
    expect(summary.monthlyTotalPaise).toBe(145000); // 50 + 1500 - 100
    expect(summary.monthlyTotal).toBe(1450);
    expect(summary.todayTotalPaise).toBe(5000); // only today's ₹50 parking; ₹1500 payment excluded!
    expect(summary.paymentsExcludedPaise).toBe(150000);
    expect(summary.entryCount).toBe(3); // e1, c1, a1
    expect(summary.categoryTotals["Milk"]).toBe(1400);
    expect(summary.categoryTotals["Other"]).toBe(50);
  });

  it("blocks deleting vendors with history while allowing archive & retaining ledger", () => {
    const vWithHistory = makeVendor({ id: "v1", name: "Raju Laundry", archived: true });
    const vEmpty = makeVendor({ id: "v2", name: "Unused Vendor" });
    const entries = [
      makeTx({ id: "1", type: "vendor_charge", vendorId: "v1", amount: 300 }),
    ];

    expect(vendorHasFinancialHistory(vWithHistory, entries)).toBe(true);
    expect(vendorHasFinancialHistory(vEmpty, entries)).toBe(false);

    // Archived vendor still calculates full historical ledger
    expect(calculateVendorLedger(vWithHistory, entries).closingBalancePaise).toBe(30000);

    // Archived vendor is excluded from active query matching
    expect(matchVendorsByQuery([vWithHistory, vEmpty], "Raju")).toEqual({ kind: "none" });
  });

  it("detects possible duplicate vendors by name or 10-digit phone", () => {
    const vendors = [
      makeVendor({ id: "v1", name: "Ramesh Dudhwala", phone: "919825012345" }),
      makeVendor({ id: "v2", name: "Patel Kirana", phone: "919898011111" }),
    ];
    expect(findPossibleDuplicateVendors(vendors, "Ramesh").map((v) => v.id)).toEqual(["v1"]);
    expect(findPossibleDuplicateVendors(vendors, "Milkman New", "9825012345").map((v) => v.id)).toEqual(["v1"]);
    expect(findPossibleDuplicateVendors(vendors, "Ramesh Dudhwala", undefined, "v1")).toEqual([]);
  });

  it("normalizes legacy vendor & expense records safely without dropping history", () => {
    const legacyVendor = normalizeLegacyVendor({
      id: "legacy-v1",
      name: "Old Vendor",
      category: "Milk",
      role: "Dairy",
      phone: "9800000001", // fake placeholder number stripped
      statusNote: "Delivers 7 AM",
    });
    expect(legacyVendor).toEqual({
      id: "legacy-v1",
      name: "Old Vendor",
      phone: undefined,
      note: "Delivers 7 AM",
      upiId: undefined,
      archived: false,
      archivedAt: undefined,
      createdAt: undefined,
    });

    const realPhoneVendor = normalizeLegacyVendor({
      id: "legacy-v2",
      name: "Real Vendor",
      phone: "9825099999",
    });
    expect(realPhoneVendor?.phone).toBe("919825099999");

    const legacyExp = normalizeLegacyExpense(
      makeTx({ id: "le1", vendorName: "Old Vendor", amount: 125.5 })
    );
    expect(getEntryType(legacyExp)).toBe("vendor_charge");
    expect(getEntryPaise(legacyExp)).toBe(12550);
  });

  it("excludes obsolete vendorGroups and keeps Home Staff separate from Demo vendors", () => {
    const clean = createCleanInitialState() as unknown as Record<string, unknown>;
    const demo = createSeedState() as unknown as Record<string, unknown>;
    expect(clean.vendorGroups).toBeUndefined();
    expect(demo.vendorGroups).toBeUndefined();
    expect(clean.vendors).toEqual([]);

    const demoVendors = demo.vendors as VendorContact[];
    expect(demoVendors.some((v) => v.name.toLowerCase().includes("sunita"))).toBe(false);
  });
});

describe("Ghar Hisab — WhatsApp Vendor Ledger Sharing", () => {
  it("builds a concise vendor-only message with no unrelated expenses or other vendors", () => {
    const ramesh = makeVendor({ id: "v1", name: "Ramesh Dudhwala", phone: "919825012345" });
    const otherVendor = makeVendor({ id: "v2", name: "Patel Kirana" });
    const allEntries: ExpenseEntry[] = [
      makeTx({ id: "0", type: "vendor_charge", vendorId: "v1", amount: 300, title: "Old Nov milk", date: "2026-11-29T12:00:00.000Z" }),
      makeTx({ id: "1", type: "vendor_charge", vendorId: "v1", amount: 600, title: "Dec Milk", date: "2026-12-05T12:00:00.000Z" }),
      makeTx({ id: "2", type: "vendor_payment", vendorId: "v1", amount: 400, title: "Cash paid", date: "2026-12-08T12:00:00.000Z" }),
      makeTx({ id: "3", type: "adjustment", vendorId: "v1", amount: 50, adjustmentDirection: "decrease", adjustmentReason: "Spoiled packet", title: "Adj", date: "2026-12-09T12:00:00.000Z" }),
      // Unrelated household & other vendor rows (MUST NOT leak!)
      makeTx({ id: "u1", type: "expense", title: "Secret Medicine", amount: 1200, date: "2026-12-07T12:00:00.000Z" }),
      makeTx({ id: "u2", type: "vendor_charge", vendorId: otherVendor.id, vendorName: otherVendor.name, title: "Kirana Bill", amount: 2500, date: "2026-12-07T12:00:00.000Z" }),
    ];

    const ledger = calculateVendorLedger(ramesh, allEntries, {
      startDate: "2026-12-01",
      endDate: "2026-12-31",
    });
    const text = buildVendorLedgerWhatsAppText(ramesh, ledger, "2026-12-01 to 2026-12-31");

    expect(text).toContain("Namaste Ramesh Dudhwala");
    expect(text).toContain("2026-12-01 to 2026-12-31");
    expect(text).toContain("Opening Balance: ₹300 (Payable)");
    expect(text).toContain("Charges / Purchases: ₹600");
    expect(text).toContain("Payments Made: ₹400");
    expect(text).toContain("Adjustments (Net): -₹50");
    expect(text).toContain("Outstanding Balance: ₹450 (Payable)");
    expect(text).toContain("Spoiled packet");
    expect(text).not.toContain("Secret Medicine");
    expect(text).not.toContain("Patel Kirana");
    expect(text).not.toContain("Kirana Bill");

    const withPhone = buildWhatsAppLedgerShareUrl(text, ramesh.phone);
    expect(withPhone.startsWith("https://wa.me/919825012345?text=")).toBe(true);
    expect(withPhone).toContain(encodeURIComponent("Namaste Ramesh Dudhwala"));

    // Gracefully works when mobile number is missing
    const noPhone = buildWhatsAppLedgerShareUrl(text, undefined);
    expect(noPhone.startsWith("https://wa.me/?text=")).toBe(true);
  });
});
