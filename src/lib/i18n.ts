import type { ExpenseCategory, LanguageCode } from "@/types/sangini";

export interface LangPack {
  greeting: (firstName: string) => string;
  languageSwitched: string;
  expenseSaved: (amount: number, category: ExpenseCategory) => string;
  maidNoteTag: string;
  maidNoteReply: string;
  noteTag: string;
  noteReply: (text: string) => string;
  learningStageReply: string;
  voiceHelperReply: string;
  howToSpeakLabel: string;
  voiceChips: string[];
  listeningLabel: string;
  voiceFallback: string;
}

export const LANG_PACKS: Record<LanguageCode, LangPack> = {
  gu: {
    greeting: (name) => `નમસ્તે ${name}! હું તમારી સંગીની છું. હું તમને કેવી રીતે મદદ કરું?`,
    languageSwitched: "હવે હું ગુજરાતીમાં વાત કરીશ.",
    expenseSaved: (amt, cat) =>
      `₹${amt} ${cat} માં સેવ થઈ ગયા છે. મહિનાનો કુલ હિસાબ અપડેટ થયો છે!`,
    maidNoteTag: "કામવાળી હાજરી નોંધાઈ",
    maidNoteReply: "નોંધાઈ ગયું! આ રજા તમારા માસિક હિસાબમાં સાચવી લીધી છે.",
    noteTag: "ઘરની નોંધ",
    noteReply: (text) => `બરાબર! મેં "${text}" તમારી સંગીની ડાયરીમાં નોંધી લીધું છે.`,
    learningStageReply:
      "માફ કરજો, હું હજુ શીખી રહી છું 🌸 અત્યારે હું ફક્ત આજની રસોઈ, ઘરનો હિસાબ, રૂમ ઓર્ગેનાઈઝર અને મેરા હુનર માં જ તમારી મદદ કરી શકું છું. નવા ફીચર્સ આવશે એટલે હું તમને સૌથી પહેલા જણાવીશ!",
    voiceHelperReply:
      "મને બરાબર સંભળાયું નહીં 🌸 હિસાબ લખવા માટે આ રીતે બોલી જુઓ (અથવા નીચેના ઉદાહરણ પર ટેપ કરો):",
    howToSpeakLabel: "💡 કેવી રીતે બોલવું? (How to Speak)",
    voiceChips: ["2L દૂધ 130 રૂપિયા", "કમલાબાઈ આજે રજા પર છે", "શાકભાજી 95 રૂપિયા"],
    listeningLabel: "ગુજરાતીમાં સાંભળી રહી છું...",
    voiceFallback: "માઈક બંધ છે — નીચે આપેલી વોઈસ ચિપ પર ટેપ કરો!",
  },
  hi: {
    greeting: (name) => `नमस्ते ${name}! मैं आपकी संगीनी हूँ। बताइए, क्या मदद करूँ?`,
    languageSwitched: "अब मैं हिन्दी में बात करूँगी।",
    expenseSaved: (amt, cat) =>
      `₹${amt} ${cat} में सेव हो गए हैं। महीने का कुल हिसाब अपडेट हो गया!`,
    maidNoteTag: "कामवाली की छुट्टी दर्ज",
    maidNoteReply: "नोट कर लिया! यह छुट्टी मैंने आपके मासिक रिकॉर्ड में सेव कर दी है।",
    noteTag: "घर की डायरी",
    noteReply: (text) => `ठीक है! मैंने "${text}" आपकी संगीनी डायरी में लिख लिया है।`,
    learningStageReply:
      "माफ़ कीजिए, मैं अभी सीख रही हूँ 🌸 अभी मैं सिर्फ़ आज की रसोई, घर का हिसाब, रूम ऑर्गनाइज़र और मेरा हुनर में ही आपकी मदद कर सकती हूँ। नए अपडेट्स आते ही मैं आपको ज़रूर बताऊँगी!",
    voiceHelperReply:
      "मुझे ठीक से सुनाई नहीं दिया 🌸 हिसाब लिखने के लिए ऐसे बोलकर देखें (या नीचे दिए उदाहरण पर टैप करें):",
    howToSpeakLabel: "💡 कैसे बोलें? (How to Speak)",
    voiceChips: ["2L दूध 130 रुपये", "कमलाबाई आज छुट्टी पर है", "सब्जी 95 रुपये"],
    listeningLabel: "हिन्दी में सुन रही हूँ...",
    voiceFallback: "माइक अनुमति बंद है — नीचे दी गई चिप पर टैप करें!",
  },
  mr: {
    greeting: (name) => `नमस्कार ${name}! मी तुमची संगीनी आहे. मी तुम्हाला कशी मदत करू?`,
    languageSwitched: "आता मी मराठीत बोलेन.",
    expenseSaved: (amt, cat) =>
      `₹${amt} ${cat} मध्ये जतन झाले आहेत. महिन्याचा एकूण खर्च अपडेट झाला!`,
    maidNoteTag: "मावशींची सुट्टी नोंदवली",
    maidNoteReply: "नोंद झाले! ही सुट्टी तुमच्या मासिक हिशोबात जतन केली आहे.",
    noteTag: "घरातील नोंद",
    noteReply: (text) => `छान! मी "${text}" तुमच्या संगीनी डायरीत नोंदवले आहे.`,
    learningStageReply:
      "माफ करा, मी अजून शिकत आहे 🌸 सध्या मी फक्त आजची रसोई, घराचा हिशोब, रूम ऑर्गनायझर आणि मेरा हुनर यातच मदत करू शकते. नवीन फीचर्स येताच मी तुम्हाला नक्की सांगेन!",
    voiceHelperReply:
      "मला नीट ऐकू आले नाही 🌸 खर्च लिहिण्यासाठी असे बोलून पहा (किंवा खालील उदाहरणावर टॅप करा):",
    howToSpeakLabel: "💡 कसे बोलावे? (How to Speak)",
    voiceChips: ["2L दूध 130 रुपये", "कमलाबाई आज सुट्टीवर आहेत", "भाजी 95 रुपये"],
    listeningLabel: "मराठीत ऐकत आहे...",
    voiceFallback: "माइक परवानगी नाही — खालील चिपवर टॅप करा!",
  },
  ta: {
    greeting: (name) => `வணக்கம் ${name}! நான் உங்கள் சங்கீனி. எப்படி உதவட்டும்?`,
    languageSwitched: "இனி நான் தமிழில் பேசுவேன்.",
    expenseSaved: (amt, cat) =>
      `₹${amt} ${cat} பிரிவில் சேமிக்கப்பட்டது. மாத கணக்கு புதுப்பிக்கப்பட்டது!`,
    maidNoteTag: "பணிப்பெண் விடுமுறை",
    maidNoteReply: "குறித்துக்கொண்டேன்! இந்த விடுமுறை மாத கணக்கில் சேமிக்கப்பட்டுள்ளது.",
    noteTag: "வீட்டுக் குறிப்பு",
    noteReply: (text) => `சரி! "${text}" என்பதை உங்கள் சங்கீனி குறிப்பேட்டில் சேமித்துவிட்டேன்.`,
    learningStageReply:
      "மன்னிக்கவும், நான் இன்னும் கற்றுக்கொண்டு இருக்கிறேன் 🌸 இப்போது சமையல், வீட்டு கணக்கு, அறை ஒழுங்கமைப்பு மற்றும் மேரா ஹுனர் ஆகியவற்றில் மட்டுமே உதவ முடியும்!",
    voiceHelperReply:
      "தொகை சரியாகக் கேட்கவில்லை 🌸 கணக்கு எழுத இதுபோல் பேசிப் பாருங்கள் (அல்லது கீழே உள்ளதைத் தட்டவும்):",
    howToSpeakLabel: "💡 எப்படி பேசுவது? (How to Speak)",
    voiceChips: ["2L பால் 130 ரூபாய்", "வேலைக்காரி இன்று விடுமுறை", "காய்கறி 95 ரூபாய்"],
    listeningLabel: "தமிழில் கேட்கிறேன்...",
    voiceFallback: "மைக் அனுமதி இல்லை — கீழே உள்ள சிப்பைத் தட்டவும்!",
  },
  hinglish: {
    greeting: (name) => `Namaste ${name}! Main aapki Sangini hoon. Boliye, kya madad karoon?`,
    languageSwitched: "Ab main Hinglish mein baat karungi.",
    expenseSaved: (amt, cat) =>
      `₹${amt} ${cat} mein save ho gaye! Mahine ka total update ho gaya.`,
    maidNoteTag: "Maid Leave Logged",
    maidNoteReply: "Noted! Ye chhutti maine aapke monthly record mein save kar li hai.",
    noteTag: "Household Note",
    noteReply: (text) => `Got it! Maine "${text}" aapki Sangini diary mein likh liya.`,
    learningStageReply:
      "Maaf kijiye, main abhi seekh rahi hoon 🌸 Abhi main sirf Aaj Ki Rasoi, Ghar Hisab, Room Organizer aur Mera Hunar mein hi madad kar sakti hoon. Naye features aate hi aapko sabse pehle bataungi!",
    voiceHelperReply:
      "Mujhe amount theek se samajh nahi aaya 🌸 Hisab likhne ke liye aise bol kar dekhiye (ya neeche tap karein):",
    howToSpeakLabel: "💡 Kaise Bolein? (How to Speak)",
    voiceChips: ["2L Doodh 130 rupiya", "Kamlabai aaj rja par che", "Shakbhaji 95 rupiya"],
    listeningLabel: "Sun rahi hoon...",
    voiceFallback: "Mic permission blocked — tap a quick voice chip below!",
  },
  en: {
    greeting: (name) => `Hello ${name}! I am Sangini, your everyday home companion.`,
    languageSwitched: "I will now speak in English.",
    expenseSaved: (amt, cat) =>
      `Saved ₹${amt} under ${cat}. Your monthly total has been updated!`,
    maidNoteTag: "Maid Attendance Logged",
    maidNoteReply:
      "Noted! I saved this maid leave in your monthly record so you remember at salary time.",
    noteTag: "Household Note",
    noteReply: (text) => `Got it! I noted "${text}" in your Sangini diary.`,
    learningStageReply:
      "I'm still in my learning stage 🌸 Right now I can only help you with daily meals, Ghar Hisab, room organizing, and Mera Hunar—but I will notify you as soon as I learn new skills!",
    voiceHelperReply:
      "I didn't quite catch the amount 🌸 Try speaking like these examples (or tap one below to test):",
    howToSpeakLabel: "💡 How to Speak",
    voiceChips: ["2L Milk 130 rupees", "Maid on leave today", "Vegetables 95 rupees"],
    listeningLabel: "Listening in English...",
    voiceFallback: "Mic permission blocked — tap a quick voice chip below!",
  },
};

/** Offline multilingual parser supporting core modules + graceful "Learning Stage" fallback */
export function parseMultilingualInput(
  input: string,
  language: LanguageCode
): {
  kind: "expense" | "note" | "fallback" | "voice_helper";
  title: string;
  amount?: number;
  category?: ExpenseCategory;
  noteTag?: string;
  replyText: string;
} {
  const pack = LANG_PACKS[language] || LANG_PACKS.en;
  const lower = input.toLowerCase().trim();

  if (!lower) {
    return {
      kind: "voice_helper",
      title: "",
      replyText: pack.voiceHelperReply,
    };
  }

  // 1. Maid / leave keywords across languages
  const leaveKeywords = [
    "rja",
    "raja",
    "leave",
    "chhutti",
    "nahi aavi",
    "absent",
    "kamlabai",
    "sunita",
    "maid",
    "રજા",
    "કામવાળી",
    "કમલાબાઈ",
    "छुट्टी",
    "कमलाबाई",
    "सुट्टी",
    "मावशी",
    "விடுமுறை",
    "வேலைக்காரி",
  ];
  if (leaveKeywords.some((k) => lower.includes(k))) {
    return {
      kind: "note",
      title: input.trim(),
      noteTag: pack.maidNoteTag,
      replyText: pack.maidNoteReply,
    };
  }

  // 2. Extract amount number (expense entry)
  const matches = input.match(/\d+(?:\.\d+)?/g) || [];
  let amount = 0;
  if (matches.length >= 2) {
    amount = Math.max(...matches.map((m) => Number(m)));
  } else if (matches.length === 1) {
    amount = Number(matches[0]);
  }

  let category: ExpenseCategory = "Other";
  if (["doodh", "milk", "દૂધ", "दूध", "பால்"].some((k) => lower.includes(k))) {
    category = "Milk";
  } else if (
    ["kirana", "dal", "tel", "oil", "atta", "sabudana", "sugar", "કરિયાણું", "किराना"].some((k) =>
      lower.includes(k)
    )
  ) {
    category = "Kirana";
  } else if (["maid", "bai", "didi", "pagaar", "પગાર", "वेतन"].some((k) => lower.includes(k))) {
    category = "Maid";
  } else if (
    ["shak", "veg", "sabji", "bhindi", "tomato", "શાક", "सब्जी", "भाजी", "காய்கறி"].some((k) =>
      lower.includes(k)
    )
  ) {
    category = "Veggies";
  } else if (["bill", "light", "gas", "recharge", "બિલ", "बिल"].some((k) => lower.includes(k))) {
    category = "Bills";
  }

  if (amount > 0) {
    const rounded = Math.round(amount);
    return {
      kind: "expense",
      title: input.trim(),
      amount: rounded,
      category,
      replyText: pack.expenseSaved(rounded, category),
    };
  }

  // 2b. Incomplete expense / hisab attempt (keyword present, NO number!) -> Show Voice Example Helper Card
  const incompleteExpenseKeywords = [
    "doodh",
    "milk",
    "kirana",
    "sabzi",
    "shak",
    "shakbhaji",
    "hisab",
    "kharch",
    "laundry",
    "presswala",
    "kapda",
    "bill",
    "batata",
    "tameta",
    "દૂધ",
    "હિસાબ",
    "શાક",
    "ખર્ચ",
    "दूध",
    "हिसाब",
    "सब्जी",
    "खर्च",
    "पैसे",
    "रुपये",
    "રૂપિયા",
  ];
  if (incompleteExpenseKeywords.some((k) => lower.includes(k))) {
    return {
      kind: "voice_helper",
      title: input.trim(),
      replyText: pack.voiceHelperReply,
    };
  }

  // 3. Recognized core module topic (note / diary save)
  const coreKeywords = [
    "rasoi",
    "khana",
    "lunch",
    "dinner",
    "breakfast",
    "tiffin",
    "recipe",
    "thali",
    "sabzi",
    "shak",
    "hisab",
    "expense",
    "budget",
    "vendor",
    "organizer",
    "clean",
    "shelf",
    "kitchen",
    "hunar",
    "story",
    "reward",
    "coin",
    "period",
    "wellness",
    "reminder",
    "note",
    "list",
    "રસોઈ",
    "હિસાબ",
    "હુનર",
    "रसोई",
    "हिसाब",
    "हुनर",
  ];
  if (coreKeywords.some((k) => lower.includes(k))) {
    return {
      kind: "note",
      title: input.trim(),
      noteTag: pack.noteTag,
      replyText: pack.noteReply(input.trim()),
    };
  }

  // 4. Open-ended / out-of-scope query -> Graceful "Learning Stage" fallback
  return {
    kind: "fallback",
    title: input.trim(),
    replyText: pack.learningStageReply,
  };
}
