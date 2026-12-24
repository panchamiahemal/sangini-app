import type { VendorGroupIcon } from "@/types/sangini";

export interface HouseholdCategoryEntry {
  id: string;
  english: string;
  localName: string;
  gujarati: string;
}

export interface HouseholdContactGroup {
  id: string;
  english: string;
  localName: string;
  optional?: boolean;
  icon: VendorGroupIcon;
  categories: HouseholdCategoryEntry[];
}

/**
 * Trusted Household Contacts — Expense-only directory.
 * Strictly separate from Home Staff (zero attendance or salary actions).
 * Displaying these predefined categories NEVER auto-creates vendor records.
 */
export const HOUSEHOLD_CONTACT_GROUPS: HouseholdContactGroup[] = [
  {
    id: "daily-needs",
    english: "Daily Needs",
    localName: "Rojinda",
    icon: "milk",
    categories: [
      { id: "milk", english: "Milk", localName: "Doodhwala", gujarati: "દૂધવાળા" },
      { id: "newspaper", english: "Newspaper", localName: "Paperwala", gujarati: "પેપરવાળા" },
      { id: "grocery", english: "Grocery", localName: "Kariyana", gujarati: "કરિયાણા" },
      { id: "vegetables", english: "Vegetables", localName: "Shakbhaji", gujarati: "શાકભાજી" },
      { id: "water-can", english: "Water Can", localName: "Pani No Jug", gujarati: "પાણીનો જગ" },
      { id: "gas-agency", english: "Gas Agency", localName: "Gas Batlo", gujarati: "ગેસ બાટલો" },
      { id: "dairy", english: "Dairy", localName: "Dairy", gujarati: "ડેરી" },
    ],
  },
  {
    id: "repairs",
    english: "Repairs",
    localName: "Ripering",
    icon: "plumber",
    categories: [
      { id: "electrician", english: "Electrician", localName: "Lightwala", gujarati: "લાઈટવાળા" },
      { id: "plumber", english: "Plumber", localName: "Plumber / Nalwala", gujarati: "પ્લમ્બર" },
      { id: "carpenter", english: "Carpenter", localName: "Suthar", gujarati: "સુથાર" },
      { id: "ac-tech", english: "AC Tech", localName: "AC Ripering", gujarati: "AC રિપેરિંગ" },
      { id: "ro-service", english: "RO Service", localName: "RO Filter", gujarati: "RO ફિલ્ટર" },
      { id: "painter", english: "Painter", localName: "Rangwala", gujarati: "રંગવાળા" },
      { id: "pest-control", english: "Pest Control", localName: "Dava Chhantva", gujarati: "પેસ્ટ કંટ્રોલ" },
      { id: "wifi-tech", english: "Wi-Fi Tech", localName: "Net / Wi-Fi", gujarati: "વાઈ-ફાઈ" },
    ],
  },
  {
    id: "domestic-services",
    english: "Domestic Services",
    localName: "Ghar Kaam",
    icon: "laundry",
    categories: [
      { id: "laundry", english: "Laundry", localName: "Dhobi", gujarati: "ધોબી" },
      { id: "ironing", english: "Ironing", localName: "Istriwala", gujarati: "ઈસ્ત્રીવાળા" },
      { id: "tailor", english: "Tailor", localName: "Darji", gujarati: "દરજી" },
      { id: "shoe-repair", english: "Shoe Repair", localName: "Mochi", gujarati: "મોચી" },
    ],
  },
  {
    id: "medical",
    english: "Medical",
    localName: "Dava / Doctor",
    icon: "heart",
    categories: [
      { id: "doctor", english: "Doctor", localName: "Doctor", gujarati: "ડોક્ટર" },
      { id: "specialist", english: "Specialist", localName: "Specialist", gujarati: "સ્પેશિયાલિસ્ટ" },
      { id: "chemist", english: "Chemist", localName: "Medical Store", gujarati: "મેડિકલ સ્ટોર" },
      { id: "lab-test", english: "Lab Test", localName: "Laboratory", gujarati: "લેબોરેટરી" },
      { id: "dentist", english: "Dentist", localName: "Dant Na Doctor", gujarati: "દાંતના ડોક્ટર" },
      { id: "physio", english: "Physio", localName: "Kasrat Na Doctor", gujarati: "ફિઝિયોથેરાપિસ્ટ" },
      { id: "emergency", english: "Emergency", localName: "Ambulance / Hospital", gujarati: "ઈમરજન્સી" },
    ],
  },
  {
    id: "education",
    english: "Education",
    localName: "Bhantar",
    icon: "book",
    categories: [
      { id: "teacher", english: "Teacher", localName: "Teacher / Saheb", gujarati: "ટીચર" },
      { id: "tutor", english: "Tutor", localName: "Tuition", gujarati: "ટ્યુશન" },
      { id: "school-van", english: "School Van", localName: "School Van / Rickshaw", gujarati: "સ્કૂલ વાન" },
      { id: "daycare", english: "Daycare", localName: "Daycare", gujarati: "ડે-કેર" },
      { id: "coach", english: "Coach", localName: "Coach", gujarati: "કોચ" },
    ],
  },
  {
    id: "society",
    english: "Society",
    localName: "Optional",
    optional: true,
    icon: "wallet",
    categories: [
      { id: "security", english: "Security", localName: "Watchman", gujarati: "વોચમેન" },
      { id: "society-office", english: "Society Office", localName: "Society Pramukh", gujarati: "સોસાયટી ઓફિસ" },
      { id: "scrap-dealer", english: "Scrap Dealer", localName: "Bhangarwala", gujarati: "ભંગારવાળા" },
    ],
  },
];

export const TOTAL_PREDEFINED_CONTACT_CATEGORIES = HOUSEHOLD_CONTACT_GROUPS.reduce(
  (sum, g) => sum + g.categories.length,
  0
);
