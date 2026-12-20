import { STITCH_MEDIA } from "@/lib/media";

export type MealTimeKey =
  | "breakfast"
  | "tiffin"
  | "lunch"
  | "snacks"
  | "dinner"
  | "dessert";

export type DietaryMenuMode = "fasting" | "regular";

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

export const MEAL_TIME_TABS: { key: MealTimeKey; label: string }[] = [
  { key: "breakfast", label: "સવારનો નાસ્તો (Breakfast)" },
  { key: "tiffin", label: "ટિફિન બોક્સ (Tiffin)" },
  { key: "lunch", label: "બપોરની થાળી (Lunch Thali)" },
  { key: "snacks", label: "સાંજની ચા-નાસ્તો (Snacks)" },
  { key: "dinner", label: "રાતનું ભોજન (Dinner)" },
  { key: "dessert", label: "મીઠું મોઢું (Dessert)" },
];

export function getTithiLine(dayOffset: number, mode: DietaryMenuMode): string {
  if (dayOffset === -1) {
    return "તિથિ: માગશર સુદ દશમ (Dashami) • Regular Home Meals";
  }
  if (dayOffset === 1) {
    return "તિથિ: માગશર સુદ બારસ (Dwadashi) • Parana & Festive Thali";
  }
  return mode === "fasting"
    ? "તિથિ: માગશર સુદ એકાદશી (Shravana Ekadashi) • Fasting & Light Meals Active"
    : "તિથિ: માગશર સુદ એકાદશી (Shravana Ekadashi) • Regular Family Menu";
}

export const MEAL_MENUS: Record<MealTimeKey, ThaliOption[]> = {
  breakfast: [
    {
      id: "bf-khaman",
      name: "Khaman & Masala Chai Thali",
      shortName: "Khaman Plate",
      image: STITCH_MEDIA.moongChilla,
      meta: "15 mins • 4 servings",
      homeCost: 70,
      orderCost: 260,
      ingredients:
        "Besan, eno, mustard seeds, curry leaves, green chutney, papaya sambharo, ginger tea.",
      nutrition: "Steamed & light • Probiotic batter • Morning energy",
      items: [
        { role: "Main Sabzi / Hero", name: "Nylon Khaman", youtubeQuery: "gujarati nylon khaman recipe" },
        { role: "Roti / Bread", name: "Methi Thepla" },
        { role: "Dal / Kadhi", name: "Besan Kadhi", youtubeQuery: "gujarati khaman kadhi recipe" },
        { role: "Rice / Khichdi", name: "Batata Poha" },
        { role: "Farsan / Side", name: "Papaya Sambharo" },
        { role: "Table Accompaniments", name: "Masala Chai • Fried Mirchi" },
      ],
    },
    {
      id: "bf-sabudana",
      name: "Ekadashi Sabudana Breakfast",
      shortName: "Sabudana Meal",
      image: STITCH_MEDIA.sabudanaKhichdi,
      meta: "20 mins • 4 servings",
      homeCost: 85,
      orderCost: 320,
      ingredients:
        "Soaked sabudana, roasted peanuts, potato, sendha namak, fresh curd, rajgira.",
      nutrition: "Fasting safe • High energy • Gluten-free",
      items: [
        { role: "Main Sabzi / Hero", name: "Sabudana Khichdi", youtubeQuery: "gujarati sabudana khichdi recipe" },
        { role: "Roti / Bread", name: "Rajgira Puri" },
        { role: "Dal / Kadhi", name: "Sweet Curd Bowl", youtubeQuery: "farali dahi raita recipe" },
        { role: "Rice / Khichdi", name: "Farali Chevdo" },
        { role: "Farsan / Side", name: "Sabudana Vada" },
        { role: "Table Accompaniments", name: "Green Chutney • Banana" },
      ],
    },
    {
      id: "bf-chilla",
      name: "Moong Chilla & Poha Combo",
      shortName: "Moong Chilla",
      image: STITCH_MEDIA.moongChilla,
      meta: "15 mins • 4 servings",
      homeCost: 65,
      orderCost: 280,
      ingredients:
        "Yellow moong dal, paneer, coriander-mint chutney, flattened rice, peanuts.",
      nutrition: "Protein-rich • Light on stomach • Quick prep",
      items: [
        { role: "Main Sabzi / Hero", name: "Paneer Moong Chilla", youtubeQuery: "moong dal chilla recipe" },
        { role: "Roti / Bread", name: "Jowar Bhakri" },
        { role: "Dal / Kadhi", name: "Mint Coriander Dip", youtubeQuery: "green mint coriander chutney recipe" },
        { role: "Rice / Khichdi", name: "Kanda Batata Poha" },
        { role: "Farsan / Side", name: "Sprouts Salad" },
        { role: "Table Accompaniments", name: "Elaichi Chai • Dates" },
      ],
    },
  ],
  tiffin: [
    {
      id: "tf-thepla",
      name: "Office Thepla & Sukhi Bhaji",
      shortName: "Thepla Tiffin",
      image: STITCH_MEDIA.moongChilla,
      meta: "25 mins • 4 boxes",
      homeCost: 110,
      orderCost: 390,
      ingredients:
        "Whole wheat flour, fresh methi, baby potatoes, jeera, curd, mango chhundo.",
      nutrition: "Travel-friendly • Non-messy • Stays fresh 8 hrs",
      items: [
        { role: "Main Sabzi", name: "Jeera Aloo Bhaji", youtubeQuery: "dry jeera aloo tiffin recipe" },
        { role: "Roti / Bread", name: "Methi Thepla (4)" },
        { role: "Dal / Kadhi", name: "Dry Moong Masala", youtubeQuery: "gujarati dry moong recipe" },
        { role: "Rice / Khichdi", name: "Veg Masala Pulao" },
        { role: "Farsan / Side", name: "Khaman Cubes" },
        { role: "Table Accompaniments", name: "Chhundo • Curd • Mukhwas" },
      ],
    },
    {
      id: "tf-paneer",
      name: "School Kids Paneer Roll Box",
      shortName: "Paneer Tiffin",
      image: STITCH_MEDIA.sabudanaKhichdi,
      meta: "20 mins • 4 boxes",
      homeCost: 130,
      orderCost: 440,
      ingredients:
        "Malai paneer, capsicum, fulka wraps, tomato ketchup, roasted makhana.",
      nutrition: "High calcium • Kid-approved • Zero spill",
      items: [
        { role: "Main Sabzi", name: "Paneer Bhurji", youtubeQuery: "kids paneer bhurji tiffin recipe" },
        { role: "Roti / Bread", name: "Ghee Fulka Wrap" },
        { role: "Dal / Kadhi", name: "Mint Mayo Dip", youtubeQuery: "mint curd dip recipe" },
        { role: "Rice / Khichdi", name: "Corn Jeera Rice" },
        { role: "Farsan / Side", name: "Roasted Makhana" },
        { role: "Table Accompaniments", name: "Apple Slices • Dry Fruits" },
      ],
    },
    {
      id: "tf-farali",
      name: "Light Farali Tiffin Box",
      shortName: "Farali Tiffin",
      image: STITCH_MEDIA.sabudanaKhichdi,
      meta: "20 mins • 4 boxes",
      homeCost: 95,
      orderCost: 360,
      ingredients:
        "Sabudana, roasted peanuts, singhara flour, sweet potato, curd.",
      nutrition: "Fasting safe • Balanced energy • Easy pack",
      items: [
        { role: "Main Sabzi", name: "Farali Aloo Sukhi", youtubeQuery: "farali batata sukhi bhaji recipe" },
        { role: "Roti / Bread", name: "Singhara Puri" },
        { role: "Dal / Kadhi", name: "Peanut Curd Raita", youtubeQuery: "farali peanut curd raita recipe" },
        { role: "Rice / Khichdi", name: "Sabudana Khichdi" },
        { role: "Farsan / Side", name: "Farali Banana Chips" },
        { role: "Table Accompaniments", name: "Aamras • Rock Salt" },
      ],
    },
  ],
  lunch: [
    {
      id: "ln-kathiyawadi",
      name: "Kathiyawadi Ghar Thali",
      shortName: "Kathiyawadi",
      image: STITCH_MEDIA.sabudanaKhichdi,
      meta: "35 mins • 4 servings",
      homeCost: 140,
      orderCost: 520,
      ingredients:
        "Ringan, garlic-chilli masala, bajra flour, tuvar dal, jeera rice, curd for chhas, roasted papad.",
      nutrition: "Balanced Thali • Homemade ghee • Family of 4",
      items: [
        { role: "Main Sabzi", name: "Lasaniya Ringan", youtubeQuery: "kathiyawadi lasaniya ringan recipe" },
        { role: "Roti / Bread", name: "Bajra Rotla" },
        { role: "Dal / Kadhi", name: "Gujarati Tuvar Dal", youtubeQuery: "gujarati tuvar dal recipe" },
        { role: "Rice / Khichdi", name: "Jeera Bhat" },
        { role: "Farsan / Side", name: "Steamed Methi Muthia" },
        { role: "Table Accompaniments", name: "Masala Chhas • Roasted Papad • Keri Aachar • Sweet" },
      ],
    },
    {
      id: "ln-farali",
      name: "Ekadashi Farali Thali",
      shortName: "Farali Thali",
      image: STITCH_MEDIA.moongChilla,
      meta: "30 mins • 4 servings",
      homeCost: 125,
      orderCost: 480,
      ingredients:
        "Sabudana, rajgira flour, sweet potato, peanuts, sendha namak, curd, dry fruits.",
      nutrition: "Ekadashi Fasting • Light & nourishing • Pure ghee",
      items: [
        { role: "Main Sabzi", name: "Batata Nu Shaak", youtubeQuery: "farali batata nu shaak recipe" },
        { role: "Roti / Bread", name: "Rajgira Thepla" },
        { role: "Dal / Kadhi", name: "Rajgira Kadhi", youtubeQuery: "farali rajgira kadhi recipe" },
        { role: "Rice / Khichdi", name: "Sabudana Khichdi" },
        { role: "Farsan / Side", name: "Farali Pattice" },
        { role: "Table Accompaniments", name: "Sweet Curd • Dryfruit Shrikhand" },
      ],
    },
    {
      id: "ln-undhiyu",
      name: "Surti Undhiyu Ghar Thali",
      shortName: "Surti Thali",
      image: STITCH_MEDIA.sabudanaKhichdi,
      meta: "40 mins • 4 servings",
      homeCost: 165,
      orderCost: 590,
      ingredients:
        "Surti papdi, ratalu, muthia, fresh coconut-coriander masala, fulka roti, khichdi.",
      nutrition: "Festive Gujarati • Seasonal veggies • Rich taste",
      items: [
        { role: "Main Sabzi", name: "Surti Undhiyu", youtubeQuery: "surti undhiyu gujarati recipe" },
        { role: "Roti / Bread", name: "Fulka Roti & Puri" },
        { role: "Dal / Kadhi", name: "Vaghareli Kadhi", youtubeQuery: "gujarati vaghareli kadhi recipe" },
        { role: "Rice / Khichdi", name: "Vaghareli Khichdi" },
        { role: "Farsan / Side", name: "Batata Vada" },
        { role: "Table Accompaniments", name: "Masala Chhas • Papad • Jalebi" },
      ],
    },
  ],
  snacks: [
    {
      id: "sn-bhajiya",
      name: "Evening Chai & Bhajiya",
      shortName: "Chai Bhajiya",
      image: STITCH_MEDIA.moongChilla,
      meta: "20 mins • 4 servings",
      homeCost: 65,
      orderCost: 260,
      ingredients:
        "Besan, methi leaves, onion, ajwain, green chutney, fresh ginger, milk.",
      nutrition: "Hot evening snack • Crisp & light • Chai-time hit",
      items: [
        { role: "Main Sabzi / Hero", name: "Methi Gota", youtubeQuery: "gujarati methi gota recipe" },
        { role: "Roti / Bread", name: "Masala Toast" },
        { role: "Dal / Kadhi", name: "Kadhi Chutney", youtubeQuery: "besan kadhi chutney for gota recipe" },
        { role: "Rice / Khichdi", name: "Sev Mamra" },
        { role: "Farsan / Side", name: "Batata Vada" },
        { role: "Table Accompaniments", name: "Adrak Chai • Fried Mirchi" },
      ],
    },
    {
      id: "sn-handvo",
      name: "Steamed Handvo & Tea Plate",
      shortName: "Handvo Plate",
      image: STITCH_MEDIA.sabudanaKhichdi,
      meta: "25 mins • 4 servings",
      homeCost: 75,
      orderCost: 290,
      ingredients:
        "Rice-dal batter, grated lauki, sesame seeds, mustard, curry leaves, mint chutney.",
      nutrition: "Low oil • Fermented & gut-friendly • Filling",
      items: [
        { role: "Main Sabzi / Hero", name: "Lauki Handvo", youtubeQuery: "gujarati handvo recipe" },
        { role: "Roti / Bread", name: "Khakhra Churi" },
        { role: "Dal / Kadhi", name: "Garlic Red Chutney", youtubeQuery: "kathiyawadi lasan chutney recipe" },
        { role: "Rice / Khichdi", name: "Masala Makhana" },
        { role: "Farsan / Side", name: "Khaman" },
        { role: "Table Accompaniments", name: "Masala Chai • Peanuts" },
      ],
    },
    {
      id: "sn-dabeli",
      name: "Dabeli & Chhas Party Tray",
      shortName: "Dabeli Tray",
      image: STITCH_MEDIA.moongChilla,
      meta: "20 mins • 4 servings",
      homeCost: 90,
      orderCost: 340,
      ingredients:
        "Ladi pav, dabeli masala, boiled potato, pomegranate, nylon sev, masala peanuts.",
      nutrition: "Street-style at home • Sweet & tangy • Kids love it",
      items: [
        { role: "Main Sabzi / Hero", name: "Kutchi Dabeli", youtubeQuery: "kutchi dabeli recipe" },
        { role: "Roti / Bread", name: "Butter Pav" },
        { role: "Dal / Kadhi", name: "Date Tamarind Dip", youtubeQuery: "khajur imli chutney recipe" },
        { role: "Rice / Khichdi", name: "Masala Sing" },
        { role: "Farsan / Side", name: "Nylon Sev" },
        { role: "Table Accompaniments", name: "Pomegranate • Masala Chhas" },
      ],
    },
  ],
  dinner: [
    {
      id: "dn-khichdi",
      name: "Comfort Khichdi & Kadhi Thali",
      shortName: "Khichdi Kadhi",
      image: STITCH_MEDIA.sabudanaKhichdi,
      meta: "25 mins • 4 servings",
      homeCost: 95,
      orderCost: 380,
      ingredients:
        "Moong dal, rice, curd, besan, bajra rotla, ghee, roasted papad, garlic chutney.",
      nutrition: "Light dinner • Easy digestion • Cozy comfort",
      items: [
        { role: "Main Sabzi", name: "Bharela Bhinda", youtubeQuery: "gujarati bharela bhinda recipe" },
        { role: "Roti / Bread", name: "Bajra Rotla" },
        { role: "Dal / Kadhi", name: "Gujarati Kadhi", youtubeQuery: "gujarati kadhi khichdi recipe" },
        { role: "Rice / Khichdi", name: "Masala Khichdi" },
        { role: "Farsan / Side", name: "Dudhi Muthia" },
        { role: "Table Accompaniments", name: "Ghee • Roasted Papad • Keri Aachar" },
      ],
    },
    {
      id: "dn-sev",
      name: "Bhakhri & Sev Tameta Thali",
      shortName: "Sev Tameta",
      image: STITCH_MEDIA.moongChilla,
      meta: "25 mins • 4 servings",
      homeCost: 105,
      orderCost: 410,
      ingredients:
        "Ripe tomatoes, ratlami sev, whole wheat bhakhri, moong dal, masala chhas.",
      nutrition: "Quick 25-min dinner • Tangy & crisp • Family hit",
      items: [
        { role: "Main Sabzi", name: "Sev Tameta Nu Shaak", youtubeQuery: "kathiyawadi sev tameta recipe" },
        { role: "Roti / Bread", name: "Crisp Ghee Bhakhri" },
        { role: "Dal / Kadhi", name: "Moong Dal Fry", youtubeQuery: "gujarati moong dal fry recipe" },
        { role: "Rice / Khichdi", name: "Plain Steam Rice" },
        { role: "Farsan / Side", name: "Kachumber Salad" },
        { role: "Table Accompaniments", name: "Masala Chhas • Roasted Papad" },
      ],
    },
    {
      id: "dn-paneer",
      name: "Paneer & Fulka Family Dinner",
      shortName: "Paneer Thali",
      image: STITCH_MEDIA.sabudanaKhichdi,
      meta: "30 mins • 4 servings",
      homeCost: 155,
      orderCost: 540,
      ingredients:
        "Malai paneer, tomato-cashew gravy, dal tadka, jeera rice, fulka roti.",
      nutrition: "Protein-rich • Weekend feel • Kids favourite",
      items: [
        { role: "Main Sabzi", name: "Paneer Butter Masala", youtubeQuery: "jain paneer butter masala recipe" },
        { role: "Roti / Bread", name: "Fulka Roti" },
        { role: "Dal / Kadhi", name: "Yellow Dal Tadka", youtubeQuery: "dal tadka restaurant style recipe" },
        { role: "Rice / Khichdi", name: "Jeera Rice" },
        { role: "Farsan / Side", name: "Onion Boondi Raita" },
        { role: "Table Accompaniments", name: "Papad • Aachar • Gulab Jamun" },
      ],
    },
  ],
  dessert: [
    {
      id: "ds-shrikhand",
      name: "Kesar Shrikhand & Puri Plate",
      shortName: "Shrikhand",
      image: STITCH_MEDIA.sabudanaKhichdi,
      meta: "20 mins • 4 servings",
      homeCost: 110,
      orderCost: 390,
      ingredients:
        "Hung curd, saffron strands, cardamom, powdered sugar, pistachios, whole wheat puri.",
      nutrition: "Probiotic dessert • Festive sweet • Chilled",
      items: [
        { role: "Main Sabzi / Sweet", name: "Kesar Pista Shrikhand", youtubeQuery: "kesar pista shrikhand recipe" },
        { role: "Roti / Bread", name: "Hot Fulka / Puri" },
        { role: "Dal / Kadhi", name: "Saffron Milk", youtubeQuery: "kesar badam milk recipe" },
        { role: "Rice / Khichdi", name: "Suji Halwa" },
        { role: "Farsan / Side", name: "Roasted Almonds" },
        { role: "Table Accompaniments", name: "Elaichi • Rose Petals" },
      ],
    },
    {
      id: "ds-halwa",
      name: "Gajar Halwa & Dryfruit Bowl",
      shortName: "Gajar Halwa",
      image: STITCH_MEDIA.moongChilla,
      meta: "30 mins • 4 servings",
      homeCost: 120,
      orderCost: 420,
      ingredients:
        "Red carrots, full-cream milk, ghee, khoya, cashews, raisins, cardamom.",
      nutrition: "Winter classic • Vitamin A rich • Warm comfort",
      items: [
        { role: "Main Sabzi / Sweet", name: "Gajar Ka Halwa", youtubeQuery: "gajar ka halwa recipe" },
        { role: "Roti / Bread", name: "Malai Rabdi" },
        { role: "Dal / Kadhi", name: "Kesar Badam Milk", youtubeQuery: "badam doodh recipe" },
        { role: "Rice / Khichdi", name: "Doodh Pak" },
        { role: "Farsan / Side", name: "Kaju Badam" },
        { role: "Table Accompaniments", name: "Cardamom • Pistachio" },
      ],
    },
    {
      id: "ds-kheer",
      name: "Ekadashi Makhana Kheer",
      shortName: "Makhana Kheer",
      image: STITCH_MEDIA.sabudanaKhichdi,
      meta: "20 mins • 4 servings",
      homeCost: 95,
      orderCost: 350,
      ingredients:
        "Roasted foxnuts, full-cream milk, jaggery/sugar, saffron, chironji.",
      nutrition: "Fasting safe • Calcium rich • Light sweet",
      items: [
        { role: "Main Sabzi / Sweet", name: "Makhana Kheer", youtubeQuery: "ekadashi makhana kheer recipe" },
        { role: "Roti / Bread", name: "Rajgira Ladoo" },
        { role: "Dal / Kadhi", name: "Kesar Syrup", youtubeQuery: "farali sabudana kheer recipe" },
        { role: "Rice / Khichdi", name: "Sabudana Kheer" },
        { role: "Farsan / Side", name: "Chironji & Cashews" },
        { role: "Table Accompaniments", name: "Elaichi • Tulsi Leaf" },
      ],
    },
  ],
};

export const FASTING_LUNCH_MENUS: ThaliOption[] = [
  {
    id: "fl-farali",
    name: "Ekadashi Farali Thali",
    shortName: "Farali Thali",
    image: STITCH_MEDIA.moongChilla,
    meta: "30 mins • 4 servings",
    homeCost: 125,
    orderCost: 480,
    ingredients:
      "Sabudana, rajgira flour, sweet potato, peanuts, sendha namak, curd, dry fruits.",
    nutrition: "Ekadashi Fasting • Light & nourishing • Pure ghee",
    items: [
      { role: "Main Sabzi", name: "Farali Batata Nu Shaak", youtubeQuery: "farali batata nu shaak recipe" },
      { role: "Roti / Bread", name: "Rajgira Thepla" },
      { role: "Dal / Kadhi", name: "Rajgira Kadhi", youtubeQuery: "farali rajgira kadhi recipe" },
      { role: "Rice / Khichdi", name: "Sabudana Khichdi" },
      { role: "Farsan / Side", name: "Farali Pattice" },
      { role: "Table Accompaniments", name: "Sweet Curd • Dryfruit Shrikhand" },
    ],
  },
  {
    id: "fl-singhara",
    name: "Sabudana & Singhara Farali Thali",
    shortName: "Singhara Thali",
    image: STITCH_MEDIA.sabudanaKhichdi,
    meta: "25 mins • 4 servings",
    homeCost: 115,
    orderCost: 450,
    ingredients:
      "Singhara atta, soaked sabudana, roasted peanuts, green chilli, ginger, rock salt.",
    nutrition: "100% Upvas Safe • Energy rich • Homemade",
    items: [
      { role: "Main Sabzi", name: "Farali Sukhi Bhaji", youtubeQuery: "farali sukhi bhaji recipe" },
      { role: "Roti / Bread", name: "Singhara Puri" },
      { role: "Dal / Kadhi", name: "Peanut Curd Raita", youtubeQuery: "farali peanut raita recipe" },
      { role: "Rice / Khichdi", name: "Sama Moraiya Pulao" },
      { role: "Farsan / Side", name: "Sabudana Vada" },
      { role: "Table Accompaniments", name: "Aamras • Banana Chips • Sendha Salt" },
    ],
  },
  {
    id: "fl-makhana",
    name: "Makhana Paneer & Sama Thali",
    shortName: "Makhana Thali",
    image: STITCH_MEDIA.moongChilla,
    meta: "30 mins • 4 servings",
    homeCost: 150,
    orderCost: 540,
    ingredients:
      "Fresh malai paneer, roasted makhana, sama rice, rajgira, fresh coriander, ghee.",
    nutrition: "High protein Upvas • Festive fasting • Balanced",
    items: [
      { role: "Main Sabzi", name: "Farali Paneer Masala", youtubeQuery: "farali paneer masala recipe" },
      { role: "Roti / Bread", name: "Sama & Rajgira Bhakri" },
      { role: "Dal / Kadhi", name: "Farali Dahi Kadhi", youtubeQuery: "farali dahi kadhi recipe" },
      { role: "Rice / Khichdi", name: "Sama Khichdi" },
      { role: "Farsan / Side", name: "Roasted Makhana Chivda" },
      { role: "Table Accompaniments", name: "Kesar Makhana Kheer • Cucumber" },
    ],
  },
];
