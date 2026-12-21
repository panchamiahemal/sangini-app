import type { LanguageCode } from "@/types/sangini";

/** Always route Hinglish through hi-IN and Gujlish through gu-IN for natural Indian accents */
export function getSpeechLangTag(lang: LanguageCode): string {
  switch (lang) {
    case "gu":
    case "gujlish":
      return "gu-IN";
    case "hi":
    case "hinglish":
      return "hi-IN";
    case "mr":
      return "mr-IN";
    case "ta":
      return "ta-IN";
    case "en":
    default:
      return "en-IN";
  }
}

/** Smart default speaking rate per language */
export function getDefaultRateForLang(lang: LanguageCode): number {
  if (lang === "gu" || lang === "gujlish") return 1.15;
  return 1.05;
}

/** Strip emojis, pictographs, dingbats, arrows & markdown; localize currency symbol before TTS */
export function cleanTextForSpeech(text: string, lang: LanguageCode = "gu"): string {
  const rupeeWord = lang === "en" ? " rupees " : " rupiya ";
  return text
    // Replace ₹ currency symbol with natural spoken word
    .replace(/₹\s*/g, rupeeWord)
    // Remove emojis, pictographs, dingbats, variation selectors, ZWJ
    .replace(
      /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{200D}\u{1F1E6}-\u{1F1FF}]/gu,
      " "
    )
    // Remove markdown headings, bold, italics, code ticks, quotes
    .replace(/[#*_`~>]+/g, " ")
    // Replace slashes & pipes with natural pauses
    .replace(/\s*[\/|]\s*/g, ", ")
    // Replace bullets & arrows
    .replace(/[•·→←↔↑↓✓✔✕✖▸►▪■●]/g, " ")
    // Collapse whitespace
    .replace(/\s+/g, " ")
    .trim();
}

const FEMALE_VOICE_HINTS = [
  "female",
  "woman",
  "heera",
  "neerja",
  "swara",
  "kalpana",
  "kavya",
  "dhwani",
  "aarohi",
  "pallavi",
  "aditi",
  "raveena",
  "lekha",
  "ananya",
  "priya",
  "shruti",
  "aria",
  "zira",
  "samantha",
  "victoria",
  "moira",
  "karen",
  "tessa",
  "veena",
  "isha",
  "sonia",
  "ava",
  "emma",
  "jenny",
  "libby",
  "google uk english female",
];

const MALE_VOICE_HINTS = [
  "male",
  "man",
  "david",
  "mark",
  "ravi",
  "prabhat",
  "hemant",
  "madhur",
  "niranjan",
  "valluvar",
  "manohar",
  "rishi",
  "daniel",
  "george",
  "james",
  "alex",
  "guy",
  "ryan",
];

function isLikelyFemale(voice: SpeechSynthesisVoice): boolean {
  const name = voice.name.toLowerCase();
  if (MALE_VOICE_HINTS.some((hint) => name.includes(hint))) return false;
  return FEMALE_VOICE_HINTS.some((hint) => name.includes(hint));
}

function isLikelyMale(voice: SpeechSynthesisVoice): boolean {
  const name = voice.name.toLowerCase();
  return MALE_VOICE_HINTS.some((hint) => name.includes(hint));
}

/** Return voices filtered for the user's selected language (fallback to Indian voices) */
export function getAvailableVoicesForLang(lang: LanguageCode): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return [];

  const targetTag = getSpeechLangTag(lang).toLowerCase();
  const langPrefix = targetTag.split("-")[0];

  const matched = voices.filter(
    (v) =>
      v.lang.toLowerCase() === targetTag ||
      v.lang.toLowerCase().startsWith(langPrefix)
  );
  if (matched.length > 0) return matched;

  const indian = voices.filter((v) => v.lang.toLowerCase().includes("-in"));
  if (indian.length > 0) return indian;

  return voices.filter((v) => !isLikelyMale(v));
}

/** Pick the best Indian female voice for the selected language */
export function pickFemaleVoice(
  lang: LanguageCode,
  preferredVoiceName?: string
): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  // 0. User explicitly picked a voice in /profile
  if (preferredVoiceName) {
    const chosen = voices.find((v) => v.name === preferredVoiceName);
    if (chosen) return chosen;
  }

  const targetTag = getSpeechLangTag(lang).toLowerCase();
  const langPrefix = targetTag.split("-")[0];

  const byExactLang = voices.filter((v) => v.lang.toLowerCase() === targetTag);
  const byPrefix = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const byIndia = voices.filter((v) => v.lang.toLowerCase().includes("-in"));

  // Prefer Google Gujarati / Google हिन्दी / Neerja / Heera / Swara
  const preferredGoogle = byExactLang.find(
    (v) => v.name.toLowerCase().includes("google") && !isLikelyMale(v)
  );
  if (preferredGoogle) return preferredGoogle;

  // 1. Exact language + female voice
  const exactFemale = byExactLang.find(isLikelyFemale);
  if (exactFemale) return exactFemale;

  // 2. Same language prefix + female voice
  const prefixFemale = byPrefix.find(isLikelyFemale);
  if (prefixFemale) return prefixFemale;

  // 3. Exact language non-male voice
  const exactNonMale = byExactLang.find((v) => !isLikelyMale(v));
  if (exactNonMale) return exactNonMale;

  // 4. Same language prefix non-male voice
  const prefixNonMale = byPrefix.find((v) => !isLikelyMale(v));
  if (prefixNonMale) return prefixNonMale;

  // 5. Indian female voice (strictly over US robotic/male defaults)
  const indiaFemale = byIndia.find(isLikelyFemale);
  if (indiaFemale) return indiaFemale;

  // 6. Any female voice (never pick male voices)
  const anyFemale = voices.find(isLikelyFemale);
  if (anyFemale) return anyFemale;

  return voices.find((v) => !isLikelyMale(v)) || null;
}

export interface SpeakOptions {
  rate?: number;
  voiceName?: string;
}

function performSpeak(text: string, lang: LanguageCode, options?: SpeakOptions): void {
  const cleaned = cleanTextForSpeech(text, lang);
  if (!cleaned) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleaned);
    const chosenVoice = pickFemaleVoice(lang, options?.voiceName);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang || getSpeechLangTag(lang);
    } else {
      utterance.lang = getSpeechLangTag(lang);
    }
    utterance.rate = options?.rate ?? getDefaultRateForLang(lang);
    utterance.pitch = lang === "en" ? 1.05 : 1.08;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Gracefully ignore speech synthesis errors on restricted browsers
  }
}

export function speakText(
  text: string,
  lang: LanguageCode,
  options?: SpeakOptions
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    performSpeak(text, lang, options);
    return;
  }

  // Some browsers (Android Chrome / Edge) load voices asynchronously
  let spoken = false;
  const handleVoicesChanged = () => {
    if (spoken) return;
    spoken = true;
    window.speechSynthesis.removeEventListener("voiceschanged", handleVoicesChanged);
    performSpeak(text, lang, options);
  };
  window.speechSynthesis.addEventListener("voiceschanged", handleVoicesChanged);
  setTimeout(() => {
    if (!spoken) {
      spoken = true;
      window.speechSynthesis.removeEventListener("voiceschanged", handleVoicesChanged);
      performSpeak(text, lang, options);
    }
  }, 450);
}

export function stopSpeaking(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // noop
  }
}

interface SpeechRecognitionResultEvent {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface MinimalSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as {
    SpeechRecognition?: new () => MinimalSpeechRecognition;
    webkitSpeechRecognition?: new () => MinimalSpeechRecognition;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startVoiceRecognition(params: {
  lang: LanguageCode;
  onResult: (transcript: string) => void;
  onError?: (reason: string) => void;
  onEnd?: () => void;
}): () => void {
  if (typeof window === "undefined") {
    params.onError?.("unavailable");
    return () => {};
  }

  const w = window as unknown as {
    SpeechRecognition?: new () => MinimalSpeechRecognition;
    webkitSpeechRecognition?: new () => MinimalSpeechRecognition;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;

  if (!Ctor) {
    params.onError?.("unsupported");
    return () => {};
  }

  try {
    const recognition = new Ctor();
    recognition.lang = getSpeechLangTag(params.lang);
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        params.onResult(transcript);
      }
    };
    recognition.onerror = (event) => {
      params.onError?.(event.error || "error");
    };
    recognition.onend = () => {
      params.onEnd?.();
    };
    recognition.start();

    return () => {
      try {
        recognition.stop();
      } catch {
        // noop
      }
    };
  } catch {
    params.onError?.("failed");
    return () => {};
  }
}
