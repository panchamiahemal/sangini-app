import { describe, it, expect } from "vitest";
import {
  buildExpenseConfirmPrompt,
  normalizeDigits,
  parseConversationalExpense,
} from "@/lib/expenseIntent";
import type { VendorContact } from "@/types/sangini";

const VENDORS: VendorContact[] = [
  { id: "v1", name: "Ramesh Dudhwala", phone: "919825012345" },
  { id: "v2", name: "Patel Kirana" },
  { id: "v3", name: "Raju Laundry" },
  { id: "v4", name: "Archived Milkman", archived: true },
];

const REF_NOW = new Date("2026-12-24T10:00:00+05:30");

describe("Conversational Expense & Ledger Intent Parser", () => {
  it("normalizes Gujarati and Devanagari digits cleanly", () => {
    expect(normalizeDigits("૧૫૦૦ રૂપિયા")).toBe("1500 રૂપિયા");
    expect(normalizeDigits("₹६५०.५०")).toBe("₹650.50");
  });

  it("parses Gujarati input with Gujarati numerals", () => {
    const payment = parseConversationalExpense(
      "રમેશભાઈ ને ૧૫૦૦ ચૂકવ્યા",
      VENDORS,
      REF_NOW
    );
    expect(payment.isFinancial).toBe(true);
    expect(payment.amountPaise).toBe(150000);
    expect(payment.type).toBe("vendor_payment");
    expect(payment.dateIso).toBe("2026-12-24");

    const veg = parseConversationalExpense("શાકભાજી ૧૨૦ ખર્ચ્યા", VENDORS, REF_NOW);
    expect(veg.isFinancial).toBe(true);
    expect(veg.amountPaise).toBe(12000);
    expect(veg.category).toBe("Veggies");
    expect(veg.type).toBe("expense");
  });

  it("marks 'Ramesh ne 1000 aapya' as ambiguous type needing clarification", () => {
    const res = parseConversationalExpense("Ramesh ne 1000 aapya", VENDORS, REF_NOW);
    expect(res.isFinancial).toBe(true);
    expect(res.amountPaise).toBe(100000);
    expect(res.ambiguousType).toBe(true);
    expect(res.vendorMatch.kind).toBe("single");
    if (res.vendorMatch.kind === "single") {
      expect(res.vendorMatch.vendor.id).toBe("v1");
    }
  });

  it("parses English payment and yesterday dates accurately", () => {
    const res = parseConversationalExpense(
      "Paid 800 to Patel Kirana yesterday",
      VENDORS,
      REF_NOW
    );
    expect(res.isFinancial).toBe(true);
    expect(res.amountPaise).toBe(80000);
    expect(res.type).toBe("vendor_payment");
    expect(res.dateIso).toBe("2026-12-23");
    expect(res.vendorMatch.kind).toBe("single");
    if (res.vendorMatch.kind === "single") {
      expect(res.vendorMatch.vendor.name).toBe("Patel Kirana");
    }
  });

  it("returns unmatched_name (never auto-creates vendor) for unknown recipients", () => {
    const res = parseConversationalExpense("Sureshbhai ne 500 aapya", VENDORS, REF_NOW);
    expect(res.isFinancial).toBe(true);
    expect(res.amountPaise).toBe(50000);
    expect(res.vendorMatch.kind).toBe("unmatched_name");
    if (res.vendorMatch.kind === "unmatched_name") {
      expect(res.vendorMatch.queryName.toLowerCase()).toContain("suresh");
    }
  });

  it("returns multiple candidates when two active vendors match the same name", () => {
    const dupVendors: VendorContact[] = [
      { id: "a", name: "Ramesh Dudhwala" },
      { id: "b", name: "Ramesh Plumber" },
    ];
    const res = parseConversationalExpense("Ramesh ne 450 paid", dupVendors, REF_NOW);
    expect(res.vendorMatch.kind).toBe("multiple");
    if (res.vendorMatch.kind === "multiple") {
      expect(res.vendorMatch.candidates.map((c) => c.id)).toEqual(["a", "b"]);
    }
  });

  it("ignores archived vendors during conversational matching", () => {
    const res = parseConversationalExpense(
      "Archived Milkman ne 200 paid",
      VENDORS,
      REF_NOW
    );
    expect(res.vendorMatch.kind).not.toBe("single");
  });

  it("returns isFinancial=false for non-expense chat questions", () => {
    expect(parseConversationalExpense("aaje rasoi ma su banavu?", VENDORS, REF_NOW).isFinancial).toBe(false);
    expect(parseConversationalExpense("hello sangini", VENDORS, REF_NOW).isFinancial).toBe(false);
  });

  it("builds natural Gujarati, Gujlish, and English confirmation prompts", () => {
    expect(
      buildExpenseConfirmPrompt("gu", {
        type: "vendor_payment",
        amountFormatted: "₹1,000",
        vendorName: "Ramesh Dudhwala",
        title: "payment",
      })
    ).toContain("પેમેન્ટ");
    expect(
      buildExpenseConfirmPrompt("gujlish", {
        type: "vendor_charge",
        amountFormatted: "₹250",
        vendorName: "Raju Laundry",
        title: "ironing",
      })
    ).toContain("baki/charge");
    expect(
      buildExpenseConfirmPrompt("en", {
        type: "expense",
        amountFormatted: "₹120",
        title: "Veggies",
      })
    ).toContain("household expense");
  });
});
