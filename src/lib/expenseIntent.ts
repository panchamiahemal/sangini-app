import type {
  ExpenseCategory,
  LanguageCode,
  TransactionType,
  VendorContact,
} from "@/types/sangini";
import { getLocalDateKey } from "@/lib/dateFinance";
import { matchVendorsByQuery, rupeesToPaise } from "@/lib/ledger";

const GUJARATI_DIGITS = "૦૧૨૩૪૫૬૭૮૯";
const DEVANAGARI_DIGITS = "०१२३४५६७८९";

/** Convert Gujarati/Devanagari numerals to ASCII digits for reliable amount parsing. */
export function normalizeDigits(input: string): string {
  return input
    .replace(/[૦-૯]/g, (d) => String(GUJARATI_DIGITS.indexOf(d)))
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
}

function getYesterdayLocalDateKey(now: Date = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

export interface ParsedExpenseIntent {
  isFinancial: boolean;
  amountPaise: number;
  dateIso: string; // YYYY-MM-DD (local)
  title: string;
  category: ExpenseCategory;
  type: TransactionType;
  ambiguousType: boolean; // e.g., "Ramesh ne 1000 aapya" (payment vs charge/expense?)
  vendorMatch:
    | { kind: "none" }
    | { kind: "single"; vendor: VendorContact }
    | { kind: "multiple"; candidates: VendorContact[] }
    | { kind: "unmatched_name"; queryName: string };
}

const CHARGE_PAYABLE_KEYWORDS = [
  "aapvana",
  "aapvanu",
  "baki",
  "udhar",
  "bill",
  "payable",
  "due",
  "baaki",
  "આપવાના",
  "બાકી",
  "ઉધાર",
];

const PAYMENT_KEYWORDS = [
  "payment",
  "paid",
  "pay ",
  "chuka",
  "chukav",
  "cukav",
  "jama",
  "પેમેન્ટ",
  "ચૂકવ્યા",
  "ચૂકવી",
  "જમા",
];

const AMBIGUOUS_GAVE_KEYWORDS = [
  "aapya",
  "aapiya",
  "aapyu",
  "gave",
  "given",
  "diya",
  "diye",
  "આપ્યા",
  "આપ્યું",
  "દિધા",
];

const EXPENSE_KEYWORDS = [
  "kharch",
  "kharcha",
  "kharchya",
  "kharidi",
  "spent",
  "bought",
  "purchase",
  "thaya",
  "thayo",
  "ખર્ચ",
  "ખર્ચ્યા",
  "થયા",
  "થયો",
  "ખરીદી",
];

const YESTERDAY_KEYWORDS = [
  "yesterday",
  "gaye kaale",
  "gai kale",
  "gaikale",
  "kal raat",
  "ગઈકાલે",
  "ગઇકાલે",
];

function inferExpenseCategory(lower: string): ExpenseCategory {
  if (lower.includes("doodh") || lower.includes("dudh") || lower.includes("milk") || lower.includes("દૂધ")) {
    return "Milk";
  }
  if (
    lower.includes("shak") ||
    lower.includes("sabji") ||
    lower.includes("sabzi") ||
    lower.includes("veg") ||
    lower.includes("શાક")
  ) {
    return "Veggies";
  }
  if (
    lower.includes("kirana") ||
    lower.includes("kariyana") ||
    lower.includes("grocery") ||
    lower.includes("dal") ||
    lower.includes("oil") ||
    lower.includes("tel") ||
    lower.includes("કરિયાણા")
  ) {
    return "Kirana";
  }
  if (lower.includes("bill") || lower.includes("light") || lower.includes("gas") || lower.includes("parking")) {
    return "Bills";
  }
  return "Other";
}

function extractAmountPaise(normalizedInput: string): number {
  const noCommas = normalizedInput.replace(/(\d),(\d)/g, "$1$2");
  const matches = noCommas.match(/\d+(?:\.\d{1,2})?/g) || [];
  if (matches.length === 0) return 0;

  // Prefer number adjacent to currency marker (₹, rs, rupiya, rupees)
  const currencyMatch =
    noCommas.match(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d{1,2})?)/i) ||
    noCommas.match(/(\d+(?:\.\d{1,2})?)\s*(?:rupiya|rupees|rupee|rs\.?|રૂપિયા|રૂપિયો|रुपये|रुपए)/i);
  if (currencyMatch && Number(currencyMatch[1]) > 0) {
    return rupeesToPaise(Number(currencyMatch[1]));
  }

  // Otherwise pick the largest number (e.g., "2L dudh 130" => 130)
  const nums = matches.map((m) => Number(m)).filter((n) => Number.isFinite(n) && n > 0);
  if (nums.length === 0) return 0;
  return rupeesToPaise(Math.max(...nums));
}

function extractRecipientCandidate(rawText: string): string | null {
  const normalized = normalizeDigits(rawText);
  // Pattern 1: "<Name> ne <amount>..." (Gujarati/Gujlish)
  const neMatch = normalized.match(
    /(?:^|vala\s+|bhai\s+|ben\s+)?([A-Za-z\u0A80-\u0AFF][A-Za-z\u0A80-\u0AFF\s]{1,28}?)\s+(?:ne|ને)\s+\d/i
  );
  if (neMatch) {
    const cleaned = neMatch[1]
      .replace(/\b(aaje|aaj|yesterday|gaye kaale|dudh vala|milkman|paid|to|the|for)\b/gi, "")
      .replace(/(આજે|ગઈકાલે)/g, "")
      .trim();
    if (cleaned.length >= 2) return cleaned;
  }

  // Pattern 2: "Paid 800 to (the) <Name>"
  const toMatch = normalized.match(
    /\bto\s+(?:the\s+)?([A-Za-z\u0A80-\u0AFF][A-Za-z\u0A80-\u0AFF\s]{1,28}?)(?:\s+for|\s+on|[.,!?]|$)/i
  );
  if (toMatch) {
    const cleaned = toMatch[1].trim();
    if (cleaned.length >= 2) return cleaned;
  }

  return null;
}

/**
 * Parse natural Gujarati, Gujlish, or English expense/payment/charge input
 * against the REAL active Vendor list (never invents vendors or categories).
 */
export function parseConversationalExpense(
  rawInput: string,
  vendors: VendorContact[],
  referenceNow: Date = new Date()
): ParsedExpenseIntent {
  const trimmed = rawInput.trim();
  const normalized = normalizeDigits(trimmed);
  const lower = normalized.toLowerCase();

  const amountPaise = extractAmountPaise(normalized);
  if (amountPaise <= 0) {
    return {
      isFinancial: false,
      amountPaise: 0,
      dateIso: getLocalDateKey(referenceNow),
      title: trimmed,
      category: "Other",
      type: "expense",
      ambiguousType: false,
      vendorMatch: { kind: "none" },
    };
  }

  const isYesterday = YESTERDAY_KEYWORDS.some((kw) => lower.includes(kw));
  const dateIso = isYesterday
    ? getYesterdayLocalDateKey(referenceNow)
    : getLocalDateKey(referenceNow);

  // Match active vendors directly against input text first
  const activeVendors = vendors.filter((v) => !v.archived);
  const directMatches = activeVendors.filter((v) => {
    const vNorm = v.name.trim().toLowerCase();
    const vFirst = vNorm.split(" ")[0];
    return (
      lower.includes(vNorm) ||
      (vFirst.length >= 3 && new RegExp(`(^|\\s)${vFirst.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\s|$|,|\\.)`, "i").test(lower))
    );
  });

  const recipientCandidate = extractRecipientCandidate(trimmed);

  let vendorMatch: ParsedExpenseIntent["vendorMatch"] = { kind: "none" };
  if (directMatches.length === 1) {
    vendorMatch = { kind: "single", vendor: directMatches[0] };
  } else if (directMatches.length > 1) {
    vendorMatch = { kind: "multiple", candidates: directMatches };
  } else if (recipientCandidate) {
    const byQuery = matchVendorsByQuery(activeVendors, recipientCandidate);
    if (byQuery.kind === "single") {
      vendorMatch = byQuery;
    } else if (byQuery.kind === "multiple") {
      vendorMatch = byQuery;
    } else {
      vendorMatch = { kind: "unmatched_name", queryName: recipientCandidate };
    }
  }

  const hasPayable = CHARGE_PAYABLE_KEYWORDS.some((kw) => lower.includes(kw));
  const hasPayment = PAYMENT_KEYWORDS.some((kw) => lower.includes(kw));
  const hasAmbiguousGave = AMBIGUOUS_GAVE_KEYWORDS.some((kw) => lower.includes(kw));
  const hasExpense = EXPENSE_KEYWORDS.some((kw) => lower.includes(kw));

  let type: TransactionType = "expense";
  let ambiguousType = false;

  if (hasPayment) {
    type = "vendor_payment";
  } else if (hasPayable) {
    type = "vendor_charge";
  } else if (
    hasAmbiguousGave &&
    (vendorMatch.kind === "single" ||
      vendorMatch.kind === "multiple" ||
      vendorMatch.kind === "unmatched_name")
  ) {
    type = "vendor_payment";
    ambiguousType = true;
  } else if (hasExpense) {
    type = "expense";
  } else if (vendorMatch.kind === "single" || vendorMatch.kind === "multiple") {
    type = "vendor_charge";
  } else {
    type = "expense";
  }

  return {
    isFinancial: true,
    amountPaise,
    dateIso,
    title: trimmed,
    category: inferExpenseCategory(lower),
    type,
    ambiguousType,
    vendorMatch,
  };
}

/** Build a natural Gujarati / Gujlish / English confirmation question. */
export function buildExpenseConfirmPrompt(
  lang: LanguageCode,
  params: {
    type: TransactionType;
    amountFormatted: string;
    vendorName?: string;
    title: string;
  }
): string {
  const target = params.vendorName || params.title;
  if (params.type === "vendor_payment") {
    if (lang === "gu") {
      return `${target} ને ${params.amountFormatted} પેમેન્ટ કરવાની એન્ટ્રી કરું?`;
    }
    if (lang === "gujlish") {
      return `${target} ne ${params.amountFormatted} payment karvani entry karu?`;
    }
    return `Record ${params.amountFormatted} payment to ${target}?`;
  }
  if (params.type === "vendor_charge") {
    if (lang === "gu") {
      return `${target} ના ખાતામાં ${params.amountFormatted} બાકી/ખર્ચ ઉમેરું?`;
    }
    if (lang === "gujlish") {
      return `${target} na khata ma ${params.amountFormatted} baki/charge umeru?`;
    }
    return `Add ${params.amountFormatted} charge to ${target}'s ledger?`;
  }
  if (lang === "gu") {
    return `${params.amountFormatted} નો ઘર ખર્ચ (${params.title}) સેવ કરું?`;
  }
  if (lang === "gujlish") {
    return `${params.amountFormatted} no ghar kharch (${params.title}) save karu?`;
  }
  return `Save ${params.amountFormatted} household expense (${params.title})?`;
}
