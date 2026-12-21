import { STITCH_MEDIA } from "@/lib/media";
import type { DietaryPref } from "@/types/sangini";

export type MealTimeKey =
  | "breakfast"
  | "tiffin"
  | "lunch"
  | "snacks"
  | "dinner"
  | "dessert";

export type DietaryMenuMode = "fasting" | "regular";
export type FoodTypeFilter = "Veg" | "Jain" | "Swaminarayan" | "Non-Veg";

export interface ThaliSlotItem {
  role: string;
  name: string;
  youtubeQuery?: string;
}

export interface ThaliOption {
  id: string;
  name: string;
  shortName: string;
  image: string;
  meta: string;
  homeCost: number;
  orderCost: number;
  ingredients: string;
  nutrition: string;
  items: ThaliSlotItem[];
  season?: "winter" | "summer" | "monsoon" | "all";
  dietBadge: FoodTypeFilter | "Fasting";
}

export const GUJARATI_DAYS = [
  "રવિવાર",
  "સોમવાર",
  "મંગળવાર",
  "બુધવાર",
  "ગુરુવાર",
  "શુક્રવાર",
  "શનિવાર",
];

export const ENGLISH_DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export const MEAL_TIME_TABS: { key: MealTimeKey; label: string; formatHint: string }[] = [
  { key: "breakfast", label: "સવારનો નાસ્તો (Breakfast)", formatHint: "Chai/Milk + Light Nashta" },
  { key: "tiffin", label: "ટિફિન બોક્સ (Tiffin)", formatHint: "Spill-Proof Tiffin Box" },
  { key: "lunch", label: "બપોરની થાળી (Lunch Thali)", formatHint: "Complete Balanced Thali" },
  { key: "snacks", label: "સાંજની ચા-નાસ્તો (Snacks)", formatHint: "Tea-Time Snack + Chutney" },
  { key: "dinner", label: "રાતનું ભોજન (Dinner)", formatHint: "Complete Balanced Thali" },
  { key: "dessert", label: "મીઠું મોઢું (Dessert)", formatHint: "Single Sweet / Dessert Bowl" },
];

export const SEVEN_DAY_LABELS = [
  "Day 1",
  "Day 2",
  "Day 3",
  "Day 4",
  "Day 5",
  "Day 6",
  "Day 7",
];

export function getCurrentSeason(monthIndex = new Date().getMonth()): {
  key: "winter" | "summer" | "monsoon";
  label: string;
  emoji: string;
  note: string;
} {
  if (monthIndex >= 10 || monthIndex <= 1) {
    return {
      key: "winter",
      label: "Winter Special • શિયાળુ સ્પેશિયલ",
      emoji: "❄️",
      note: "Ringan no Olo, Bajra Rotla, Undhiyu & Gajar Halwa prioritized",
    };
  }
  if (monthIndex >= 2 && monthIndex <= 5) {
    return {
      key: "summer",
      label: "Summer Special • ઉનાળુ સ્પેશિયલ",
      emoji: "☀️",
      note: "Aamras, Keri nu Shaak & cooling Masala Chaas prioritized",
    };
  }
  return {
    key: "monsoon",
    label: "Monsoon Special • ચોમાસા સ્પેશિયલ",
    emoji: "🌧️",
    note: "Dal Dhokli, Masala Khichdi & hot Ginger Chai prioritized",
  };
}

export function getTithiLine(dayOffset: number, mode: DietaryMenuMode): string {
  const tithis = [
    "તિથિ: માગશર સુદ દશમ (Dashami)",
    "તિથિ: માગશર સુદ એકાદશી (Shravana Ekadashi)",
    "તિથિ: માગશર સુદ બારસ (Dwadashi)",
    "તિથિ: માગશર સુદ તેરસ (Trayodashi)",
    "તિથિ: માગશર સુદ ચૌદસ (Chaturdashi)",
    "તિથિ: માગશર પૂનમ (Purnima)",
    "તિથિ: માગશર વદ એકમ (Pratipada)",
  ];
  const idx = ((dayOffset + 1) % 7 + 7) % 7;
  const base = tithis[idx];
  return mode === "fasting"
    ? `${base} • Fasting & Light Meals Active`
    : `${base} • Seasonal Family Menu`;
}

export function resolvePrimaryFoodType(dietary: DietaryPref[]): FoodTypeFilter {
  if (dietary.includes("Non-Veg")) return "Non-Veg";
  if (dietary.includes("Jain")) return "Jain";
  if (dietary.includes("Swaminarayan")) return "Swaminarayan";
  return "Veg";
}

function makeBreakfast(
  id: string,
  item1: string,
  item2: string,
  homeCost: number,
  orderCost: number,
  dietBadge: FoodTypeFilter | "Fasting",
  ingredients: string,
  image: string
): ThaliOption {
  return {
    id,
    name: `${item1} + ${item2}`,
    shortName: item1,
    image,
    meta: "15 mins • Light Nashta",
    homeCost,
    orderCost,
    ingredients,
    nutrition: "Chai/Milk + Light Nashta Combo (No heavy Dal/Bhat/Papad)",
    dietBadge,
    items: [
      { role: "Light Nashta", name: item1, youtubeQuery: `${item1} gujarati recipe` },
      { role: "Chai / Drink", name: item2, youtubeQuery: `${item2} recipe` },
    ],
  };
}

function makeTiffin(
  id: string,
  sabzi: string,
  roti: string,
  side: string,
  homeCost: number,
  orderCost: number,
  dietBadge: FoodTypeFilter | "Fasting",
  ingredients: string,
  image: string
): ThaliOption {
  return {
    id,
    name: `${sabzi} & ${roti}`,
    shortName: sabzi,
    image,
    meta: "20 mins • Spill-Proof Box",
    homeCost,
    orderCost,
    ingredients,
    nutrition: "Travel-safe spill-proof tiffin box • Stays fresh 8 hrs",
    dietBadge,
    items: [
      { role: "Dry Sabzi", name: sabzi, youtubeQuery: `${sabzi} dry tiffin recipe` },
      { role: "Roti / Paratha", name: roti },
      { role: "Farsan / Pickle", name: side },
    ],
  };
}

function makeThali(
  id: string,
  name: string,
  sabzi: string,
  roti: string,
  dal: string,
  rice: string,
  farsan: string,
  sides: string,
  homeCost: number,
  orderCost: number,
  dietBadge: FoodTypeFilter | "Fasting",
  ingredients: string,
  image: string
): ThaliOption {
  return {
    id,
    name,
    shortName: sabzi,
    image,
    meta: "35 mins • Complete Thali",
    homeCost,
    orderCost,
    ingredients,
    nutrition: "Balanced complete family meal • Home cooked with care",
    dietBadge,
    items: [
      { role: "Main Sabzi", name: sabzi, youtubeQuery: `${sabzi} recipe` },
      { role: "Roti / Rotla", name: roti },
      { role: "Dal / Kadhi", name: dal, youtubeQuery: `${dal} recipe` },
      { role: "Rice / Khichdi", name: rice },
      { role: "Farsan / Side", name: farsan },
      { role: "Accompaniments", name: sides },
    ],
  };
}

function makeSnack(
  id: string,
  snack: string,
  chutneyOrDrink: string,
  homeCost: number,
  orderCost: number,
  dietBadge: FoodTypeFilter | "Fasting",
  ingredients: string,
  image: string
): ThaliOption {
  return {
    id,
    name: `${snack} + ${chutneyOrDrink}`,
    shortName: snack,
    image,
    meta: "15 mins • Tea-Time Snack",
    homeCost,
    orderCost,
    ingredients,
    nutrition: "Light evening tea-time snack combo",
    dietBadge,
    items: [
      { role: "Tea-Time Snack", name: snack, youtubeQuery: `${snack} gujarati recipe` },
      { role: "Chutney / Chai", name: chutneyOrDrink },
    ],
  };
}

function makeDessert(
  id: string,
  sweet: string,
  homeCost: number,
  orderCost: number,
  dietBadge: FoodTypeFilter | "Fasting",
  ingredients: string,
  image: string
): ThaliOption {
  return {
    id,
    name: sweet,
    shortName: sweet,
    image,
    meta: "15 mins • Single Dessert Bowl",
    homeCost,
    orderCost,
    ingredients,
    nutrition: "Sweet finishing bowl • Homemade & portioned",
    dietBadge,
    items: [
      { role: "Sweet Bowl", name: sweet, youtubeQuery: `${sweet} homemade recipe` },
    ],
  };
}

// ---------- 7-Day Rotating Base Pools per Food Type ----------

const VEG_BREAKFAST = [
  makeBreakfast("vb-1", "Methi Thepla", "Masala Chai", 55, 220, "Veg", "Whole wheat flour, methi, curd, ginger tea", STITCH_MEDIA.moongChilla),
  makeBreakfast("vb-2", "Kanda Poha", "Nylon Sev & Chai", 45, 190, "Veg", "Flattened rice, onion, peanuts, nylon sev, lemon", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("vb-3", "Moong Dal Chilla", "Mint Chutney & Milk", 60, 240, "Veg", "Yellow moong dal, ginger, green chilli, milk", STITCH_MEDIA.moongChilla),
  makeBreakfast("vb-4", "Upma", "Masala Chai", 50, 200, "Veg", "Suji, mustard seeds, curry leaves, veggies, chai", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("vb-5", "Aloo Paratha", "Fresh Curd", 65, 260, "Veg", "Wheat flour, boiled potato, coriander, curd", STITCH_MEDIA.moongChilla),
  makeBreakfast("vb-6", "Suji Dhokla", "Green Chutney & Chai", 55, 210, "Veg", "Semolina, curd, eno, mustard tempering, chai", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("vb-7", "Bhakhri & Ghee", "Hot Masala Milk", 50, 200, "Veg", "Coarse wheat flour, cow ghee, saffron milk", STITCH_MEDIA.moongChilla),
];

const JAIN_BREAKFAST = [
  makeBreakfast("jb-1", "Methi Thepla (No Root)", "Masala Chai", 55, 220, "Jain", "Wheat flour, methi, ajwain (No onion/garlic/potato/ginger)", STITCH_MEDIA.moongChilla),
  makeBreakfast("jb-2", "Jain Poha (Raw Banana)", "Masala Milk", 50, 200, "Jain", "Flattened rice, raw banana, peanuts (No onion/potato)", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("jb-3", "Moong Dal Chilla (Jain)", "Green Coriander Chutney", 60, 240, "Jain", "Moong dal, coriander, green chilli (No ginger/garlic)", STITCH_MEDIA.moongChilla),
  makeBreakfast("jb-4", "Jain Rava Upma", "Elaichi Chai", 50, 200, "Jain", "Suji, tomato, capsicum, cashews (No root veggies)", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("jb-5", "Paneer Paratha (Jain)", "Sweet Curd", 75, 280, "Jain", "Wheat flour, fresh paneer, cumin (No onion/garlic)", STITCH_MEDIA.moongChilla),
  makeBreakfast("jb-6", "Khaman (Jain)", "Date Chutney", 55, 210, "Jain", "Besan, lemon, green chilli (No ginger/root veg)", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("jb-7", "Bajra Dhebra (Jain)", "Hot Turmeric Milk", 55, 210, "Jain", "Bajra, methi, curd (No onion/garlic/ginger)", STITCH_MEDIA.moongChilla),
];

const SWAMI_BREAKFAST = [
  makeBreakfast("sb-1", "Methi Thepla", "Ginger Chai", 55, 220, "Swaminarayan", "Wheat flour, methi, ginger (No onion/garlic/hing)", STITCH_MEDIA.moongChilla),
  makeBreakfast("sb-2", "Batata Poha", "Masala Chai", 50, 200, "Swaminarayan", "Poha, potato, peanuts, curry leaves (No onion/garlic)", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("sb-3", "Moong Chilla", "Sweet Curd", 60, 240, "Swaminarayan", "Moong dal, ginger, coriander (No onion/garlic/hing)", STITCH_MEDIA.moongChilla),
  makeBreakfast("sb-4", "Aloo Paratha", "Fresh Dahi", 65, 260, "Swaminarayan", "Potato, ginger, green chilli (No onion/garlic)", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("sb-5", "Rava Idli", "Coconut Chutney", 60, 240, "Swaminarayan", "Suji, curd, curry leaves (No onion/garlic/hing)", STITCH_MEDIA.moongChilla),
  makeBreakfast("sb-6", "Vaghareli Khichdi", "Masala Chaas", 55, 210, "Swaminarayan", "Rice, moong dal, potato, ginger (No onion/garlic)", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("sb-7", "Ghee Bhakhri", "Masala Chai", 50, 190, "Swaminarayan", "Wheat flour, ghee, cumin tea", STITCH_MEDIA.moongChilla),
];

const NONVEG_BREAKFAST = [
  makeBreakfast("nb-1", "Omelette Toast", "Masala Chai", 75, 280, "Non-Veg", "2 eggs, whole wheat toast, pepper, coriander, chai", STITCH_MEDIA.moongChilla),
  makeBreakfast("nb-2", "Egg Bhurji", "2 Soft Pav", 85, 310, "Non-Veg", "Eggs, tomato, onion, spices, buttered pav", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("nb-3", "Boiled Eggs & Poha", "Hot Coffee", 80, 290, "Non-Veg", "Boiled eggs, light poha, filter coffee", STITCH_MEDIA.moongChilla),
  makeBreakfast("nb-4", "Egg Paratha", "Mint Curd", 85, 300, "Non-Veg", "Wheat paratha, spiced egg layer, curd", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("nb-5", "Scrambled Eggs", "Multigrain Toast", 80, 295, "Non-Veg", "Soft eggs, black pepper, herbs, toast", STITCH_MEDIA.moongChilla),
  makeBreakfast("nb-6", "Chicken Keema Toast", "Masala Chai", 110, 380, "Non-Veg", "Spiced minced chicken, toast, hot chai", STITCH_MEDIA.sabudanaKhichdi),
  makeBreakfast("nb-7", "Cheese Omelette", "Warm Milk", 85, 310, "Non-Veg", "Eggs, grated cheese, coriander, warm milk", STITCH_MEDIA.moongChilla),
];

const VEG_TIFFIN = [
  makeTiffin("vt-1", "Bhindi Masala Dry", "Methi Thepla", "Keri Aachar", 95, 340, "Veg", "Fresh bhindi, wheat thepla, mango pickle", STITCH_MEDIA.moongChilla),
  makeTiffin("vt-2", "Jeera Aloo", "Tawa Paratha", "Khaman Cubes", 90, 320, "Veg", "Baby potato, jeera, whole wheat paratha, khaman", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("vt-3", "Paneer Bhurji", "Fulka Roti (3)", "Chhundo", 125, 420, "Veg", "Fresh paneer, capsicum, fulka, sweet mango chhundo", STITCH_MEDIA.moongChilla),
  makeTiffin("vt-4", "Cluster Beans (Guvar)", "Bajra Thepla", "Roasted Papad", 95, 340, "Veg", "Guvar, ajwain, bajra thepla, papad", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("vt-5", "Cabbage Peas Dry", "Ghee Roti (3)", "Garlic Chutney", 85, 300, "Veg", "Cabbage, green peas, wheat roti, chutney", STITCH_MEDIA.moongChilla),
  makeTiffin("vt-6", "Tindora Nu Shaak", "Soft Paratha", "Lemon Pickle", 90, 315, "Veg", "Ivy gourd, sesame, paratha, pickle", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("vt-7", "Veg Pulao Dry", "Moong Pakoda", "Curd Cup", 105, 360, "Veg", "Basmati rice, peas, moong pakoda, curd", STITCH_MEDIA.moongChilla),
];

const JAIN_TIFFIN = [
  makeTiffin("jt-1", "Kela Methi Dry", "Fulka Roti (3)", "Jain Chhundo", 95, 340, "Jain", "Raw banana, methi (Strictly no potato/onion/garlic/ginger)", STITCH_MEDIA.moongChilla),
  makeTiffin("jt-2", "Jain Paneer Bhurji", "Tawa Paratha", "Sweet Pickle", 130, 430, "Jain", "Paneer, tomato, capsicum (No root veggies)", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("jt-3", "Bhindi Dry (Jain)", "Ghee Roti (3)", "Nylon Khaman", 95, 340, "Jain", "Bhindi, green chilli, coriander (No onion/garlic)", STITCH_MEDIA.moongChilla),
  makeTiffin("jt-4", "Dudhi Chana Dal Dry", "Jowar Roti", "Jain Aachar", 90, 315, "Jain", "Bottle gourd, chana dal (No root veggies)", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("jt-5", "Tindora Dry (Jain)", "Methi Thepla", "Papad Roll", 90, 320, "Jain", "Tindora, peanuts, sesame (No onion/garlic/ginger)", STITCH_MEDIA.moongChilla),
  makeTiffin("jt-6", "Moong Sprouts Dry", "Wheat Paratha", "Banana Chips", 95, 330, "Jain", "Sprouted moong, tomato, spices (No root veg)", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("jt-7", "Cabbage Capsicum Dry", "Fulka Roti (3)", "Dry Fruit Mix", 90, 320, "Jain", "Cabbage, capsicum (No onion/garlic/ginger)", STITCH_MEDIA.moongChilla),
];

const SWAMI_TIFFIN = [
  makeTiffin("st-1", "Jeera Aloo (Swami)", "Methi Thepla", "Keri Aachar", 90, 320, "Swaminarayan", "Potato, ginger, jeera (No onion/garlic/hing)", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("st-2", "Bhindi Masala", "Tawa Paratha", "Khaman", 95, 340, "Swaminarayan", "Bhindi, tomato, coriander (No onion/garlic/hing)", STITCH_MEDIA.moongChilla),
  makeTiffin("st-3", "Paneer Bhurji", "Fulka Roti (3)", "Chhundo", 125, 420, "Swaminarayan", "Paneer, ginger, capsicum (No onion/garlic)", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("st-4", "Aloo Mutter Dry", "Ghee Roti (3)", "Lemon Pickle", 90, 315, "Swaminarayan", "Potato, peas, ginger (No onion/garlic/hing)", STITCH_MEDIA.moongChilla),
  makeTiffin("st-5", "Tindora Batata Dry", "Soft Paratha", "Roasted Papad", 95, 330, "Swaminarayan", "Tindora, potato (No onion/garlic/hing)", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("st-6", "Guvar Batata Dry", "Bajra Thepla", "Mango Pickle", 90, 320, "Swaminarayan", "Guvar, potato (No onion/garlic/hing)", STITCH_MEDIA.moongChilla),
  makeTiffin("st-7", "Veg Pulao", "Khaman Cubes", "Curd Cup", 105, 360, "Swaminarayan", "Rice, peas, potato, ginger (No onion/garlic)", STITCH_MEDIA.sabudanaKhichdi),
];

const NONVEG_TIFFIN = [
  makeTiffin("nt-1", "Egg Bhurji Dry", "2 Paratha", "Green Chutney", 110, 390, "Non-Veg", "Spiced eggs, wheat paratha, mint chutney", STITCH_MEDIA.moongChilla),
  makeTiffin("nt-2", "Pepper Chicken Dry", "2 Soft Roti", "Cucumber Pickle", 155, 490, "Non-Veg", "Boneless pepper chicken, wheat roti", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("nt-3", "Egg Masala Wrap", "Wheat Roll", "Roasted Makhana", 115, 400, "Non-Veg", "Boiled egg masala in spill-proof roti wrap", STITCH_MEDIA.moongChilla),
  makeTiffin("nt-4", "Chicken Tikka Dry", "Tawa Paratha", "Onion Lemon", 160, 520, "Non-Veg", "Spiced chicken tikka cubes, paratha", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("nt-5", "Chicken Keema Dry", "Fulka Roti (3)", "Pickle", 150, 480, "Non-Veg", "Dry keema masala, wheat roti", STITCH_MEDIA.moongChilla),
  makeTiffin("nt-6", "Egg Fried Rice", "Chilli Sauce", "Boiled Egg", 120, 410, "Non-Veg", "Mild egg fried rice, spill-proof box", STITCH_MEDIA.sabudanaKhichdi),
  makeTiffin("nt-7", "Grilled Fish Fillet", "Herbed Roti", "Lemon Wedge", 170, 540, "Non-Veg", "Mild spiced fish fillet, soft roti", STITCH_MEDIA.moongChilla),
];

const VEG_LUNCH = [
  makeThali("vl-1", "Kathiyawadi Winter Thali", "Ringan no Olo", "Bajra Rotla", "Gujarati Tuvar Dal", "Jeera Bhat", "Methi Muthia", "Masala Chhas • Papad • Keri Aachar", 140, 520, "Veg", "Eggplant, bajra flour, tuvar dal, jeera rice, curd, papad", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("vl-2", "Surti Undhiyu Thali", "Surti Undhiyu", "Fulka Roti & Puri", "Vaghareli Kadhi", "Vaghareli Khichdi", "Batata Vada", "Chhas • Papad • Aachar", 165, 590, "Veg", "Surti papdi, ratalu, muthia, coconut, curd, khichdi", STITCH_MEDIA.moongChilla),
  makeThali("vl-3", "Sev Tameta Ghar Thali", "Sev Tameta Nu Shaak", "Ghee Bhakhri", "Moong Dal Fry", "Plain Steam Rice", "Kachumber Salad", "Masala Chhas • Roasted Papad • Aachar", 120, 450, "Veg", "Tomatoes, ratlami sev, wheat bhakhri, moong dal", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("vl-4", "Dal Dhokli Ghar Thali", "Bharela Bhinda", "Bajra Rotla", "Gujarati Dal Dhokli", "Steam Rice", "Khaman", "Masala Chhas • Papad • Pickle", 130, 480, "Veg", "Toor dal, wheat dhokli, bhinda, peanuts, kokum", STITCH_MEDIA.moongChilla),
  makeThali("vl-5", "Paneer Rajwadi Thali", "Paneer Butter Masala", "Fulka Roti", "Yellow Dal Tadka", "Jeera Rice", "Boondi Raita", "Chhas • Papad • Aachar", 160, 560, "Veg", "Malai paneer, tomato gravy, dal tadka, jeera rice", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("vl-6", "Bharela Ringan Thali", "Lasaniya Ringan", "Wheat Roti", "Tuvar Dal", "Masala Khichdi", "Dudhi Muthia", "Masala Chhas • Papad • Aachar", 135, 500, "Veg", "Small brinjals, garlic masala, khichdi, muthia", STITCH_MEDIA.moongChilla),
  makeThali("vl-7", "Sunday Gujarati Thali", "Keri nu Shaak / Aloo", "Ghee Fulka", "Sweet-Sour Dal", "Pulao", "Farsan Dhokla", "Chhas • Papad • Aachar • Gud", 155, 540, "Veg", "Seasonal veggies, fulka, dal, pulao, dhokla", STITCH_MEDIA.sabudanaKhichdi),
];

const JAIN_LUNCH = [
  makeThali("jl-1", "Jain Kela Methi Thali", "Kela Methi nu Shaak", "Fulka Roti", "Jain Dal Dhokli", "Jeera Rice", "Nylon Khaman", "Masala Chhas • Papad • Jain Aachar", 135, 490, "Jain", "Raw banana, methi, toor dal (NO potato/onion/garlic/ginger/carrot)", STITCH_MEDIA.moongChilla),
  makeThali("jl-2", "Jain Paneer Shahi Thali", "Jain Paneer Bhurji", "Ghee Paratha", "Jain Yellow Dal", "Steam Rice", "Dudhi Muthia", "Chhas • Papad • Sweet Pickle", 165, 560, "Jain", "Fresh paneer, tomato, capsicum (Strictly Jain — zero root veg)", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("jl-3", "Jain Bharela Bhinda Thali", "Jain Bharela Bhinda", "Bajra Rotla", "Jain Gujarati Kadhi", "Moong Khichdi", "Kela Chips", "Masala Chhas • Papad • Chhundo", 130, 470, "Jain", "Bhindi, roasted peanuts, sesame (No root veggies)", STITCH_MEDIA.moongChilla),
  makeThali("jl-4", "Jain Tindora Thali", "Jain Tindora Masala", "Fulka Roti", "Jain Moong Dal", "Veg Pulao (No Root)", "Khaman", "Chhas • Papad • Aachar", 125, 460, "Jain", "Ivy gourd, moong dal, peas (No onion/garlic/ginger)", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("jl-5", "Jain Dudhi Chana Thali", "Dudhi Chana Dal", "Wheat Roti", "Jain Kadhi", "Jeera Bhat", "Cabbage Muthia", "Chhas • Papad • Aachar", 120, 450, "Jain", "Bottle gourd, chana dal, curd (Strictly Jain)", STITCH_MEDIA.moongChilla),
  makeThali("jl-6", "Jain Guvar Dhokli Thali", "Guvar Dhokli", "Bajra Rotla", "Jain Tuvar Dal", "Khichdi", "Roasted Papad", "Chhas • Chhundo • Aachar", 125, 465, "Jain", "Cluster beans, wheat dhokli, spices (No root veg)", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("jl-7", "Jain Festive Thali", "Jain Matar Paneer", "Fulka Roti", "Jain Dal Tadka", "Cashew Pulao", "Handvo (No Root)", "Chhas • Papad • Sweet", 165, 570, "Jain", "Peas, paneer, cashews (No potato/onion/garlic/ginger)", STITCH_MEDIA.moongChilla),
];

const SWAMI_LUNCH = [
  makeThali("sl-1", "Swaminarayan Dal Dhokli Thali", "Batata Nu Shaak", "Fulka Roti", "Dal Dhokli (Swami)", "Jeera Rice", "Khaman", "Masala Chhas • Papad • Aachar", 135, 490, "Swaminarayan", "Potato, ginger, toor dal (NO onion/garlic/hing)", STITCH_MEDIA.moongChilla),
  makeThali("sl-2", "Swaminarayan Undhiyu Thali", "Swami Undhiyu", "Bajra Rotla", "Gujarati Kadhi", "Masala Khichdi", "Methi Muthia", "Chhas • Papad • Aachar", 155, 550, "Swaminarayan", "Papdi, potato, ginger, muthia (No onion/garlic/hing)", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("sl-3", "Swaminarayan Sev Tameta Thali", "Sev Tameta", "Ghee Bhakhri", "Moong Dal", "Steam Rice", "Dudhi Muthia", "Masala Chhas • Papad • Aachar", 125, 460, "Swaminarayan", "Tomatoes, sev, ginger (No onion/garlic/hing)", STITCH_MEDIA.moongChilla),
  makeThali("sl-4", "Swaminarayan Paneer Thali", "Paneer Masala (No OG)", "Fulka Roti", "Tuvar Dal", "Jeera Rice", "Boondi Raita", "Chhas • Papad • Aachar", 160, 560, "Swaminarayan", "Paneer, tomato, ginger, cashew (No onion/garlic/hing)", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("sl-5", "Swaminarayan Ringan Thali", "Ringan Batata", "Bajra Rotla", "Vaghareli Kadhi", "Khichdi", "Khaman", "Chhas • Papad • Aachar", 130, 480, "Swaminarayan", "Brinjal, potato, ginger (No onion/garlic/hing)", STITCH_MEDIA.moongChilla),
  makeThali("sl-6", "Swaminarayan Bhinda Thali", "Bharela Bhinda", "Wheat Roti", "Yellow Dal", "Masala Bhat", "Batata Vada", "Chhas • Papad • Aachar", 135, 490, "Swaminarayan", "Bhindi, peanuts, potato (No onion/garlic/hing)", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("sl-7", "Swaminarayan Sunday Thali", "Aloo Mutter", "Ghee Fulka", "Sweet-Sour Dal", "Pulao", "Handvo", "Chhas • Papad • Gud-Ghee", 150, 530, "Swaminarayan", "Potato, peas, ginger (No onion/garlic/hing)", STITCH_MEDIA.moongChilla),
];

const NONVEG_LUNCH = [
  makeThali("nl-1", "Home Chicken Curry Thali", "Chicken Curry", "Fulka Roti (3)", "Yellow Dal", "Jeera Rice", "Cucumber Salad", "Buttermilk • Papad • Pickle", 190, 620, "Non-Veg", "Chicken, tomato-onion gravy, spices, jeera rice, roti", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("nl-2", "Egg Curry Comfort Thali", "Egg Curry", "Tawa Paratha", "Moong Dal", "Steam Rice", "Onion Salad", "Chaas • Roasted Papad • Pickle", 145, 490, "Non-Veg", "Boiled eggs, rich gravy, paratha, rice", STITCH_MEDIA.moongChilla),
  makeThali("nl-3", "Fish Curry Coastal Thali", "Mild Fish Curry", "Soft Wheat Roti", "Toor Dal", "Plain Rice", "Kachumber", "Chaas • Papad • Lemon", 210, 660, "Non-Veg", "Fresh fish, coconut masala, rice, roti", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("nl-4", "Chicken Keema Thali", "Chicken Keema", "Ghee Roti (3)", "Dal Tadka", "Jeera Bhat", "Boondi Raita", "Buttermilk • Papad • Aachar", 195, 640, "Non-Veg", "Minced chicken, peas, spices, roti, rice", STITCH_MEDIA.moongChilla),
  makeThali("nl-5", "Egg Biryani Combo Thali", "Egg Dum Biryani", "Mirchi Salan", "Curd Raita", "Jeera Rice Side", "Boiled Egg", "Chaas • Papad • Pickle", 160, 520, "Non-Veg", "Basmati rice, boiled eggs, biryani masala, raita", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("nl-6", "Homestyle Mutton Thali", "Mutton Curry", "Bajra Rotla / Roti", "Light Dal", "Steam Rice", "Onion Lemon", "Chaas • Papad • Pickle", 260, 790, "Non-Veg", "Slow-cooked mutton, traditional spices, rice", STITCH_MEDIA.moongChilla),
  makeThali("nl-7", "Grilled Chicken Thali", "Herbed Chicken", "Wheat Roti", "Light Dal", "Veg Pulao", "Garden Salad", "Chaas • Papad • Chutney", 195, 620, "Non-Veg", "Marinated chicken, herbs, pulao, salad", STITCH_MEDIA.sabudanaKhichdi),
];

const VEG_SNACKS = [
  makeSnack("vs-1", "Steamed Khaman", "Green Chutney", 50, 180, "Veg", "Besan, mustard, green chutney", STITCH_MEDIA.moongChilla),
  makeSnack("vs-2", "Lauki Handvo", "Masala Chai", 60, 210, "Veg", "Rice-dal batter, grated lauki, chai", STITCH_MEDIA.sabudanaKhichdi),
  makeSnack("vs-3", "Methi Gota", "Kadhi Chutney", 55, 195, "Veg", "Besan, fresh methi, chutney", STITCH_MEDIA.moongChilla),
  makeSnack("vs-4", "Kutchi Dabeli", "Date Tamarind Chutney", 65, 220, "Veg", "Pav, potato, dabeli masala, sev", STITCH_MEDIA.sabudanaKhichdi),
  makeSnack("vs-5", "Sev Mamra", "Hot Adrak Chai", 35, 140, "Veg", "Puffed rice, nylon sev, ginger chai", STITCH_MEDIA.moongChilla),
  makeSnack("vs-6", "Roasted Makhana", "Masala Chai", 45, 160, "Veg", "Foxnuts, ghee, black pepper, chai", STITCH_MEDIA.sabudanaKhichdi),
  makeSnack("vs-7", "Khakhra Churi", "Garlic Chutney", 40, 150, "Veg", "Methi khakhra, ghee, chutney", STITCH_MEDIA.moongChilla),
];

const JAIN_SNACKS = [
  makeSnack("js-1", "Steamed Khaman (Jain)", "Coriander Chutney", 50, 180, "Jain", "Besan, green chilli (No ginger/root veg)", STITCH_MEDIA.moongChilla),
  makeSnack("js-2", "Jain Dudhi Handvo", "Mint Chutney", 60, 210, "Jain", "Rice-dal, dudhi (No root veg)", STITCH_MEDIA.sabudanaKhichdi),
  makeSnack("js-3", "Roasted Makhana", "Elaichi Chai", 45, 160, "Jain", "Foxnuts, ghee, rock salt, chai", STITCH_MEDIA.moongChilla),
  makeSnack("js-4", "Kela Chips", "Sweet Curd Dip", 45, 160, "Jain", "Raw banana crisps, curd", STITCH_MEDIA.sabudanaKhichdi),
  makeSnack("js-5", "Sev Mamra (Jain)", "Masala Chai", 35, 140, "Jain", "Puffed rice, sev (No garlic/onion)", STITCH_MEDIA.moongChilla),
  makeSnack("js-6", "Moong Dal Dhokla", "Date Chutney", 55, 190, "Jain", "Yellow moong dal, date chutney", STITCH_MEDIA.sabudanaKhichdi),
  makeSnack("js-7", "Plain Khakhra", "Masala Milk", 40, 150, "Jain", "Roasted wheat khakhra, warm milk", STITCH_MEDIA.moongChilla),
];

const NONVEG_SNACKS = [
  makeSnack("ns-1", "Egg Puff", "Masala Chai", 65, 220, "Non-Veg", "Spiced boiled egg puff, hot chai", STITCH_MEDIA.moongChilla),
  makeSnack("ns-2", "Chicken Sandwich", "Green Chutney", 85, 280, "Non-Veg", "Shredded chicken, toast, chutney", STITCH_MEDIA.sabudanaKhichdi),
  makeSnack("ns-3", "Masala Boiled Eggs", "Black Coffee", 60, 210, "Non-Veg", "2 eggs, chaat masala, coffee", STITCH_MEDIA.moongChilla),
  makeSnack("ns-4", "Mini Omelette Roll", "Tomato Chutney", 70, 240, "Non-Veg", "Soft omelette wrap, chutney", STITCH_MEDIA.sabudanaKhichdi),
  makeSnack("ns-5", "Chicken Cutlet", "Mint Chutney", 95, 310, "Non-Veg", "Pan-seared chicken cutlet, chutney", STITCH_MEDIA.moongChilla),
  makeSnack("ns-6", "Egg Pakoda", "Green Chutney", 70, 240, "Non-Veg", "Gram flour coated boiled eggs", STITCH_MEDIA.sabudanaKhichdi),
  makeSnack("ns-7", "Egg Toast", "Masala Chai", 65, 220, "Non-Veg", "Pan-toasted egg bread, hot chai", STITCH_MEDIA.moongChilla),
];

const VEG_DESSERT = [
  makeDessert("vd-1", "Gajar Halwa Bowl", 85, 280, "Veg", "Red carrots, full-cream milk, ghee, dry fruits", STITCH_MEDIA.sabudanaKhichdi),
  makeDessert("vd-2", "Kesar Pista Shrikhand", 75, 240, "Veg", "Hung curd, saffron, cardamom, pistachio", STITCH_MEDIA.moongChilla),
  makeDessert("vd-3", "Warm Gud-Ghee", 25, 90, "Veg", "Pure jaggery & warm cow ghee", STITCH_MEDIA.sabudanaKhichdi),
  makeDessert("vd-4", "Dudhi Halwa Bowl", 70, 240, "Veg", "Grated bottle gourd, milk, ghee, almonds", STITCH_MEDIA.moongChilla),
  makeDessert("vd-5", "Makhana Kheer", 65, 220, "Veg", "Foxnuts, milk, saffron, chironji", STITCH_MEDIA.sabudanaKhichdi),
  makeDessert("vd-6", "Mohanthal Piece", 70, 230, "Veg", "Roasted besan, ghee, sugar syrup, elaichi", STITCH_MEDIA.moongChilla),
  makeDessert("vd-7", "Sukhdi (Gol Papdi)", 45, 160, "Veg", "Wheat flour, jaggery, pure ghee", STITCH_MEDIA.sabudanaKhichdi),
];

const JAIN_DESSERT = [
  makeDessert("jd-1", "Dudhi Halwa Bowl (Jain)", 70, 240, "Jain", "Bottle gourd, milk, ghee (No carrot/root veg)", STITCH_MEDIA.moongChilla),
  makeDessert("jd-2", "Kesar Pista Shrikhand", 75, 240, "Jain", "Hung curd, saffron, pistachio", STITCH_MEDIA.sabudanaKhichdi),
  makeDessert("jd-3", "Makhana Kheer", 65, 220, "Jain", "Foxnuts, milk, saffron, almonds", STITCH_MEDIA.moongChilla),
  makeDessert("jd-4", "Sukhdi (Gol Papdi)", 45, 160, "Jain", "Wheat flour, jaggery, cow ghee", STITCH_MEDIA.sabudanaKhichdi),
  makeDessert("jd-5", "Warm Gud-Ghee", 25, 90, "Jain", "Organic jaggery & warm cow ghee", STITCH_MEDIA.moongChilla),
  makeDessert("jd-6", "Mohanthal", 70, 230, "Jain", "Besan, ghee, elaichi", STITCH_MEDIA.sabudanaKhichdi),
  makeDessert("jd-7", "Doodh Pak Bowl", 75, 250, "Jain", "Simmered saffron milk, rice, nuts", STITCH_MEDIA.moongChilla),
];

export const FASTING_LUNCH_MENUS: ThaliOption[] = [
  makeThali("fl-1", "Ekadashi Farali Thali", "Farali Batata Nu Shaak", "Rajgira Thepla", "Rajgira Kadhi", "Sabudana Khichdi", "Farali Pattice", "Sweet Curd • Dryfruit Shrikhand", 125, 480, "Fasting", "Sabudana, rajgira, peanuts, sendha namak, curd", STITCH_MEDIA.moongChilla),
  makeThali("fl-2", "Sabudana & Singhara Thali", "Farali Sukhi Bhaji", "Singhara Puri", "Peanut Curd Raita", "Sama Moraiya Pulao", "Sabudana Vada", "Banana Chips • Sendha Salt", 115, 450, "Fasting", "Singhara atta, sabudana, peanuts, rock salt", STITCH_MEDIA.sabudanaKhichdi),
  makeThali("fl-3", "Makhana Paneer & Sama Thali", "Farali Paneer Masala", "Sama & Rajgira Bhakri", "Farali Dahi Kadhi", "Sama Khichdi", "Roasted Makhana", "Kesar Makhana Kheer • Cucumber", 150, 540, "Fasting", "Fresh paneer, makhana, sama rice, rajgira", STITCH_MEDIA.moongChilla),
];

function rotateThree(pool: ThaliOption[], dayIndex: number): ThaliOption[] {
  const len = pool.length;
  const i0 = ((dayIndex % len) + len) % len;
  const i1 = (i0 + 1) % len;
  const i2 = (i0 + 2) % len;
  return [pool[i0], pool[i1], pool[i2]];
}

/**
 * Get 3 non-repeating meal options for the requested day (0–6), meal slot, food type, and fasting mode.
 * Strictly enforces:
 *  - Breakfast = Chai/Milk + Light Nashta (2 items)
 *  - Tiffin = Spill-Proof Box (3 items)
 *  - Lunch/Dinner = Complete Balanced Thali (6 items)
 *  - Snacks = Tea-Time Snack + Chutney (2 items)
 *  - Dessert = Single Sweet Bowl (1 item)
 */
export function getRasoiPicks(params: {
  mealTime: MealTimeKey;
  dayIndex: number; // 0..6 (Day 1..Day 7)
  foodType: FoodTypeFilter;
  dietaryMode: DietaryMenuMode;
}): ThaliOption[] {
  const { mealTime, dayIndex, foodType, dietaryMode } = params;

  if (mealTime === "lunch" && dietaryMode === "fasting") {
    return rotateThree(FASTING_LUNCH_MENUS, dayIndex);
  }

  switch (mealTime) {
    case "breakfast": {
      const pool =
        foodType === "Jain"
          ? JAIN_BREAKFAST
          : foodType === "Swaminarayan"
          ? SWAMI_BREAKFAST
          : foodType === "Non-Veg"
          ? NONVEG_BREAKFAST
          : VEG_BREAKFAST;
      return rotateThree(pool, dayIndex);
    }
    case "tiffin": {
      const pool =
        foodType === "Jain"
          ? JAIN_TIFFIN
          : foodType === "Swaminarayan"
          ? SWAMI_TIFFIN
          : foodType === "Non-Veg"
          ? NONVEG_TIFFIN
          : VEG_TIFFIN;
      return rotateThree(pool, dayIndex);
    }
    case "snacks": {
      const pool =
        foodType === "Jain" || foodType === "Swaminarayan"
          ? JAIN_SNACKS
          : foodType === "Non-Veg"
          ? NONVEG_SNACKS
          : VEG_SNACKS;
      return rotateThree(pool, dayIndex);
    }
    case "dessert": {
      const pool =
        foodType === "Jain" || foodType === "Swaminarayan"
          ? JAIN_DESSERT
          : VEG_DESSERT;
      return rotateThree(pool, dayIndex);
    }
    case "dinner": {
      // Offset dinner by +3 days so lunch & dinner NEVER repeat on the same day!
      const pool =
        foodType === "Jain"
          ? JAIN_LUNCH
          : foodType === "Swaminarayan"
          ? SWAMI_LUNCH
          : foodType === "Non-Veg"
          ? NONVEG_LUNCH
          : VEG_LUNCH;
      return rotateThree(pool, dayIndex + 3);
    }
    case "lunch":
    default: {
      const pool =
        foodType === "Jain"
          ? JAIN_LUNCH
          : foodType === "Swaminarayan"
          ? SWAMI_LUNCH
          : foodType === "Non-Veg"
          ? NONVEG_LUNCH
          : VEG_LUNCH;
      return rotateThree(pool, dayIndex);
    }
  }
}

/** Timely meal-picker alert helper for live clock + demo preview */
export function getTimelyMealAlert(hour: number, minute = 0): {
  slot: "breakfast" | "lunch" | "snacks" | "dinner";
  title: string;
  message: string;
  targetMeal: MealTimeKey;
} {
  const mins = hour * 60 + minute;
  if (mins >= 360 && mins <= 630) {
    // 6:00 AM – 10:30 AM
    return {
      slot: "breakfast",
      title: "Morning Rasoi Alert",
      message: "સુપ્રભાત! સવારના નાસ્તા અને ટિફિન માટે ૩ આઈડિયા તૈયાર છે — શું બનાવવું છે?",
      targetMeal: "breakfast",
    };
  }
  if (mins >= 631 && mins <= 930) {
    // 10:31 AM – 3:30 PM
    return {
      slot: "lunch",
      title: "Lunch Time Alert",
      message: "બપોરની થાળીનો સમય થઈ ગયો છે! આજની ૩ થાળીમાંથી પસંદ કરો",
      targetMeal: "lunch",
    };
  }
  if (mins >= 931 && mins <= 1110) {
    // 3:31 PM – 6:30 PM
    return {
      slot: "snacks",
      title: "Evening Chai Alert",
      message: "સાંજની ગરમાગરમ ચા સાથે હળવો નાસ્તો પસંદ કરો ☕",
      targetMeal: "snacks",
    };
  }
  // 6:31 PM – 10:30 PM (and late night preview)
  return {
    slot: "dinner",
    title: "Dinner Time Alert",
    message: "રાતના હળવા ભોજન માટે ૩ ઓપ્શન તૈયાર છે 🍽️",
    targetMeal: "dinner",
  };
}
