export type LanguageCode = "gu" | "gujlish" | "hi" | "hinglish" | "mr" | "ta" | "en";

export type ToneMode = "saheli" | "didi";

export type ExpenseCategory = "Milk" | "Kirana" | "Maid" | "Veggies" | "Bills" | "Other";

/** Explicit financial transaction type for Ghar Hisab & vendor ledgers. */
export type TransactionType =
  | "expense" // Unassociated or direct household expense (counts toward monthly spending)
  | "vendor_charge" // Charge/purchase billed to a vendor (increases payable AND counts toward monthly spending)
  | "vendor_payment" // Payment made against a vendor's balance (decreases payable; does NOT double-count as monthly spending)
  | "adjustment"; // Explicit balance adjustment with mandatory reason

export type AdjustmentDirection = "increase" | "decrease";

export type DietaryPref = "Veg" | "Jain" | "Swaminarayan" | "Non-Veg" | "Vaishnav";

export type HunarTab = "kala" | "gyan" | "kamai";

export type FamilyRelation = "self" | "spouse" | "child" | "elder";

export type FamilyGender = "Female" | "Male" | "Other";

export type AttendanceStatus = "present" | "half_day" | "absent";

export type StaffCategory =
  | "કામવાળા"
  | "રસોઈયા"
  | "ડ્રાઈવર"
  | "ગાડી સફાઈ"
  | "માળી"
  | "આયા / બેબી કેર"
  | "અન્ય";

export type SalaryFrequency = "monthly" | "daily" | "other";

export interface StaffMember {
  id: string;
  name: string;
  category: StaffCategory;
  phone?: string;
  salaryAmount: number;
  salaryFrequency: SalaryFrequency;
  joiningDate?: string; // YYYY-MM-DD
  active: boolean;
  createdAt: string; // ISO
  deletedAt?: string; // ISO if soft-removed while retaining history
}

export interface FamilyMember {
  id: string;
  name: string;
  relation: FamilyRelation;
  gender?: FamilyGender;
  birthDate?: string;
  contactNumber?: string;
  favoriteDishes: string;
  dislikedVeggies: string;
  favoriteSweet?: string;
  favoriteColor?: string;
  favoriteGame?: string;
  favoriteBooks?: string;
  favoriteSong?: string;
  favoriteMovie?: string;
  favoritePlace?: string;
  favoriteActivity?: string;
  specialTalent?: string;
  favoriteBrandOrRest?: string;
}

export interface WellnessCycle {
  lastPeriodStart: string; // YYYY-MM-DD
  avgCycleLength: number; // default 28
  avgPeriodDays: number; // default 5
}

export interface HunarOrder {
  id: string;
  storyTitle: string;
  buyerName: string;
  buyerPhone: string;
  quantity: number;
  totalAmount: number;
  paymentStatus: "unpaid" | "paid";
  deliveryDate: string; // YYYY-MM-DD
  upiId?: string;
}

export interface MaidAttendanceLog {
  id: string;
  staffId?: string; // links to StaffMember.id (optional for legacy records)
  maidName: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  note?: string;
}

export interface UserProfile {
  name: string;
  city: string;
  language: LanguageCode;
  tone: ToneMode;
  familySize: number;
  dietary: DietaryPref[];
  onboarded: boolean;
  pinEnabled: boolean;
  pinCode: string; // 4-digit string
  autoSpeak: boolean;
  voiceRate?: number;
  preferredVoiceName?: string;
  wellnessMode: boolean;
}

export interface ExpenseEntry {
  id: string;
  type?: TransactionType; // defaults safely: vendor_charge if vendor linked, else expense
  title: string;
  amount: number; // INR rupees (kept in sync with amountPaise for backward compat)
  amountPaise?: number; // exact integer paise (prevents floating-point rounding bugs)
  category: ExpenseCategory;
  vendorId?: string; // stable VendorContact.id reference (optional)
  vendorName?: string; // historical snapshot preserved even after vendor archive
  adjustmentDirection?: AdjustmentDirection; // required when type === "adjustment"
  adjustmentReason?: string; // required when type === "adjustment"
  clientRequestId?: string; // idempotency key preventing duplicate saves
  date: string; // ISO string
  source: "voice" | "manual" | "chip";
  note?: string;
}

/**
 * Pure vendor / service-provider ledger contact.
 * No group or category is required.
 */
export interface VendorContact {
  id: string;
  name: string; // mandatory
  phone?: string; // optional (10-digit or E.164 digits)
  note?: string; // optional
  upiId?: string; // optional, explicitly saved & validated vendor UPI ID
  archived?: boolean;
  archivedAt?: string; // ISO
  createdAt?: string; // ISO
}

export interface RecipeItem {
  id: string;
  name: string;
  guName?: string;
  homeCost: number;
  orderCost: number;
  prepMinutes: number;
  dietary: DietaryPref[];
  isComfort?: boolean;
  isTithi?: boolean;
  tithiTag?: string;
  youtubeQuery: string;
  ingredients: string[];
  tag: string;
  emoji: string;
}

export interface HunarPrivacy {
  showName: boolean;
  showCity: boolean;
  showContact: boolean;
  allowComments: boolean;
}

export interface HunarPost {
  id: string;
  tab: HunarTab;
  title: string;
  description: string;
  authorName: string;
  city: string;
  price?: number;
  upiId?: string;
  imageDataUrl: string;
  mediaType?: "image" | "video";
  privacy?: HunarPrivacy;
  createdAt: string; // ISO string
  expiresAt: string; // ISO string (+24h)
  likes: number;
  whatsappPhone?: string;
}

export type MealSlotKey =
  | "breakfast"
  | "tiffin"
  | "lunch"
  | "snacks"
  | "dinner"
  | "dessert";

export interface MealReminderSetting {
  enabled: boolean;
  time: string; // "HH:MM" 24-hour format
}

export type MealRemindersMap = Record<MealSlotKey, MealReminderSetting>;

export interface ExpenseConfirmPayload {
  clientRequestId: string;
  step:
    | "confirm"
    | "clarify_type"
    | "choose_vendor"
    | "offer_add_vendor"
    | "done"
    | "cancelled";
  type: TransactionType;
  ambiguousType?: boolean;
  amountPaise: number;
  title: string;
  dateIso: string; // YYYY-MM-DD
  vendorId?: string;
  vendorName?: string;
  vendorQuery?: string;
  candidateVendors?: { id: string; name: string }[];
  adjustmentDirection?: AdjustmentDirection;
  adjustmentReason?: string;
  source: "voice" | "manual" | "chip";
  savedEntryId?: string;
  resolved?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: "user" | "sangini";
  kind:
    | "text"
    | "tithi"
    | "dishes"
    | "receipt"
    | "note"
    | "fallback"
    | "meal_alert"
    | "voice_helper"
    | "vendor_pick"
    | "expense_confirm"
    | "meal_reminder_card"
    | "organizer_result"
    | "memory_question"
    | "memory_confirm"
    | "meal_checkin"
    | "meal_reason"
    | "staff_prompt";
  text: string;
  timestamp: string;
  expenseId?: string;
  noteTag?: string;
  pendingExpense?: {
    title: string;
    amount: number;
    source: "voice" | "manual" | "chip";
  };
  expenseConfirm?: ExpenseConfirmPayload;
  mealReminder?: {
    mealTime: MealSlotKey;
    forTomorrow: boolean;
    dayIndex: number;
  };
  organizerResult?: {
    detectedSpace: string;
    beforeThumb: string;
    afterThumb: string;
    steps: string[];
    coinsEarned: number;
    isRealAi: boolean;
  };
  memoryQuestion?: {
    memberId: string;
    memberName: string;
    relationLabel: string;
    fieldKey: keyof FamilyMember;
    fieldLabel: string;
    privacyNote: string;
    benefitNote: string;
    dismissed?: boolean;
  };
  memoryConfirm?: {
    memberId: string;
    memberName: string;
    relationLabel: string;
    fieldKey: keyof FamilyMember;
    fieldLabel: string;
    value: string;
    resolved?: boolean;
  };
  mealCheckIn?: {
    mealTime: MealSlotKey;
    suggestedDishes: string[];
    resolved?: boolean;
    chosenDish?: string;
  };
  mealReason?: {
    mealTime: MealSlotKey;
    chosenDish: string;
    skippedDishes: string[];
    resolved?: boolean;
  };
  staffPrompt?: {
    step:
      | "confirm_existing"
      | "choose_existing"
      | "confirm_reactivate"
      | "choose_inactive"
      | "ask_add_new"
      | "ask_category"
      | "confirm_new"
      | "partial_retry"
      | "done";
    status: AttendanceStatus;
    date: string; // YYYY-MM-DD
    queryName?: string;
    category?: StaffCategory;
    selectedStaffId?: string;
    selectedStaffName?: string;
    candidateStaff?: {
      id: string;
      name: string;
      category: StaffCategory;
      active?: boolean;
    }[];
    resolved?: boolean;
    errorNote?: string;
  };
}

export interface MealHistoryEntry {
  id: string;
  date: string; // YYYY-MM-DD
  mealTime: MealSlotKey;
  dishName: string;
  skippedDishes?: string[];
  reason?: string;
}

export interface PendingMealCheckIn {
  id: string;
  mealTime: MealSlotKey;
  dueAt: number; // epoch ms
  suggestedDishes: string[];
}

export interface RewardState {
  coins: number;
  streakDays: number;
  restDayShields: number;
  unlockedBadges: string[];
  redeemedIds: string[];
  restBonusClaimedToday: boolean;
}

export interface GuidanceState {
  onboardingStep?: "welcome" | "ai_intro" | "done";
  tourCompleted: boolean;
  tourSkipped: boolean;
  tourStep: number;
  seenSections: Partial<Record<"home" | "rasoi" | "hisab" | "earning" | "profile", boolean>>;
  dismissedTips: string[];
}

export interface SanginiStoreState {
  isDemoMode?: boolean;
  guidance?: GuidanceState;
  profile: UserProfile;
  mealReminders: MealRemindersMap;
  lastPostedReminderKeys: Record<string, string>;
  familyMembers: FamilyMember[];
  wellnessCycle: WellnessCycle;
  homeStaff?: StaffMember[];
  maidAttendance: MaidAttendanceLog[];
  expenses: ExpenseEntry[];
  vendors: VendorContact[];
  hunarPosts: HunarPost[];
  hunarOrders: HunarOrder[];
  chat: ChatMessage[];
  rewards: RewardState;
  savedFromHomeCooking: number;
  lastProfileQuestionDate?: string;
  mealHistory?: MealHistoryEntry[];
  pendingMealCheckIns?: PendingMealCheckIn[];
  lastUpdated: string;
}
