import type { LanguageCode } from "@/types/sangini";

export function getSpeechLangTag(lang: LanguageCode): string {
  switch (lang) {
    case "gu":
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

/** Pick the best female voice — strictly prefers selected language, never falls back to a male voice */
export function pickFemaleVoice(lang: LanguageCode): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const targetTag = getSpeechLangTag(lang).toLowerCase();
  const langPrefix = targetTag.split("-")[0];

  const byExactLang = voices.filter((v) => v.lang.toLowerCase() === targetTag);
  const byPrefix = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const byIndia = voices.filter((v) => v.lang.toLowerCase().includes("-in"));

  // 1. Exact language + female voice (e.g. Dhwani gu-IN, Swara hi-IN, Neerja en-IN)
  const exactFemale = byExactLang.find(isLikelyFemale);
  if (exactFemale) return exactFemale;

  // 2. Same language prefix + female voice
  const prefixFemale = byPrefix.find(isLikelyFemale);
  if (prefixFemale) return prefixFemale;

  // 3. Exact language non-male voice (e.g. Google ગુજરાતી / Google हिन्दी)
  const exactNonMale = byExactLang.find((v) => !isLikelyMale(v));
  if (exactNonMale) return exactNonMale;

  // 4. Same language prefix non-male voice
  const prefixNonMale = byPrefix.find((v) => !isLikelyMale(v));
  if (prefixNonMale) return prefixNonMale;

  // 5. No female voice installed for this language -> prefer an Indian female voice over a male OS default
  const indiaFemale = byIndia.find(isLikelyFemale);
  if (indiaFemale) return indiaFemale;

  // 6. Any female voice (never fall back to known male voices like David/Mark/Ravi)
  const anyFemale = voices.find(isLikelyFemale);
  if (anyFemale) return anyFemale;

  return voices.find((v) => !isLikelyMale(v)) || null;
}

function performSpeak(text: string, lang: LanguageCode): void {
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const chosenVoice = pickFemaleVoice(lang);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang || getSpeechLangTag(lang);
    } else {
      utterance.lang = getSpeechLangTag(lang);
    }
    // Slightly warmer, gentle female-leaning cadence
    utterance.rate = 0.94;
    utterance.pitch = 1.18;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Gracefully ignore speech synthesis errors on restricted browsers
  }
}

export function speakText(text: string, lang: LanguageCode): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    performSpeak(text, lang);
    return;
  }

  // Some browsers (Chrome/Edge) load voices asynchronously on first call
  let spoken = false;
  const handleVoicesChanged = () => {
    if (spoken) return;
    spoken = true;
    window.speechSynthesis.removeEventListener("voiceschanged", handleVoicesChanged);
    performSpeak(text, lang);
  };
  window.speechSynthesis.addEventListener("voiceschanged", handleVoicesChanged);
  setTimeout(() => {
    if (!spoken) {
      spoken = true;
      window.speechSynthesis.removeEventListener("voiceschanged", handleVoicesChanged);
      performSpeak(text, lang);
    }
  }, 400);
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
