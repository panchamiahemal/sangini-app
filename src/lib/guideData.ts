import type { LanguageCode } from "@/types/sangini";

export interface GuideCardItem {
  id: string;
  emoji: string;
  title: string;
  description: string;
  example: string;
  href: string;
  ctaLabel: string;
  accentClass: string;
}

export interface GuideLanguagePack {
  pageTitle: string;
  pageSubtitle: string;
  listenLabel: string;
  cards: GuideCardItem[];
}

export const GUIDE_CONTENT: Record<LanguageCode, GuideLanguagePack> = {
  gu: {
    pageTitle: "સંગીની કેવી રીતે વાપરવી?",
    pageSubtitle: "ફક્ત ૫ સરળ સ્ટેપ્સમાં સમજો",
    listenLabel: "સાંભળો",
    cards: [
      {
        id: "rasoi",
        emoji: "🍽️",
        title: "આજની રસોઈ (Daily Meals & Thali)",
        description:
          "ઋતુ, તિથિ અને Jain / Swaminarayan / Veg / Non-Veg નિયમ મુજબ સવારનો નાસ્તો, ટિફિન, બપોરની થાળી, ચા-નાસ્તો, રાતનું ભોજન અને મીઠું મોઢું પસંદ કરો — અને WhatsApp પર ફેમિલી પોલ મોકલો.",
        example: "દા.ત. \"બપોરની થાળી → Family Poll → WhatsApp\"",
        href: "/rasoi",
        ctaLabel: "હવે અજમાવો →",
        accentClass: "bg-saffron-soft text-secondary",
      },
      {
        id: "hisab",
        emoji: "🎤",
        title: "વોઈસ ઘર હિસાબ (Speak Your Expenses)",
        description:
          "લીલા માઈક બટનને ટેપ કરો અને દૂધ, શાકભાજી, કામવાળીની રજા કે લોન્ડ્રી બોલીને નોંધી લો. કોઈપણ વેન્ડરના નામ પર ટેપ કરીને તારીખ-સમય સાથે પૂરો હિસાબ મેળવો.",
        example: "દા.ત. \"2 liter doodh ₹130\" અથવા \"Kamlabai aaj chutti par che\"",
        href: "/hisab",
        ctaLabel: "હિસાબ ખોલો →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "organizer",
        emoji: "📸",
        title: "AI રૂમ ઓર્ગેનાઈઝર (1 Photo Makeover)",
        description:
          "રસોડાના અવ્યવસ્થિત શેલ્ફનો ફોટો લો (અથવા સેમ્પલ પસંદ કરો) અને Before/After સ્લાઈડર સાથે ૩ સરળ ગોઠવણીની ટિપ્સ મેળવો.",
        example: "દા.ત. \"મસાલા શેલ્ફનો ફોટો → Organize\"",
        href: "/organizer",
        ctaLabel: "ફોટો અપલોડ કરો →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "hunar",
        emoji: "✨",
        title: "મેરા હુનર (24-Hour Story)",
        description:
          "ત્રણ વિભાગો: Meri Kala (શોખ/કલા), Gyan & Seva (ફ્રી ટિપ્સ) અને Kamai (ઘરેથી વેચાણ). દરેક પોસ્ટમાં નામ, શહેર, કોન્ટેક્ટ અને કોમેન્ટ માટે Private/Public કંટ્રોલ મળે છે.",
        example: "દા.ત. \"મેથી ખાખરા ₹180 • Contact: Public\"",
        href: "/hunar",
        ctaLabel: "સ્ટોરી બનાવો →",
        accentClass: "bg-[#FCECE4] text-tertiary",
      },
      {
        id: "rewards",
        emoji: "🏆",
        title: "ઈનામ અને ગૌરવ સર્ટિફિકેટ",
        description:
          "દરરોજ હિસાબ કે રસોઈ વાપરવાથી કોઈન્સ, Rest Day Shields અને બેજ મેળવો. મહિનાના અંતે તમારું Personalized Pride Certificate ડાઉનલોડ કરી WhatsApp પર શેર કરો.",
        example: "દા.ત. \"14-Day Streak • Download PNG\"",
        href: "/rewards",
        ctaLabel: "ઈનામ જુઓ →",
        accentClass: "bg-saffron-soft text-secondary",
      },
    ],
  },
  gujlish: {
    pageTitle: "Sangini Kevi Rite Vaprvu?",
    pageSubtitle: "Fakt 5 simple cards ma samjo",
    listenLabel: "Listen",
    cards: [
      {
        id: "rasoi",
        emoji: "🍽️",
        title: "Aaj Ki Rasoi (Daily Lunch & Tiffin)",
        description:
          "Season, Tithi ane Jain / Swaminarayan / Veg / Non-Veg rules mujab Breakfast, Tiffin, Lunch Thali, Snacks, Dinner & Dessert select karo ane WhatsApp Family Poll moklo.",
        example: "Example: \"Aaj na lunch thali mate Family Poll mokliye?\"",
        href: "/rasoi",
        ctaLabel: "Try Now →",
        accentClass: "bg-saffron-soft text-secondary",
      },
      {
        id: "hisab",
        emoji: "🎤",
        title: "Voice Ghar Hisab (Receipt Tracker)",
        description:
          "Green mic tap kari Milk, Sabzi, Maid leave ya Laundry boli ne save karo. Vendor name par tap kari timestamped tally dekho.",
        example: "Example: \"2L Milk ₹130\" ya \"Kamlabai aaj leave par che\"",
        href: "/hisab",
        ctaLabel: "Try Now →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "organizer",
        emoji: "📸",
        title: "AI Room Organizer (1 Photo Makeover)",
        description:
          "Messy kitchen shelf no photo select karo ane Before/After slider sathe 3 practical organizing steps melvo.",
        example: "Example: \"Kitchen Shelf photo → Organize\"",
        href: "/organizer",
        ctaLabel: "Try Now →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "hunar",
        emoji: "✨",
        title: "Mera Hunar (24-Hour Story)",
        description:
          "3 tabs: Meri Kala (hobby), Gyan & Seva (free tips), ane Kamai (selling). Har post ma Name, City, Contact & Comments Private/Public rakhi shakay.",
        example: "Example: \"Methi Khakhra ₹180 • 24h Story\"",
        href: "/hunar",
        ctaLabel: "Try Now →",
        accentClass: "bg-[#FCECE4] text-tertiary",
      },
      {
        id: "rewards",
        emoji: "🏆",
        title: "Inam & Pride Certificates",
        description:
          "Daily coins, Rest Day Shields ane badges earn karo. Monthly Pride Certificate download kari WhatsApp par share karo.",
        example: "Example: \"14-Day Streak • Download PNG\"",
        href: "/rewards",
        ctaLabel: "Try Now →",
        accentClass: "bg-saffron-soft text-secondary",
      },
    ],
  },
  hi: {
    pageTitle: "संगीनी कैसे इस्तेमाल करें?",
    pageSubtitle: "सिर्फ़ 5 आसान कार्ड्स में समझें",
    listenLabel: "सुनें",
    cards: [
      {
        id: "rasoi",
        emoji: "🍽️",
        title: "आज की रसोई (Daily Meals & Thali)",
        description:
          "मौसम, तिथि और Jain / Swaminarayan / Veg / Non-Veg नियम से नाश्ता, टिफ़िन, थाली, स्नैक्स, डिनर और मिठाई चुनें — और WhatsApp फैमिली पोल भेजें।",
        example: "जैसे: \"Lunch Thali → Family Poll → WhatsApp\"",
        href: "/rasoi",
        ctaLabel: "अभी देखें →",
        accentClass: "bg-saffron-soft text-secondary",
      },
      {
        id: "hisab",
        emoji: "🎤",
        title: "वॉइस घर हिसाब (Speak Your Expenses)",
        description:
          "हरे माइक पर टैप करें और दूध, सब्ज़ी, कामवाली की छुट्टी या लॉन्ड्री बोलकर लिखें। किसी भी वेंडर नाम पर टैप करके समय के साथ पूरा हिसाब मिलाएं।",
        example: "जैसे: \"2 liter doodh ₹130\" या \"Kamlabai aaj chutti par che\"",
        href: "/hisab",
        ctaLabel: "हिसाब खोलें →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "organizer",
        emoji: "📸",
        title: "AI रूम ऑर्गनाइज़र (1 Photo Makeover)",
        description:
          "रसोई के बिखरे शेल्फ की फ़ोटो लें और Before/After स्लाइडर के साथ 3 आसान सजाने के स्टेप्स पाएं।",
        example: "जैसे: \"Kitchen Shelf फोटो → Organize\"",
        href: "/organizer",
        ctaLabel: "आजमाएं →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "hunar",
        emoji: "✨",
        title: "मेरा हुनर (24-Hour Story)",
        description:
          "3 टैब्स: Meri Kala (हॉबी), Gyan & Seva (फ्री टिप्स) और Kamai (घर से बिक्री)। हर पोस्ट पर नाम, शहर, कॉन्टैक्ट और कमेंट्स को Private/Public रखें।",
        example: "जैसे: \"मेथी खाखरा ₹180 • 24h Story\"",
        href: "/hunar",
        ctaLabel: "पोस्ट करें →",
        accentClass: "bg-[#FCECE4] text-tertiary",
      },
      {
        id: "rewards",
        emoji: "🏆",
        title: "इनाम और गर्व सर्टिफिकेट",
        description:
          "रोज़ कॉइन्स, Rest Day Shields और बैज जीतें। महीने के अंत में अपना Personalized Pride Certificate डाउनलोड कर WhatsApp पर शेयर करें।",
        example: "जैसे: \"14-Day Streak • Download PNG\"",
        href: "/rewards",
        ctaLabel: "इनाम देखें →",
        accentClass: "bg-saffron-soft text-secondary",
      },
    ],
  },
  mr: {
    pageTitle: "संगीनी कशी वापरावी?",
    pageSubtitle: "फक्त 5 सोप्या पायऱ्यांमध्ये शिका",
    listenLabel: "ऐका",
    cards: [
      {
        id: "rasoi",
        emoji: "🍽️",
        title: "आजची रसोई (Daily Meals & Thali)",
        description:
          "हंगाम, तिथी आणि Jain / Swaminarayan / Veg / Non-Veg नुसार नाश्ता, डबा, थाळी, स्नॅक्स, रात्रीचे जेवण व गोड निवडा आणि WhatsApp पोल पाठवा.",
        example: "उदा. \"Lunch Thali → Family Poll\"",
        href: "/rasoi",
        ctaLabel: "आत्ता पहा →",
        accentClass: "bg-saffron-soft text-secondary",
      },
      {
        id: "hisab",
        emoji: "🎤",
        title: "व्हॉइस घर हिशोब",
        description:
          "हिरव्या माइकवर टॅप करून दूध, भाजी, मावशींची सुट्टी किंवा इस्त्री खर्च बोलून नोंदवा.",
        example: "उदा. \"2 liter doodh ₹130\"",
        href: "/hisab",
        ctaLabel: "हिशोब पहा →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "organizer",
        emoji: "📸",
        title: "AI रूम ऑर्गनायझर",
        description:
          "स्वयंपाकघरातील शेल्फचा फोटो घ्या आणि Before/After स्लायडर व 3 सोप्या टिप्स पहा.",
        example: "उदा. \"Kitchen Shelf → Organize\"",
        href: "/organizer",
        ctaLabel: "वापून पहा →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "hunar",
        emoji: "✨",
        title: "मेरा हुनर (24-Hour Story)",
        description:
          "Meri Kala, Gyan & Seva आणि Kamai टॅबमधून स्टोरी शेअर करा. नाव, शहर, संपर्क व कमेंट्स Private/Public ठेवा.",
        example: "उदा. \"Bandhani Dupatta • 24h Story\"",
        href: "/hunar",
        ctaLabel: "पोस्ट करा →",
        accentClass: "bg-[#FCECE4] text-tertiary",
      },
      {
        id: "rewards",
        emoji: "🏆",
        title: "बक्षिसे आणि प्रमाणपत्र",
        description:
          "कॉइन्स, Rest Shields आणि मासिक Pride Certificate डाउनलोड करून WhatsApp वर शेअर करा.",
        example: "उदा. \"14-Day Streak • Download PNG\"",
        href: "/rewards",
        ctaLabel: "बक्षिसे पहा →",
        accentClass: "bg-saffron-soft text-secondary",
      },
    ],
  },
  ta: {
    pageTitle: "சங்கீனி பயன்படுத்துவது எப்படி?",
    pageSubtitle: "5 எளிய படிகளில் தெரிந்து கொள்ளுங்கள்",
    listenLabel: "கேளுங்கள்",
    cards: [
      {
        id: "rasoi",
        emoji: "🍽️",
        title: "இன்றைய சமையல் (Aaj Ki Rasoi)",
        description:
          "பருவம், திதி மற்றும் Veg / Jain / Swaminarayan / Non-Veg விதிப்படி உணவு தேர்ந்தெடுத்து WhatsApp வாக்கெடுப்பு அனுப்புங்கள்.",
        example: "எ.கா. \"Lunch Thali → Family Poll\"",
        href: "/rasoi",
        ctaLabel: "திறக்கவும் →",
        accentClass: "bg-saffron-soft text-secondary",
      },
      {
        id: "hisab",
        emoji: "🎤",
        title: "குரல் வீட்டு கணக்கு (Voice Hisab)",
        description:
          "பச்சை மைக்கை அழுத்தி பால், காய்கறி, விடுமுறை அல்லது சலவை செலவுகளை பேசிப் பதிவு செய்யுங்கள்.",
        example: "எ.கா. \"2 liter doodh ₹130\"",
        href: "/hisab",
        ctaLabel: "கணக்கு →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "organizer",
        emoji: "📸",
        title: "AI அறை ஒழுங்கமைப்பாளர்",
        description:
          "சமையலறை அலமாரி புகைப்படத்தைப் பதிவேற்றி Before/After காட்சி மற்றும் 3 எளிய வழிகளைப் பெறுங்கள்.",
        example: "எ.கா. \"Shelf Photo → Organize\"",
        href: "/organizer",
        ctaLabel: "முயற்சிக்கவும் →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "hunar",
        emoji: "✨",
        title: "மேரா ஹுனர் (24-Hour Story)",
        description:
          "Meri Kala, Gyan & Seva மற்றும் Kamai மூலம் உங்கள் திறமையைப் பகிருங்கள். தனியுரிமை கட்டுப்பாடுகள் உண்டு.",
        example: "எ.கா. \"24h Story • Contact Private\"",
        href: "/hunar",
        ctaLabel: "பதிவிடவும் →",
        accentClass: "bg-[#FCECE4] text-tertiary",
      },
      {
        id: "rewards",
        emoji: "🏆",
        title: "பரிசுகள் மற்றும் சான்றிதழ்",
        description:
          "தினமும் நாணயங்கள், Rest Shields மற்றும் மாதாந்திர சான்றிதழைப் பெற்று WhatsApp-இல் பகிருங்கள்.",
        example: "எ.கா. \"14-Day Streak • PNG\"",
        href: "/rewards",
        ctaLabel: "பார்க்கவும் →",
        accentClass: "bg-saffron-soft text-secondary",
      },
    ],
  },
  hinglish: {
    pageTitle: "Sangini Kaise Use Karein?",
    pageSubtitle: "Sirf 5 simple visual cards mein seekhein",
    listenLabel: "Listen",
    cards: [
      {
        id: "rasoi",
        emoji: "🍽️",
        title: "Aaj Ki Rasoi (Daily Meals & Thali)",
        description:
          "Season, Tithi aur Jain / Swaminarayan / Veg / Non-Veg filter ke saath Breakfast, Tiffin, Lunch Thali, Snacks, Dinner & Dessert chunein aur WhatsApp Family Poll bhejein.",
        example: "Example: \"Lunch Thali → Family Poll → WhatsApp\"",
        href: "/rasoi",
        ctaLabel: "Try Now →",
        accentClass: "bg-saffron-soft text-secondary",
      },
      {
        id: "hisab",
        emoji: "🎤",
        title: "Voice Ghar Hisab (Bolkar Likhein)",
        description:
          "Green mic tap karke doodh, sabzi, maid leave ya laundry bolkar save karein. Kisi bhi vendor name par tap karke timestamped tally dekhein.",
        example: "Example: \"2 liter doodh ₹130\" ya \"Kamlabai aaj chutti par che\"",
        href: "/hisab",
        ctaLabel: "Try Now →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "organizer",
        emoji: "📸",
        title: "AI Room Organizer (1 Photo Makeover)",
        description:
          "Messy kitchen shelf ki photo click/select karein aur Before/After slider ke saath 3 practical organizing steps paayein.",
        example: "Example: \"Kitchen Shelf photo → Organize\"",
        href: "/organizer",
        ctaLabel: "Try Now →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "hunar",
        emoji: "✨",
        title: "Mera Hunar (24-Hour Story)",
        description:
          "3 tabs: Meri Kala (hobby), Gyan & Seva (free tips), aur Kamai (selling). Har post mein Name, City, Contact & Comments ko Private/Public rakh sakte hain.",
        example: "Example: \"Methi Khakhra ₹180 • 24h Story\"",
        href: "/hunar",
        ctaLabel: "Try Now →",
        accentClass: "bg-[#FCECE4] text-tertiary",
      },
      {
        id: "rewards",
        emoji: "🏆",
        title: "Inam & Pride Certificates",
        description:
          "Daily coins, Rest Day Shields aur badges jeetein. Apna personalized Monthly Pride Certificate download karke WhatsApp par share karein.",
        example: "Example: \"14-Day Streak • Download PNG\"",
        href: "/rewards",
        ctaLabel: "Try Now →",
        accentClass: "bg-saffron-soft text-secondary",
      },
    ],
  },
  en: {
    pageTitle: "How to Use Sangini",
    pageSubtitle: "5 simple cards to get started quickly",
    listenLabel: "Listen",
    cards: [
      {
        id: "rasoi",
        emoji: "🍽️",
        title: "Aaj Ki Rasoi (Daily Meals & Thali)",
        description:
          "Pick Breakfast, Tiffin, Lunch Thali, Snacks, Dinner, or Dessert filtered by Season, Tithi, and Jain / Swaminarayan / Veg / Non-Veg rules — and send a WhatsApp Family Poll.",
        example: "Example: \"Lunch Thali → Family Poll → WhatsApp\"",
        href: "/rasoi",
        ctaLabel: "Try Now →",
        accentClass: "bg-saffron-soft text-secondary",
      },
      {
        id: "hisab",
        emoji: "🎤",
        title: "Voice Ghar Hisab (Speak Your Expenses)",
        description:
          "Tap the green mic to log Milk, Veggies, Maid leave, or Laundry in 1 line. Tap any vendor name in Ghar Hisab to view a timestamped tally sheet.",
        example: "Example: \"2 liter doodh ₹130\" or \"Kamlabai aaj chutti par che\"",
        href: "/hisab",
        ctaLabel: "Try Now →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "organizer",
        emoji: "📸",
        title: "AI Room Organizer (1 Photo Makeover)",
        description:
          "Snap a photo of a messy kitchen shelf (or pick a sample) to get an interactive Before/After layout and 3 practical organizing steps.",
        example: "Example: \"Kitchen Shelf photo → Organize\"",
        href: "/organizer",
        ctaLabel: "Try Now →",
        accentClass: "bg-mint-soft text-primary",
      },
      {
        id: "hunar",
        emoji: "✨",
        title: "Mera Hunar (24-Hour Story)",
        description:
          "Share across 3 tabs: Meri Kala (hobby showcase), Gyan & Seva (free tips), and Kamai (optional selling) with per-post Public/Private controls.",
        example: "Example: \"Homemade Khakhra ₹180 • 24h Story\"",
        href: "/hunar",
        ctaLabel: "Try Now →",
        accentClass: "bg-[#FCECE4] text-tertiary",
      },
      {
        id: "rewards",
        emoji: "🏆",
        title: "Inam & Pride Certificates",
        description:
          "Earn daily coins, forgiving Rest Day Shields, and badges — and download/share your personalized Monthly Pride Certificate on WhatsApp.",
        example: "Example: \"14-Day Streak • Download PNG\"",
        href: "/rewards",
        ctaLabel: "Try Now →",
        accentClass: "bg-saffron-soft text-secondary",
      },
    ],
  },
};
