import type {
  ExpenseCategory,
  ExpenseEntry,
  HunarPost,
  LanguageCode,
  RecipeItem,
  SanginiStoreState,
} from "@/types/sangini";

export const LANGUAGE_OPTIONS: {
  code: LanguageCode;
  label: string;
  native: string;
}[] = [
  { code: "gu", label: "Gujarati", native: "ગુજરાતી" },
  { code: "gujlish", label: "Gujlish (Guj + Eng)", native: "Gujlish" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "hinglish", label: "Hinglish (Hi + Eng)", native: "Hinglish" },
  { code: "mr", label: "Marathi", native: "मराठी" },
  { code: "ta", label: "Tamil", native: "தமிழ்" },
  { code: "en", label: "English", native: "English" },
];

export const SAMPLE_RECIPES: RecipeItem[] = [
  {
    id: "sabudana-khichdi",
    name: "Sabudana Khichdi & Curd",
    guName: "સાબુદાણા ખીચડી અને દહીં",
    homeCost: 85,
    orderCost: 420,
    prepMinutes: 20,
    dietary: ["Veg", "Jain", "Swaminarayan", "Vaishnav"],
    isTithi: true,
    tithiTag: "Shravana Ekadashi Special",
    youtubeQuery: "gujarati sabudana khichdi recipe",
    ingredients: ["Sabudana", "Peanuts", "Sendha Namak", "Green Chilli", "Curd"],
    tag: "Fasting Friendly",
    emoji: "🥣",
  },
  {
    id: "dal-dhokli",
    name: "Dal Dhokli",
    guName: "દાળ ઢોકળી",
    homeCost: 120,
    orderCost: 480,
    prepMinutes: 30,
    dietary: ["Veg", "Swaminarayan", "Vaishnav"],
    isTithi: false,
    youtubeQuery: "kathiyawadi gujarati dal dhokli recipe",
    ingredients: ["Toor Dal", "Wheat Flour", "Peanuts", "Jaggery", "Kokum"],
    tag: "Family Favorite",
    emoji: "🍲",
  },
  {
    id: "moong-dal-chilla",
    name: "Moong Dal Chilla",
    guName: "મગની દાળના ચીલા",
    homeCost: 60,
    orderCost: 320,
    prepMinutes: 15,
    dietary: ["Veg", "Jain", "Swaminarayan", "Vaishnav"],
    isComfort: true,
    youtubeQuery: "quick moong dal chilla 15 min recipe",
    ingredients: ["Moong Dal", "Ginger", "Cumin", "Coriander", "Ghee"],
    tag: "15-Min Comfort",
    emoji: "🥞",
  },
  {
    id: "khichdi-kadhi",
    name: "Warm Khichdi & Kadhi",
    guName: "ખીચડી અને કઢી",
    homeCost: 75,
    orderCost: 360,
    prepMinutes: 15,
    dietary: ["Veg", "Jain", "Swaminarayan", "Vaishnav"],
    isComfort: true,
    youtubeQuery: "gujarati comfort khichdi kadhi recipe",
    ingredients: ["Rice", "Moong Dal", "Curd", "Besan", "Curry Leaves"],
    tag: "Easy Digestion",
    emoji: "🍚",
  },
  {
    id: "jain-paneer-bhurji",
    name: "Jain Paneer Bhurji & Bhakri",
    guName: "જૈન પનીર ભુર્જી અને ભાખરી",
    homeCost: 140,
    orderCost: 520,
    prepMinutes: 20,
    dietary: ["Veg", "Jain", "Swaminarayan", "Vaishnav"],
    youtubeQuery: "jain paneer bhurji no onion garlic recipe",
    ingredients: ["Fresh Paneer", "Tomato", "Capsicum", "Wheat Flour", "Ghee"],
    tag: "No Onion / Garlic",
    emoji: "🥘",
  },
];

function makeSvgPoster(bg1: string, bg2: string, emoji: string, title: string, subtitle: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="600" height="800" fill="url(#g)"/>
    <circle cx="300" cy="300" r="145" fill="rgba(255,255,255,0.2)"/>
    <text x="300" y="340" font-size="130" text-anchor="middle">${emoji}</text>
    <text x="300" y="510" font-family="sans-serif" font-size="38" font-weight="700" fill="#ffffff" text-anchor="middle">${title}</text>
    <text x="300" y="560" font-family="sans-serif" font-size="24" fill="rgba(255,255,255,0.9)" text-anchor="middle">${subtitle}</text>
    <rect x="190" y="620" width="220" height="44" rx="22" fill="rgba(255,255,255,0.22)"/>
    <text x="300" y="649" font-family="sans-serif" font-size="18" font-weight="600" fill="#ffffff" text-anchor="middle">Mera Hunar • Sangini</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_MEAL_REMINDERS: SanginiStoreState["mealReminders"] = {
  breakfast: { enabled: true, time: "07:30" },
  tiffin: { enabled: true, time: "07:00" },
  lunch: { enabled: true, time: "10:00" },
  snacks: { enabled: true, time: "16:30" },
  dinner: { enabled: true, time: "19:00" },
  dessert: { enabled: false, time: "20:30" },
};

/** Clean production initial state for ordinary new users — zero fictional household records */
export function createCleanInitialState(): SanginiStoreState {
  const now = new Date().toISOString();
  return {
    isDemoMode: false,
    guidance: {
      onboardingStep: "welcome",
      tourCompleted: false,
      tourSkipped: false,
      tourStep: 0,
      seenSections: {},
      dismissedTips: [],
    },
    profile: {
      name: "",
      city: "",
      language: "gu",
      tone: "saheli",
      familySize: 1,
      dietary: ["Veg"],
      onboarded: false,
      pinEnabled: false,
      pinCode: "",
      autoSpeak: true,
      wellnessMode: false,
    },
    mealReminders: {
      breakfast: { enabled: false, time: "07:30" },
      tiffin: { enabled: false, time: "07:00" },
      lunch: { enabled: false, time: "10:00" },
      snacks: { enabled: false, time: "16:30" },
      dinner: { enabled: false, time: "19:00" },
      dessert: { enabled: false, time: "20:30" },
    },
    lastPostedReminderKeys: {},
    familyMembers: [],
    wellnessCycle: {
      lastPeriodStart: "",
      avgCycleLength: 28,
      avgPeriodDays: 5,
    },
    maidAttendance: [],
    expenses: [],
    vendorGroups: [
      { id: "grp-milk", name: "Milk", icon: "milk" },
      { id: "grp-maid", name: "Maid", icon: "maid" },
      { id: "grp-kirana", name: "Kirana", icon: "kirana" },
      { id: "grp-laundry", name: "Laundry", icon: "laundry" },
      { id: "grp-plumber", name: "Plumber", icon: "plumber" },
      { id: "grp-others", name: "Others", icon: "wallet", isSystem: true },
    ],
    vendors: [],
    hunarPosts: [],
    hunarOrders: [],
    chat: [],
    rewards: {
      coins: 0,
      streakDays: 0,
      restDayShields: 0,
      unlockedBadges: [],
      redeemedIds: [],
      restBonusClaimedToday: false,
    },
    savedFromHomeCooking: 0,
    lastUpdated: now,
  };
}

/** Explicit Demonstration Mode seed state (sample data only — never loaded for normal new users) */
export function createSeedState(): SanginiStoreState {
  const now = Date.now();
  const hour = 3600 * 1000;
  const day = 24 * hour;

  const initialHunar: HunarPost[] = [
    {
      id: "hunar-rangoli-1",
      tab: "kala",
      title: "Morning Lotus Rangoli",
      description: "Made this freehand rangoli for Ekadashi morning outside our courtyard in Jetpur.",
      authorName: "Meera Patel",
      city: "Jetpur",
      imageDataUrl: makeSvgPoster("#8A3C00", "#FE932C", "🪷", "Lotus Rangoli", "Ekadashi Courtyard Art"),
      createdAt: new Date(now - 2 * hour).toISOString(),
      expiresAt: new Date(now + 22 * hour).toISOString(),
      likes: 42,
    },
    {
      id: "hunar-tip-2",
      tab: "gyan",
      title: "Keep Coriander Fresh 10 Days",
      description: "Wrap washed dry dhania in a cotton napkin inside a steel dabba with 2 holes on the lid.",
      authorName: "Meera Patel",
      city: "Jetpur",
      imageDataUrl: makeSvgPoster("#00453D", "#075E54", "🌿", "Kitchen Tip", "10-Day Fresh Dhania"),
      createdAt: new Date(now - 5 * hour).toISOString(),
      expiresAt: new Date(now + 19 * hour).toISOString(),
      likes: 68,
    },
    {
      id: "hunar-kamai-3",
      tab: "kamai",
      title: "Homemade Methi Khakhra (500g)",
      description: "Crisp, roasted daily with pure groundnut oil. Pre-order before 4 PM for evening delivery.",
      authorName: "Meera Patel",
      city: "Jetpur",
      price: 180,
      upiId: "meera.khakhra@upi",
      imageDataUrl: makeSvgPoster("#904D00", "#C86B1A", "🫓", "Methi Khakhra", "₹180 / 500g Fresh Batch"),
      createdAt: new Date(now - 1 * hour).toISOString(),
      expiresAt: new Date(now + 23 * hour).toISOString(),
      likes: 91,
      whatsappPhone: "919898633773",
    },
  ];

  const initialExpenses: ExpenseEntry[] = [
    {
      id: "exp-1",
      title: "Buffalo Milk (2L)",
      amount: 130,
      category: "Milk",
      date: new Date(now - 1 * day).toISOString(),
      source: "voice",
    },
    {
      id: "exp-2",
      title: "Patel Kirana Monthly Dal & Oil",
      amount: 1240,
      category: "Kirana",
      date: new Date(now - 2 * day).toISOString(),
      source: "manual",
    },
    {
      id: "exp-3",
      title: "Sunita Didi (Maid Advance)",
      amount: 1500,
      category: "Maid",
      date: new Date(now - 4 * day).toISOString(),
      source: "manual",
    },
    {
      id: "exp-4",
      title: "Fresh Veggies & Dhania",
      amount: 210,
      category: "Veggies",
      date: new Date(now - 3 * day).toISOString(),
      source: "voice",
    },
    {
      id: "exp-5",
      title: "A2 Gir Cow Milk (1L)",
      amount: 85,
      category: "Milk",
      date: new Date(now - 2 * hour).toISOString(),
      source: "chip",
    },
  ];

  return {
    profile: {
      name: "Meera Patel",
      city: "Jetpur",
      language: "gu",
      tone: "saheli",
      familySize: 4,
      dietary: ["Veg", "Swaminarayan"],
      onboarded: false,
      pinEnabled: false,
      pinCode: "1234",
      autoSpeak: false,
      wellnessMode: false,
    },
    mealReminders: { ...DEFAULT_MEAL_REMINDERS },
    lastPostedReminderKeys: {},
    familyMembers: [
      {
        id: "fam-self",
        name: "Meera Patel",
        relation: "self",
        birthDate: "1992-05-14",
        favoriteDishes: "Dal Dhokli, Handvo",
        dislikedVeggies: "Karela",
        favoriteSweet: "Kaju Katli",
        favoriteColor: "Emerald Teal",
        favoriteBrandOrRest: "Gordhan Thal",
      },
      {
        id: "fam-spouse",
        name: "Rajesh Patel",
        relation: "spouse",
        birthDate: "1989-11-02",
        favoriteDishes: "Undhiyu, Sev Tameta",
        dislikedVeggies: "Tinda",
        favoriteSweet: "Mohanthal",
        favoriteColor: "Royal Blue",
        favoriteBrandOrRest: "Vishalla",
      },
      {
        id: "fam-child",
        name: "Aarav Patel",
        relation: "child",
        birthDate: "2016-08-19",
        favoriteDishes: "Pav Bhaji, Paneer Roll",
        dislikedVeggies: "Lauki, Brinjal",
        favoriteSweet: "Dairy Milk Silk",
        favoriteColor: "Saffron Orange",
        favoriteBrandOrRest: "Domino's",
      },
      {
        id: "fam-elder",
        name: "Savitaben (Ba)",
        relation: "elder",
        birthDate: "1958-02-27",
        favoriteDishes: "Khichdi Kadhi, Rotlo",
        dislikedVeggies: "Capsicum",
        favoriteSweet: "Sukhdi",
        favoriteColor: "Cream White",
        favoriteBrandOrRest: "Home Sattvik",
      },
    ],
    wellnessCycle: {
      lastPeriodStart: new Date(now - 24 * day).toISOString().slice(0, 10),
      avgCycleLength: 28,
      avgPeriodDays: 5,
    },
    maidAttendance: [
      {
        id: "att-1",
        maidName: "Sunita Didi",
        date: new Date(now).toISOString().slice(0, 10),
        status: "present",
      },
      {
        id: "att-2",
        maidName: "Sunita Didi",
        date: new Date(now - 1 * day).toISOString().slice(0, 10),
        status: "present",
      },
      {
        id: "att-3",
        maidName: "Sunita Didi",
        date: new Date(now - 2 * day).toISOString().slice(0, 10),
        status: "absent",
      },
    ],
    expenses: initialExpenses,
    vendorGroups: [
      { id: "grp-milk", name: "Milk", icon: "milk" },
      { id: "grp-maid", name: "Maid", icon: "maid" },
      { id: "grp-kirana", name: "Kirana", icon: "kirana" },
      { id: "grp-laundry", name: "Laundry", icon: "laundry" },
      { id: "grp-plumber", name: "Plumber", icon: "plumber" },
      { id: "grp-tailor", name: "Tailor", icon: "tailor" },
      { id: "grp-parlor", name: "Parlor", icon: "parlor" },
      { id: "grp-electrician", name: "Electrician", icon: "electrician" },
      { id: "grp-others", name: "Others", icon: "wallet", isSystem: true },
    ],
    vendors: [
      {
        id: "v-milk",
        name: "Ramesh Dudhwala",
        role: "Daily Milk Supply",
        phone: "",
        category: "Milk",
        quickMessage: "Namaste Rameshbhai, kal savare 2L doodh mokaljo (normal time).",
        emoji: "M",
        statusNote: "₹65/L • Morning 6:30 AM",
        reminderIntervalDays: 30,
      },
      {
        id: "v-maid",
        name: "Sunita Didi",
        role: "House Help / Maid",
        phone: "",
        category: "Maid",
        quickMessage: "Namaste Sunita Didi, aaj aavsho ne? Samay thodo jaanavjo.",
        emoji: "S",
        statusNote: "₹3,000/month • Attendance tracked",
        reminderIntervalDays: 30,
      },
      {
        id: "v-kirana",
        name: "Patel Kirana Store",
        role: "Monthly Grocery & Grains",
        phone: "",
        category: "Kirana",
        quickMessage: "Namaste, aa list mokli chhu: 2kg Toor Dal, 1L Singtel, 500g Sabudana, 250g Singdana. Home delivery thay?",
        emoji: "K",
        statusNote: "Free delivery above ₹500",
        reminderIntervalDays: 15,
      },
      {
        id: "v-laundry",
        name: "Raju Laundry",
        role: "Ironing & Dry Clean",
        phone: "",
        category: "Laundry",
        quickMessage: "Namaste Rajubhai, aaj 8 kapda istri mate lai jasho?",
        emoji: "L",
        statusNote: "₹12/piece steam press",
        reminderIntervalDays: 7,
      },
      {
        id: "v-plumber",
        name: "Kiran Plumber & RO",
        role: "Plumbing & RO Service",
        phone: "",
        category: "Plumber",
        quickMessage: "Namaste Kiranbhai, rasoda na nal ma leakage chhe. Aaj visit thay?",
        emoji: "P",
        statusNote: "RO filter due in 5 days",
        reminderIntervalDays: 90,
      },
      {
        id: "v-tailor",
        name: "Bhavna Tailor",
        role: "Blouse & Dress Stitching",
        phone: "",
        category: "Tailor",
        quickMessage: "Namaste Bhavnaben, maru blouse fitting thay gayu chhe ke? Kyaare leva aavu?",
        emoji: "T",
        statusNote: "Navratri booking open",
        reminderIntervalDays: 30,
      },
      {
        id: "v-parlor",
        name: "Kavita Beauty Parlor",
        role: "Eyebrows, Facial & Mehendi",
        phone: "",
        category: "Parlor",
        quickMessage: "Namaste Kavitaben, kaale sanje 5 vaage appointment mali jase?",
        emoji: "B",
        statusNote: "Open 10 AM – 7:30 PM",
        reminderIntervalDays: 30,
      },
      {
        id: "v-electrician",
        name: "Mahesh Electrician",
        role: "Fan, AC & Wiring Repair",
        phone: "",
        category: "Electrician",
        quickMessage: "Namaste Maheshbhai, hall na fan/switch ma problem chhe. Aaj check kari jasho?",
        emoji: "E",
        statusNote: "Visit charge ₹150",
        reminderIntervalDays: 60,
      },
    ],
    hunarPosts: initialHunar,
    hunarOrders: [
      {
        id: "ord-1",
        storyTitle: "Homemade Methi Khakhra (500g)",
        buyerName: "Kajal Ben",
        buyerPhone: "",
        quantity: 2,
        totalAmount: 360,
        paymentStatus: "unpaid",
        deliveryDate: new Date(now + 1 * day).toISOString().slice(0, 10),
        upiId: "meera.khakhra@upi",
      },
      {
        id: "ord-2",
        storyTitle: "Homemade Methi Khakhra (500g)",
        buyerName: "Nita Ben",
        buyerPhone: "",
        quantity: 1,
        totalAmount: 180,
        paymentStatus: "paid",
        deliveryDate: new Date(now).toISOString().slice(0, 10),
        upiId: "meera.khakhra@upi",
      },
    ],
    chat: [
      {
        id: "msg-tithi",
        sender: "sangini",
        kind: "tithi",
        text: "Shravana Ekadashi • Today is auspicious for light sattvik food and peaceful family time.",
        timestamp: new Date(now - 3 * hour).toISOString(),
      },
      {
        id: "msg-dishes",
        sender: "sangini",
        kind: "dishes",
        text: "Here are 2 fresh ideas for your family of 4 today:",
        timestamp: new Date(now - 2.9 * hour).toISOString(),
      },
      {
        id: "msg-welcome-tip",
        sender: "sangini",
        kind: "text",
        text: "Tap or hold the green Mic button below to log milk, kirana, or maid leave in seconds — or tap a quick voice chip!",
        timestamp: new Date(now - 2.5 * hour).toISOString(),
      },
    ],
    rewards: {
      coins: 420,
      streakDays: 14,
      restDayShields: 2,
      unlockedBadges: ["Annapurna", "Ghar Ki CFO", "Super Organizer", "Me-Time Champ"],
      redeemedIds: [],
      restBonusClaimedToday: false,
    },
    savedFromHomeCooking: 1650,
    lastUpdated: new Date(now).toISOString(),
  };
}

/** Smart offline parser for Gujarati/Hinglish/English voice & text entries */
export function parseQuickVoiceInput(input: string): {
  kind: "expense" | "note";
  title: string;
  amount?: number;
  category?: ExpenseCategory;
  noteTag?: string;
  replyText: string;
} {
  const lower = input.toLowerCase();

  // Maid / attendance note detection
  if (
    lower.includes("rja") ||
    lower.includes("raja") ||
    lower.includes("leave") ||
    lower.includes("chhutti") ||
    lower.includes("nahi aavi") ||
    lower.includes("absent") ||
    lower.includes("kamlabai") ||
    lower.includes("sunita")
  ) {
    return {
      kind: "note",
      title: input.trim(),
      noteTag: "Maid Attendance Logged",
      replyText: "Noted! I saved this maid leave in your monthly record so you don't lose track at salary time.",
    };
  }

  // Extract amount number (prefer number after milk/qty or largest integer)
  const matches = input.match(/\d+(?:\.\d+)?/g) || [];
  let amount = 0;
  if (matches.length >= 2) {
    // e.g. "2L Doodh 130 rupiya" -> pick the larger one (130)
    amount = Math.max(...matches.map((m) => Number(m)));
  } else if (matches.length === 1) {
    amount = Number(matches[0]);
  }

  let category: ExpenseCategory = "Other";
  if (lower.includes("doodh") || lower.includes("milk") || lower.includes("દૂધ")) {
    category = "Milk";
  } else if (
    lower.includes("kirana") ||
    lower.includes("dal") ||
    lower.includes("tel") ||
    lower.includes("oil") ||
    lower.includes("atta") ||
    lower.includes("sabudana") ||
    lower.includes("sugar")
  ) {
    category = "Kirana";
  } else if (lower.includes("maid") || lower.includes("bai") || lower.includes("didi") || lower.includes("pagaar")) {
    category = "Maid";
  } else if (lower.includes("shak") || lower.includes("veg") || lower.includes("sabji") || lower.includes("bhindi") || lower.includes("tomato")) {
    category = "Veggies";
  } else if (lower.includes("bill") || lower.includes("light") || lower.includes("gas") || lower.includes("recharge")) {
    category = "Bills";
  }

  if (amount > 0) {
    return {
      kind: "expense",
      title: input.trim(),
      amount: Math.round(amount),
      category,
      replyText: `Saved ₹${Math.round(amount)} under ${category}. Monthly total updated!`,
    };
  }

  return {
    kind: "note",
    title: input.trim(),
    noteTag: "Household Note",
    replyText: `Got it! I noted "${input.trim()}" in your Sangini diary.`,
  };
}
