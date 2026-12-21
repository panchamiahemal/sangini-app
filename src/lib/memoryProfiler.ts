import type { FamilyMember, FamilyRelation, LanguageCode } from "@/types/sangini";

export interface MemoryFieldSpec {
  key: keyof FamilyMember;
  label: string;
  labelGu: string;
  labelGujlish: string;
  labelHi: string;
  labelHinglish: string;
  selfQuestionGu?: string;
  selfQuestionGujlish?: string;
  selfQuestionHi?: string;
  selfQuestionHinglish?: string;
  selfQuestionEn?: string;
  benefitEn: string;
  benefitGu: string;
  benefitHi: string;
}

export const MEMORY_FIELD_SPECS: MemoryFieldSpec[] = [
  {
    key: "favoriteActivity",
    label: "Favorite Activity / Hobby",
    labelGu: "મનપસંદ એક્ટિવિટી કે શોખ",
    labelGujlish: "manpasand activities ke shokh",
    labelHi: "मनपसंद एक्टिविटी या शौक",
    labelHinglish: "manpasand activities ya hobby",
    selfQuestionGu: "તમારી મનપસંદ એક્ટિવિટી કે શોખ શું છે?",
    selfQuestionGujlish: "Tamari manpasand activities ke shokh su chhe?",
    selfQuestionHi: "आपकी मनपसंद एक्टिविटी या शौक क्या है?",
    selfQuestionHinglish: "Aapki manpasand activities ya hobby kya hai?",
    selfQuestionEn: "What are your favorite activities or hobbies?",
    benefitEn:
      "By sharing this, I can give special ideas for your free time and Mera Hunar, and you will earn 15 coins.",
    benefitGu:
      "આ જણાવવાથી હું તમારા ફ્રી ટાઈમ અને મેરા હુનર માટે ખાસ આઈડિયા આપી શકીશ, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "यह बताने से मैं आपके फ्री टाइम और मेरा हुनर के लिए खास आइडिया दे सकूँगी, और आपको 15 कॉइन्स मिलेंगे।",
  },
  {
    key: "birthDate",
    label: "Date of Birth",
    labelGu: "જન્મ તારીખ",
    labelGujlish: "janma tarikh",
    labelHi: "जन्म तारीख",
    labelHinglish: "date of birth",
    selfQuestionGu: "તમારી જન્મ તારીખ કઈ છે?",
    selfQuestionGujlish: "Tamari janma tarikh kai chhe?",
    selfQuestionHi: "आपकी जन्म तारीख कौन सी है?",
    selfQuestionHinglish: "Aapki date of birth kya hai?",
    selfQuestionEn: "What is your date of birth?",
    benefitEn:
      "Helps me send you a 3-day advance birthday reminder and simple gift ideas, and you will earn 15 coins.",
    benefitGu:
      "જન્મદિવસના ૩ દિવસ પહેલા તમને યાદ અપાવવા અને સરસ ગિફ્ટ આઈડિયા આપવા માટે, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "जन्मदिन से 3 दिन पहले आपको याद दिलाने और अच्छे गिफ्ट आइडिया देने के लिए, और आपको 15 कॉइन्स मिलेंगे।",
  },
  {
    key: "favoriteSweet",
    label: "Favorite Sweet",
    labelGu: "મનપસંદ મીઠાઈ",
    labelGujlish: "manpasand mithai",
    labelHi: "मनपसंद मिठाई",
    labelHinglish: "manpasand mithai",
    selfQuestionGu: "તમારી મનપસંદ મીઠાઈ કઈ છે?",
    selfQuestionGujlish: "Tamari manpasand mithai kai chhe?",
    selfQuestionHi: "आपकी मनपसंद मिठाई कौन सी है?",
    selfQuestionHinglish: "Aapki manpasand mithai kya hai?",
    selfQuestionEn: "What is your favorite sweet?",
    benefitEn:
      "Helps me suggest special festival treats and birthday surprises, and you will earn 15 coins.",
    benefitGu:
      "તહેવાર કે જન્મદિવસ પર મનપસંદ મીઠાઈ અને સરપ્રાઈઝ સૂચવવા માટે, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "त्योहार या जन्मदिन पर पसंद की मिठाई और सरप्राइज़ सुझाने के लिए, और आपको 15 कॉइन्स मिलेंगे।",
  },
  {
    key: "favoriteColor",
    label: "Favorite Color",
    labelGu: "મનપસંદ રંગ",
    labelGujlish: "manpasand rang",
    labelHi: "मनपसंद रंग",
    labelHinglish: "manpasand colour",
    selfQuestionGu: "તમારો મનપસંદ રંગ કયો છે?",
    selfQuestionGujlish: "Tamaro manpasand rang kayo chhe?",
    selfQuestionHi: "आपका मनपसंद रंग कौन सा है?",
    selfQuestionHinglish: "Aapka manpasand colour kaun sa hai?",
    selfQuestionEn: "What is your favorite color?",
    benefitEn:
      "Makes picking festival clothes, decor, and thoughtful gifts effortless, and you will earn 15 coins.",
    benefitGu:
      "તહેવારના કપડાં, સજાવટ અને ગિફ્ટ પસંદ કરવામાં તમને સરળતા રહે તે માટે, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "त्योहार के कपड़े, सजावट और गिफ्ट चुनने में आपको आसानी हो इसके लिए, और आपको 15 कॉइन्स मिलेंगे।",
  },
  {
    key: "specialTalent",
    label: "Special Talent / Skill",
    labelGu: "ખાસ આવડત કે ટેલેન્ટ",
    labelGujlish: "khas aavdat ke talent",
    labelHi: "खास हुनर या टैलेंट",
    labelHinglish: "special talent ya skill",
    selfQuestionGu: "તમારી ખાસ આવડત કે ટેલેન્ટ શું છે?",
    selfQuestionGujlish: "Tamari khas aavdat ke talent su chhe?",
    selfQuestionHi: "आपका खास हुनर या टैलेंट क्या है?",
    selfQuestionHinglish: "Aapka special talent ya skill kya hai?",
    selfQuestionEn: "What is your special talent or skill?",
    benefitEn:
      "Helps me celebrate your unique talent inside Mera Hunar, and you will earn 15 coins.",
    benefitGu:
      "મેરા હુનરમાં તમારી ખાસ આવડતને આગળ વધારવા માટે, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "मेरा हुनर में आपके खास टैलेंट को आगे बढ़ाने के लिए, और आपको 15 कॉइन्स मिलेंगे।",
  },
  {
    key: "favoriteGame",
    label: "Favorite Game / Sport",
    labelGu: "મનપસંદ રમત",
    labelGujlish: "manpasand ramat",
    labelHi: "मनपसंद खेल",
    labelHinglish: "manpasand game",
    benefitEn:
      "Helps me suggest fun family games and holiday gifts, and you will earn 15 coins.",
    benefitGu:
      "રજાઓમાં પરિવાર સાથે રમવા અને ગિફ્ટ પસંદ કરવા માટે, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "छुट्टियों में परिवार के साथ खेलने और गिफ्ट चुनने के लिए, और आपको 15 कॉइन्स मिलेंगे।",
  },
  {
    key: "favoriteSong",
    label: "Favorite Song / Music",
    labelGu: "મનપસંદ ગીત કે સંગીત",
    labelGujlish: "manpasand geet",
    labelHi: "मनपसंद गाना या संगीत",
    labelHinglish: "manpasand song",
    benefitEn:
      "Great for warm playlists on family celebrations, and you will earn 15 coins.",
    benefitGu:
      "પરિવારના ખાસ પ્રસંગો પર મનગમતું સંગીત વગાડવા માટે, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "परिवार के खास मौकों पर मनपसंद संगीत चुनने के लिए, और आपको 15 कॉइन्स मिलेंगे।",
  },
  {
    key: "favoriteMovie",
    label: "Favorite Movie",
    labelGu: "મનપસંદ ફિલ્મ",
    labelGujlish: "manpasand film",
    labelHi: "मनपसंद फिल्म",
    labelHinglish: "manpasand movie",
    benefitEn:
      "Makes planning cozy Sunday family movie nights fun, and you will earn 15 coins.",
    benefitGu:
      "રવિવારની ફેમિલી મૂવી નાઈટનું આયોજન સરળ બનાવવા માટે, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "रविवार की फैमिली मूवी नाइट प्लान करने के लिए, और आपको 15 कॉइन्स मिलेंगे।",
  },
  {
    key: "favoritePlace",
    label: "Favorite Place / Outing",
    labelGu: "મનપસંદ ફરવાની જગ્યા",
    labelGujlish: "manpasand jagya",
    labelHi: "मनपसंद घूमने की जगह",
    labelHinglish: "manpasand place",
    benefitEn:
      "Helps me remind you of favorite outing spots on holidays, and you will earn 15 coins.",
    benefitGu:
      "રજાઓમાં મનપસંદ ફરવાની જગ્યા યાદ અપાવવા માટે, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "छुट्टियों में पसंद की घूमने की जगह याद दिलाने के लिए, और आपको 15 कॉइन्स मिलेंगे।",
  },
  {
    key: "favoriteBooks",
    label: "Favorite Books",
    labelGu: "મનપસંદ પુસ્તકો",
    labelGujlish: "manpasand pustako",
    labelHi: "मनपसंद किताबें",
    labelHinglish: "manpasand books",
    benefitEn:
      "Useful when picking thoughtful reading gifts for birthdays, and you will earn 15 coins.",
    benefitGu:
      "જન્મદિવસ પર સારું પુસ્તક ભેટ આપવા માટે ઉપયોગી, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "जन्मदिन पर अच्छी किताब उपहार में देने के लिए उपयोगी, और आपको 15 कॉइन्स मिलेंगे।",
  },
  {
    key: "contactNumber",
    label: "Contact Number",
    labelGu: "મોબાઈલ નંબર",
    labelGujlish: "mobile number",
    labelHi: "मोबाइल नंबर",
    labelHinglish: "mobile number",
    benefitEn:
      "Keeps emergency calling handy inside your phone only, and you will earn 15 coins.",
    benefitGu:
      "જરૂરિયાતના સમયે તરત સંપર્ક માટે તમારા ફોનમાં જ સુરક્ષિત, અને તમને ૧૫ કોઈન્સ મળશે.",
    benefitHi:
      "जरूरत के समय तुरंत संपर्क के लिए आपके फोन में ही सुरक्षित, और आपको 15 कॉइन्स मिलेंगे।",
  },
];

export function formatRelationLabel(
  relation: FamilyRelation,
  gender?: FamilyMember["gender"]
): string {
  if (relation === "self") return "Self";
  if (relation === "spouse") return gender === "Female" ? "Wife" : "Husband";
  if (relation === "child") return gender === "Female" ? "Daughter" : "Son";
  if (relation === "elder")
    return gender === "Male" ? "Father / Elder" : "Mother-in-Law / Elder";
  return relation;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function buildNextMemoryPrompt(
  members: FamilyMember[],
  lang: LanguageCode
): {
  memberId: string;
  memberName: string;
  relationLabel: string;
  fieldKey: keyof FamilyMember;
  fieldLabel: string;
  privacyNote: string;
  benefitNote: string;
  promptText: string;
  spokenFullText: string;
} | null {
  for (const member of members) {
    for (const spec of MEMORY_FIELD_SPECS) {
      const val = member[spec.key];
      const isEmpty =
        !val ||
        String(val).trim().length === 0 ||
        String(val).trim().toLowerCase() === "none";
      if (!isEmpty) continue;

      const isSelf = member.relation === "self";
      const relationLabel = formatRelationLabel(member.relation, member.gender);
      const isGu = lang === "gu";
      const isGujlish = lang === "gujlish";
      const isHi = lang === "hi";
      const isHinglish = lang === "hinglish";

      const privacyNote =
        isGu || isGujlish
          ? "તમારી માહિતી ફક્ત તમારા ફોનમાં જ સુરક્ષિત રહે છે."
          : isHi || isHinglish
          ? "आपकी जानकारी सिर्फ़ आपके फ़ोन में ही सुरक्षित रहती है।"
          : "Your data stays private on your phone only.";

      const benefitNote =
        isGu || isGujlish
          ? spec.benefitGu
          : isHi || isHinglish
          ? spec.benefitHi
          : spec.benefitEn;

      const fieldLabel =
        isGu || isGujlish ? spec.labelGu : isHi || isHinglish ? spec.labelHi : spec.label;

      let promptText = "";
      if (isSelf) {
        if (isGu) {
          promptText = spec.selfQuestionGu || `તમારી ${spec.labelGu} શું છે?`;
        } else if (isGujlish) {
          promptText =
            spec.selfQuestionGujlish || `Tamari ${spec.labelGujlish} su chhe?`;
        } else if (isHi) {
          promptText = spec.selfQuestionHi || `आपकी ${spec.labelHi} क्या है?`;
        } else if (isHinglish) {
          promptText =
            spec.selfQuestionHinglish || `Aapki ${spec.labelHinglish} kya hai?`;
        } else {
          promptText = spec.selfQuestionEn || `What is your ${spec.label.toLowerCase()}?`;
        }
      } else {
        if (isGu) {
          promptText = `${member.name} ની ${spec.labelGu} શું છે?`;
        } else if (isGujlish) {
          promptText = `${member.name} ni ${spec.labelGujlish} su chhe?`;
        } else if (isHi) {
          promptText = `${member.name} की ${spec.labelHi} क्या है?`;
        } else if (isHinglish) {
          promptText = `${member.name} ki ${spec.labelHinglish} kya hai?`;
        } else {
          promptText = `What is ${member.name}'s ${spec.label.toLowerCase()}?`;
        }
      }

      const spokenFullText = `${promptText} ${benefitNote}`;

      return {
        memberId: member.id,
        memberName: member.name,
        relationLabel,
        fieldKey: spec.key,
        fieldLabel,
        privacyNote,
        benefitNote,
        promptText,
        spokenFullText,
      };
    }
  }
  return null;
}
