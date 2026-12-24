import type {
  AdjustmentDirection,
  ExpenseEntry,
  TransactionType,
  VendorContact,
} from "@/types/sangini";
import { getLocalDateKeyFromIso, getLocalMonthKey } from "@/lib/dateFinance";

/** Safely convert INR rupees (number) to exact integer paise. */
export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

/** Convert integer paise back to rupees. */
export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

/** Format integer paise as Indian INR string (shows decimals only when paise != 0). */
export function formatInrFromPaise(paise: number): string {
  const rounded = Math.round(paise);
  const abs = Math.abs(rounded);
  const hasDecimals = abs % 100 !== 0;
  const rupees = abs / 100;
  const formatted = rupees.toLocaleString("en-IN", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  });
  return rounded < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function getEntryPaise(entry: ExpenseEntry): number {
  if (
    typeof entry.amountPaise === "number" &&
    Number.isFinite(entry.amountPaise)
  ) {
    return Math.round(entry.amountPaise);
  }
  return rupeesToPaise(entry.amount);
}

/** Resolve explicit transaction type cleanly for both new and legacy stored records. */
export function getEntryType(entry: ExpenseEntry): TransactionType {
  if (
    entry.type === "expense" ||
    entry.type === "vendor_charge" ||
    entry.type === "vendor_payment" ||
    entry.type === "adjustment"
  ) {
    return entry.type;
  }
  // Legacy record fallback: linked vendor => vendor_charge; unlinked => expense
  return entry.vendorId || (entry.vendorName && entry.vendorName !== "Others")
    ? "vendor_charge"
    : "expense";
}

function normalizeVendorText(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizePhoneDigits(raw?: string): string {
  const digits = (raw || "").replace(/[^\d]/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/**
 * Signed balance delta (in integer paise) for a vendor ledger transaction:
 *  - vendor_charge  => +amount (increases payable)
 *  - vendor_payment => -amount (decreases payable)
 *  - adjustment     => +amount (increase) or -amount (decrease)
 *  - expense        => 0 (not part of vendor balance)
 */
export function signedLedgerDeltaPaise(entry: ExpenseEntry): number {
  const type = getEntryType(entry);
  const paise = getEntryPaise(entry);
  if (type === "vendor_charge") return paise;
  if (type === "vendor_payment") return -paise;
  if (type === "adjustment") {
    return entry.adjustmentDirection === "decrease" ? -paise : paise;
  }
  return 0;
}

export function doesEntryMatchVendor(
  entry: ExpenseEntry,
  vendor: Pick<VendorContact, "id" | "name">
): boolean {
  if (entry.vendorId) {
    return entry.vendorId === vendor.id;
  }
  // Legacy snapshot fallback (when entry was saved before stable vendorId existed)
  if (entry.vendorName && entry.vendorName !== "Others") {
    return normalizeVendorText(entry.vendorName) === normalizeVendorText(vendor.name);
  }
  return false;
}

export interface VendorLedgerRow {
  entry: ExpenseEntry;
  type: TransactionType;
  amountPaise: number;
  deltaPaise: number;
  runningBalancePaise: number;
  localDateKey: string;
}

export interface VendorLedgerSummary {
  vendorId: string;
  vendorName: string;
  openingBalancePaise: number;
  totalChargesPaise: number;
  totalPaymentsPaise: number;
  totalAdjustmentsNetPaise: number;
  closingBalancePaise: number; // >0 = payable, <0 = advance/credit, 0 = settled
  rows: VendorLedgerRow[];
}

/**
 * Single central ledger calculation function (integer paise).
 * All balances, summaries, and WhatsApp exports MUST derive from this.
 * Never maintains a separate editable balance.
 */
export function calculateVendorLedger(
  vendor: Pick<VendorContact, "id" | "name">,
  allEntries: ExpenseEntry[],
  options?: { startDate?: string; endDate?: string }
): VendorLedgerSummary {
  const startDate = options?.startDate?.trim() || "";
  const endDate = options?.endDate?.trim() || "";

  // Chronological ascending order for deterministic running balance
  const vendorEntries = allEntries
    .filter((e) => doesEntryMatchVendor(e, vendor))
    .map((e) => ({ entry: e, localDateKey: getLocalDateKeyFromIso(e.date) }))
    .sort((a, b) => {
      if (a.localDateKey !== b.localDateKey) {
        return a.localDateKey.localeCompare(b.localDateKey);
      }
      return a.entry.date.localeCompare(b.entry.date);
    });

  let openingBalancePaise = 0;
  let running = 0;
  let totalChargesPaise = 0;
  let totalPaymentsPaise = 0;
  let totalAdjustmentsNetPaise = 0;
  const rows: VendorLedgerRow[] = [];

  for (const { entry, localDateKey } of vendorEntries) {
    const type = getEntryType(entry);
    const amountPaise = getEntryPaise(entry);
    const deltaPaise = signedLedgerDeltaPaise(entry);
    if (deltaPaise === 0) continue;

    if (startDate && localDateKey < startDate) {
      openingBalancePaise += deltaPaise;
      running += deltaPaise;
      continue;
    }
    if (endDate && localDateKey > endDate) {
      continue;
    }

    if (type === "vendor_charge") {
      totalChargesPaise += amountPaise;
    } else if (type === "vendor_payment") {
      totalPaymentsPaise += amountPaise;
    } else if (type === "adjustment") {
      totalAdjustmentsNetPaise += deltaPaise;
    }

    running += deltaPaise;
    rows.push({
      entry,
      type,
      amountPaise,
      deltaPaise,
      runningBalancePaise: running,
      localDateKey,
    });
  }

  return {
    vendorId: vendor.id,
    vendorName: vendor.name,
    openingBalancePaise,
    totalChargesPaise,
    totalPaymentsPaise,
    totalAdjustmentsNetPaise,
    closingBalancePaise: running,
    rows,
  };
}

export interface MonthlySpendingSummary {
  monthKey: string;
  monthlyTotalPaise: number;
  todayTotalPaise: number;
  monthlyTotal: number;
  todayTotal: number;
  categoryTotals: Record<string, number>;
  paymentsExcludedPaise: number;
  entryCount: number;
}

/**
 * Central monthly household spending summary.
 * Critical financial rule:
 *  - `expense` and `vendor_charge` count toward household spending.
 *  - `vendor_payment` does NOT double-count as a new household expense!
 *  - `adjustment` explicitly increases/decreases spending by `adjustmentDirection`.
 */
export function calculateMonthlySpendingSummary(
  entries: ExpenseEntry[],
  referenceNow: Date = new Date()
): MonthlySpendingSummary {
  const monthKey = getLocalMonthKey(referenceNow);
  const todayKey = `${referenceNow.getFullYear()}-${String(
    referenceNow.getMonth() + 1
  ).padStart(2, "0")}-${String(referenceNow.getDate()).padStart(2, "0")}`;

  let monthlyTotalPaise = 0;
  let todayTotalPaise = 0;
  let paymentsExcludedPaise = 0;
  let entryCount = 0;
  const categoryPaise: Record<string, number> = {};

  for (const e of entries) {
    const entryDateKey = getLocalDateKeyFromIso(e.date);
    if (!entryDateKey.startsWith(monthKey)) continue;

    const type = getEntryType(e);
    const paise = getEntryPaise(e);

    if (type === "vendor_payment") {
      paymentsExcludedPaise += paise;
      continue;
    }

    const signed =
      type === "adjustment"
        ? e.adjustmentDirection === "decrease"
          ? -paise
          : paise
        : paise;

    monthlyTotalPaise += signed;
    entryCount += 1;
    if (entryDateKey === todayKey) {
      todayTotalPaise += signed;
    }
    const cat = e.category || "Other";
    categoryPaise[cat] = (categoryPaise[cat] || 0) + signed;
  }

  const categoryTotals: Record<string, number> = {};
  for (const [k, v] of Object.entries(categoryPaise)) {
    categoryTotals[k] = paiseToRupees(v);
  }

  return {
    monthKey,
    monthlyTotalPaise,
    todayTotalPaise,
    monthlyTotal: paiseToRupees(monthlyTotalPaise),
    todayTotal: paiseToRupees(todayTotalPaise),
    categoryTotals,
    paymentsExcludedPaise,
    entryCount,
  };
}

/** Detect possible duplicate vendors by similar name or matching 10-digit phone (never auto-merges). */
export function findPossibleDuplicateVendors(
  vendors: VendorContact[],
  name: string,
  phone?: string,
  excludeId?: string
): VendorContact[] {
  const normName = normalizeVendorText(name);
  const normPhone = normalizePhoneDigits(phone);
  return vendors.filter((v) => {
    if (excludeId && v.id === excludeId) return false;
    const vName = normalizeVendorText(v.name);
    const vPhone = normalizePhoneDigits(v.phone);
    if (normPhone.length === 10 && vPhone === normPhone) return true;
    if (normName.length >= 3 && (vName === normName || vName.includes(normName) || normName.includes(vName))) {
      return true;
    }
    return false;
  });
}

export type VendorMatchResult =
  | { kind: "none" }
  | { kind: "single"; vendor: VendorContact }
  | { kind: "multiple"; candidates: VendorContact[] };

/** Match active (non-archived) vendors reliably from a name query. */
export function matchVendorsByQuery(
  vendors: VendorContact[],
  query: string
): VendorMatchResult {
  const normQ = normalizeVendorText(query);
  if (normQ.length < 2) return { kind: "none" };
  const active = vendors.filter((v) => !v.archived);
  const firstToken = normQ.split(" ")[0];

  const exact = active.filter((v) => normalizeVendorText(v.name) === normQ);
  if (exact.length === 1) return { kind: "single", vendor: exact[0] };
  if (exact.length > 1) return { kind: "multiple", candidates: exact };

  const fuzzy = active.filter((v) => {
    const vn = normalizeVendorText(v.name);
    const vFirst = vn.split(" ")[0];
    return (
      vn.includes(normQ) ||
      normQ.includes(vn) ||
      (firstToken.length >= 3 && vFirst === firstToken)
    );
  });
  if (fuzzy.length === 1) return { kind: "single", vendor: fuzzy[0] };
  if (fuzzy.length > 1) return { kind: "multiple", candidates: fuzzy };
  return { kind: "none" };
}

/** Check if a vendor has any historical transactions (prevents unsafe permanent deletion). */
export function vendorHasFinancialHistory(
  vendor: Pick<VendorContact, "id" | "name">,
  entries: ExpenseEntry[]
): boolean {
  return entries.some((e) => doesEntryMatchVendor(e, vendor));
}

/** Safely normalize legacy VendorContact records (strips obsolete category/role fields). */
export function normalizeLegacyVendor(raw: Record<string, unknown>): VendorContact | null {
  const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : "";
  const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "";
  if (!id || !name) return null;

  const digits = typeof raw.phone === "string" ? raw.phone.replace(/[^\d]/g, "") : "";
  const isFakeDummy =
    /^(?:91)?98000\d{5}$/.test(digits) || /^(?:91)?9876543210$/.test(digits);
  const cleanPhone = !digits || isFakeDummy ? undefined : digits.length === 10 ? `91${digits}` : digits;

  const legacyNote =
    typeof raw.note === "string" && raw.note.trim()
      ? raw.note.trim()
      : typeof raw.statusNote === "string" && raw.statusNote.trim()
      ? raw.statusNote.trim()
      : undefined;

  return {
    id,
    name,
    phone: cleanPhone,
    note: legacyNote,
    upiId: typeof raw.upiId === "string" && raw.upiId.trim() ? raw.upiId.trim() : undefined,
    archived: raw.archived === true,
    archivedAt: typeof raw.archivedAt === "string" ? raw.archivedAt : undefined,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt : undefined,
  };
}

/** Safely normalize legacy ExpenseEntry records without deleting or mutating financial history. */
export function normalizeLegacyExpense(raw: ExpenseEntry): ExpenseEntry {
  const amountPaise = getEntryPaise(raw);
  const type = getEntryType(raw);
  const adjustmentDirection: AdjustmentDirection | undefined =
    type === "adjustment"
      ? raw.adjustmentDirection === "decrease"
        ? "decrease"
        : "increase"
      : undefined;
  return {
    ...raw,
    type,
    amount: paiseToRupees(amountPaise),
    amountPaise,
    adjustmentDirection,
  };
}

export function describeBalanceStatus(paise: number): {
  labelGu: string;
  labelEn: string;
  tone: "payable" | "credit" | "settled";
} {
  if (paise > 0) {
    return { labelGu: "આપવાના બાકી", labelEn: "Payable", tone: "payable" };
  }
  if (paise < 0) {
    return { labelGu: "જમા / એડવાન્સ", labelEn: "Advance / Credit", tone: "credit" };
  }
  return { labelGu: "હિસાબ ક્લિયર", labelEn: "Settled", tone: "settled" };
}

/**
 * Build a concise, vendor-scoped WhatsApp ledger share message.
 * NEVER includes unrelated household expenses or other vendors' data.
 */
export function buildVendorLedgerWhatsAppText(
  vendor: Pick<VendorContact, "name">,
  ledger: VendorLedgerSummary,
  dateRangeLabel: string
): string {
  const lines: string[] = [
    `Namaste ${vendor.name},`,
    `Sangini Ghar Hisab Ledger (${dateRangeLabel})`,
    ``,
  ];

  if (ledger.openingBalancePaise !== 0) {
    const obStatus = describeBalanceStatus(ledger.openingBalancePaise);
    lines.push(
      `Opening Balance: ${formatInrFromPaise(Math.abs(ledger.openingBalancePaise))} (${obStatus.labelEn})`
    );
  }

  lines.push(`Charges / Purchases: ${formatInrFromPaise(ledger.totalChargesPaise)}`);
  lines.push(`Payments Made: ${formatInrFromPaise(ledger.totalPaymentsPaise)}`);
  if (ledger.totalAdjustmentsNetPaise !== 0) {
    lines.push(
      `Adjustments (Net): ${formatInrFromPaise(ledger.totalAdjustmentsNetPaise)}`
    );
  }

  const closingStatus = describeBalanceStatus(ledger.closingBalancePaise);
  lines.push(
    `Outstanding Balance: ${formatInrFromPaise(
      Math.abs(ledger.closingBalancePaise)
    )} (${closingStatus.labelEn})`
  );

  if (ledger.rows.length > 0) {
    lines.push(``);
    lines.push(`Transactions:`);
    for (const row of ledger.rows.slice(-25)) {
      const tag =
        row.type === "vendor_payment"
          ? "Payment"
          : row.type === "adjustment"
          ? `Adj (${row.entry.adjustmentReason || "Adjusted"})`
          : "Charge";
      lines.push(
        `- ${row.localDateKey} | ${tag}: ${formatInrFromPaise(row.amountPaise)} — ${row.entry.title}`
      );
    }
  }

  lines.push(``);
  lines.push(`Please review and confirm. Sent via Sangini.`);
  return lines.join("\n");
}

export function buildWhatsAppLedgerShareUrl(
  message: string,
  phone?: string
): string {
  const cleanPhone = (phone || "").replace(/[^\d]/g, "");
  const encoded = encodeURIComponent(message);
  if (cleanPhone.length >= 10) {
    const full = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    return `https://wa.me/${full}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
