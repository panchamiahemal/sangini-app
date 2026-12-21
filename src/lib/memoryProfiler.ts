import type { FamilyMember, FamilyRelation, LanguageCode } from "@/types/sangini";

export interface MemoryFieldSpec {
  key: keyof FamilyMember;
  label: string;
  labelGu: string;
  benefitEn: string;
  benefitGu: string;
  benefitHi: string;
}

export const MEMORY_FIELD_SPECS: MemoryFieldSpec[] = [
  {
    key: "birthDate",
    label: "Date of Birth",
    labelGu: "જન્મ તારીખ (DOB)",
    benefitEn:
      "Helps me send you a 3-day advance birthday reminder and simple gift ideas.",
    benefitGu:
      "જન્મદિવસના ૩ દિવસ પહેલા તમને યાદ અપાવવા અને સરસ ગિફ્ટ આઈડિયા આપવા માટે.",
    benefitHi:
      "जन्मदिन से 3 दिन पहले आपको याद दिलाने और अच्छे गिफ्ट आइडिया देने के लिए।",
  },
  {
    key: "favoriteSweet",
    label: "Favorite Sweet",
    labelGu: "મનપસંદ મીઠાઈ",
    benefitEn:
      "Helps me suggest special festival treats and birthday surprises they actually love.",
    benefitGu:
      "તહેવાર કે જન્મદિવસ પર તેમની પસંદની મીઠાઈ અને સરપ્રાઈઝ સૂચવવા માટે.",
    benefitHi:
      "त्योहार या जन्मदिन पर उनकी पसंद की मिठाई और सरप्राइज़ सुझाने के लिए।",
  },
  {
    key: "favoriteColor",
    label: "Favorite Color",
    labelGu: "મનપસંદ રંગ",
    benefitEn:
      "Makes picking festival clothes, decor, and thoughtful gifts effortless for you.",
    benefitGu:
      "તહેવારના કપડાં, સજાવટ અને ગિફ્ટ પસંદ કરવામાં તમને સરળતા રહે તે માટે.",
    benefitHi:
      "त्योहार के कपड़े, सजावट और गिफ्ट चुनने में आपको आसानी हो इसके लिए।",
  },
  {
    key: "favoriteActivity",
    label: "Favorite Activity / Hobby",
    labelGu: "મનપસંદ પ્રવૃત્તિ / શોખ",
    benefitEn:
      "Helps me plan fun weekend family time and meaningful outing ideas.",
    benefitGu:
      "વીકએન્ડ પર પરિવાર સાથે મજેદાર સમય અને પ્રવૃત્તિઓનું પ્લાનિંગ કરવા માટે.",
    benefitHi:
      "वीकेंड पर परिवार के साथ मज़ेदार समय और एक्टिविटी प्लान करने के लिए।",
  },
  {
    key: "specialTalent",
    label: "Special Talent / Skill",
    labelGu: "ખાસ આવડત / ટેલેન્ટ",
    benefitEn:
      "Lets me remember and celebrate their unique talent on special family days.",
    benefitGu:
      "ખાસ દિવસો પર તેમની આવડતને યાદ રાખીને પ્રોત્સાહન આપવા માટે.",
    benefitHi:
      "खास दिनों पर उनके हुनर को याद रखकर प्रोत्साहन देने के लिए।",
  },
  {
    key: "favoriteGame",
    label: "Favorite Game / Sport",
    labelGu: "મનપસંદ રમત",
    benefitEn:
      "Helps me suggest fun family games and gift ideas for holidays.",
    benefitGu:
      "રજાઓમાં પરિવાર સાથે રમવા માટે અને ગિફ્ટ પસંદ કરવા માટે.",
    benefitHi:
      "छुट्टियों में परिवार के साथ खेलने और गिफ्ट चुनने के लिए।",
  },
  {
    key: "favoriteSong",
    label: "Favorite Song / Music",
    labelGu: "મનપસંદ ગીત / સંગીત",
    benefitEn:
      "Great for creating warm mood playlists on family celebrations.",
    benefitGu:
      "પરિવારના ખાસ પ્રસંગો પર મનગમતું સંગીત વગાડવા માટે.",
    benefitHi:
      "परिवार के खास मौकों पर मनपसंद संगीत चुनने के लिए।",
  },
  {
    key: "favoriteMovie",
    label: "Favorite Movie",
    labelGu: "મનપસંદ ફિલ્મ",
    benefitEn:
      "Makes planning cozy Sunday family movie nights quick and fun.",
    benefitGu:
      "રવિવારની ફેમિલી મૂવી નાઈટનું આયોજન સરળ બનાવવા માટે.",
    benefitHi:
      "रविवार की फैमिली मूवी नाइट प्लान करना आसान बनाने के लिए।",
  },
  {
    key: "favoritePlace",
    label: "Favorite Place / Outing",
    labelGu: "મનપસંદ જગ્યા",
    benefitEn:
      "Helps me remind you of their favorite outing spot on holidays.",
    benefitGu:
      "રજાઓમાં તેમની મનપસંદ ફરવાની જગ્યા યાદ અપાવવા માટે.",
    benefitHi:
      "छुट्टियों में उनकी पसंद की घूमने की जगह याद दिलाने के लिए।",
  },
  {
    key: "favoriteBooks",
    label: "Favorite Books",
    labelGu: "મનપસંદ પુસ્તકો",
    benefitEn:
      "Useful when picking thoughtful reading gifts for birthdays.",
    benefitGu:
      "જન્મદિવસ પર સારું પુસ્તક ભેટ આપવા માટે ઉપયોગી.",
    benefitHi:
      "जन्मदिन पर अच्छी किताब उपहार में देने के लिए उपयोगी।",
  },
  {
    key: "contactNumber",
    label: "Contact Number",
    labelGu: "મોબાઈલ નંબર",
    benefitEn:
      "Keeps emergency and quick WhatsApp calling handy inside your phone.",
    benefitGu:
      "જરૂરિયાતના સમયે તરત સંપર્ક અને WhatsApp માટે તમારા ફોનમાં સુરક્ષિત.",
    benefitHi:
      "जरूरत के समय तुरंत संपर्क और WhatsApp के लिए आपके फोन में सुरक्षित।",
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
} | null {
  for (const member of members) {
    for (const spec of MEMORY_FIELD_SPECS) {
      const val = member[spec.key];
      const isEmpty = !val || String(val).trim().length === 0 || String(val).trim().toLowerCase() === "none";
      if (isEmpty) {
        const relationLabel = formatRelationLabel(member.relation, member.gender);
        const isGu = lang === "gu" || lang === "gujlish";
        const isHi = lang === "hi" || lang === "hinglish";

        const privacyNote = isGu
          ? "તમારી માહિતી ફક્ત તમારા ફોનમાં જ સુરક્ષિત રહે છે."
          : isHi
          ? "आपकी जानकारी सिर्फ़ आपके फ़ोन में ही सुरक्षित रहती है।"
          : "Your data stays private on your phone only.";

        const benefitNote = isGu
          ? spec.benefitGu
          : isHi
          ? spec.benefitHi
          : spec.benefitEn;

        const fieldLabel = isGu ? spec.labelGu : spec.label;

        const promptText = isGu
          ? `${member.name} (${relationLabel}) ની ${spec.labelGu} શું છે?`
          : isHi
          ? `${member.name} (${relationLabel}) की ${spec.label} क्या है?`
          : `What is ${member.name}'s (${relationLabel}) ${spec.label}?`;

        return {
          memberId: member.id,
          memberName: member.name,
          relationLabel,
          fieldKey: spec.key,
          fieldLabel,
          privacyNote,
          benefitNote,
          promptText,
        };
      }
    }
  }
  return null;
}
