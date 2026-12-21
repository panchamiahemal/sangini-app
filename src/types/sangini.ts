export type LanguageCode = "gu" | "gujlish" | "hi" | "hinglish" | "mr" | "ta" | "en";

export type ToneMode = "saheli" | "didi";

export type ExpenseCategory = "Milk" | "Kirana" | "Maid" | "Veggies" | "Bills" | "Other";

export type DietaryPref = "Veg" | "Jain" | "Swaminarayan" | "Non-Veg" | "Vaishnav";

export type HunarTab = "kala" | "gyan" | "kamai";

export type FamilyRelation = "self" | "spouse" | "child" | "elder";

export type AttendanceStatus = "present" | "half_day" | "absent";

export interface FamilyMember {
  id: string;
  name: string;
  relation: FamilyRelation;
  birthDate?: string;
  favoriteDishes: string;
  dislikedVeggies: string;
  favoriteSweet?: string;
  favoriteColor?: string;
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
  maidName: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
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
  title: string;
  amount: number;
  category: ExpenseCategory;
  vendorName?: string;
  date: string; // ISO string
  source: "voice" | "manual" | "chip";
  note?: string;
}

export interface VendorContact {
  id: string;
  name: string;
  role: string;
  phone: string;
  category:
    | "Milk"
    | "Maid"
    | "Kirana"
    | "Laundry"
    | "Plumber"
    | "Tailor"
    | "Parlor"
    | "Electrician";
  quickMessage: string;
  emoji: string;
  statusNote: string;
  reminderIntervalDays?: number;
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
    | "vendor_pick";
  text: string;
  timestamp: string;
  expenseId?: string;
  noteTag?: string;
  pendingExpense?: {
    title: string;
    amount: number;
    source: "voice" | "manual" | "chip";
  };
}

export interface RewardState {
  coins: number;
  streakDays: number;
  restDayShields: number;
  unlockedBadges: string[];
  redeemedIds: string[];
  restBonusClaimedToday: boolean;
}

export interface SanginiStoreState {
  profile: UserProfile;
  familyMembers: FamilyMember[];
  wellnessCycle: WellnessCycle;
  maidAttendance: MaidAttendanceLog[];
  expenses: ExpenseEntry[];
  vendors: VendorContact[];
  hunarPosts: HunarPost[];
  hunarOrders: HunarOrder[];
  chat: ChatMessage[];
  rewards: RewardState;
  savedFromHomeCooking: number;
  lastUpdated: string;
}
