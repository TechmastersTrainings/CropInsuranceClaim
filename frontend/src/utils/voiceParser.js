// Utilities for multilingual voice guidance (TTS) and spoken transcript parsing (EN / HI / KN)

export const SPEECH_LANG_MAP = {
  en: "en-IN",
  hi: "hi-IN",
  kn: "kn-IN",
};

const DIGIT_WORDS = {
  // English
  zero: "0", oh: "0", o: "0",
  one: "1", won: "1",
  two: "2", to: "2", too: "2",
  three: "3",
  four: "4", for: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8", ate: "8",
  nine: "9",
  // Hindi (Devanagari & transliteration)
  "शून्य": "0", "सिफर": "0", "जीरो": "0", shunya: "0",
  "एक": "1", ek: "1",
  "दो": "2", do: "2",
  "तीन": "3", teen: "3", tin: "3",
  "चार": "4", char: "4",
  "पांच": "5", "पाँच": "5", paanch: "5", panch: "5",
  "छह": "6", "छे": "6", chhah: "6", che: "6",
  "सात": "7", saat: "7", sat: "7",
  "आठ": "8", aath: "8", ath: "8",
  "नौ": "9", nau: "9", no: "9",
  // Kannada (Script & transliteration)
  "ಸೊನ್ನೆ": "0", sonne: "0",
  "ಒಂದು": "1", ondu: "1",
  "ಎರಡು": "2", eradu: "2",
  "ಮೂರು": "3", mooru: "3",
  "ನಾಲ್ಕು": "4", nalku: "4",
  "ಐದು": "5", aidu: "5",
  "ಆರು": "6", aaru: "6",
  "ಏಳು": "7", elu: "7",
  "ಎಂಟು": "8", entu: "8",
  "ಒಂಬತ್ತು": "9", ombattu: "9",
};

const LOCAL_SCRIPT_DIGITS = {
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
  "೦": "0", "೧": "1", "೨": "2", "೩": "3", "೪": "4",
  "೫": "5", "೬": "6", "೭": "7", "೮": "8", "೯": "9",
};

const CROP_ALIASES = [
  { canonical: "Cotton", terms: ["cotton", "kapas", "कपास", "रुई", "ಹತ್ತಿ", "hatti"] },
  { canonical: "Paddy (Rice)", terms: ["paddy", "rice", "dhan", "chawal", "धान", "चावल", "ಭತ್ತ", "ಅಕ್ಕಿ", "bhatta", "akki"] },
  { canonical: "Maize", terms: ["maize", "corn", "makka", "makkai", "मक्का", "भुट्टा", "ಮೆಕ್ಕೆಜೋಳ", "ಜೋಳ", "mekkejola", "jola"] },
  { canonical: "Soybean", terms: ["soybean", "soya", "सोयाबीन", "सोया", "ಸೋಯಾಬೀನ್", "ಸೋಯಾ"] },
  { canonical: "Wheat", terms: ["wheat", "gehu", "gehun", "गेहूं", "गेहूँ", "ಗೋಧಿ", "godhi"] },
  { canonical: "Pulses", terms: ["pulse", "pulses", "dal", "daal", "tur", "toor", "chana", "दाल", "तूर", "चना", "ಬೇಳೆ", "ತೊಗರಿ", "ಕಾಳು", "togari", "bele"] },
  { canonical: "Sugarcane", terms: ["sugarcane", "sugar cane", "ganna", "गन्ना", "ईख", "ಕಬ್ಬು", "kabbu"] },
  { canonical: "Vegetables", terms: ["vegetable", "vegetables", "tomato", "onion", "sabzi", "sabji", "सब्जी", "सब्जियां", "टमाटर", "प्याज", "ತರಕಾರಿ", "ಟೊಮೆಟೊ", "ಈರುಳ್ಳಿ", "tarakari"] },
  { canonical: "Fruits", terms: ["fruit", "fruits", "mango", "banana", "pomegranate", "phal", "फल", "आम", "केला", "ಹಣ್ಣು", "ಮಾವು", "ಬಾಳೆ", "hannu"] },
];

const CONFIRM_WORDS = [
  "yes", "yeah", "yep", "ok", "okay", "confirm", "submit", "register", "correct", "right", "done",
  "हाँ", "हां", "जी", "सही", "ठीक", "पुष्टि", "जमा", "पंजीकरण",
  "ಹೌದು", "ಸರಿ", "ಓಕೆ", "ದೃಢೀಕರಿಸಿ", "ನೋಂದಣಿ",
];

const BACK_WORDS = [
  "go back", "previous", "back",
  "पीछे", "पिछला",
  "ಹಿಂದೆ", "ಹಿಂದಿನ",
];

const REPEAT_WORDS = [
  "repeat", "again", "say again",
  "फिर से", "दोहराएं", "सुनाओ",
  "ಮತ್ತೆ ಹೇಳಿ", "ಪುನರಾವರ್ತಿಸಿ",
];

function normalizeScriptDigits(text) {
  return String(text || "").replace(/[०-९೦-೯]/g, (ch) => LOCAL_SCRIPT_DIGITS[ch] ?? ch);
}

/**
 * Extracts digit strings from spoken multilingual transcripts, including "double 9" / "triple 0".
 */
export function parseSpokenDigits(transcript) {
  const normalized = normalizeScriptDigits(transcript).toLowerCase();
  const tokens = normalized.split(/[\s,.-]+/).filter(Boolean);
  let result = "";
  let repeat = 1;

  for (const token of tokens) {
    if (token === "double") {
      repeat = 2;
      continue;
    }
    if (token === "triple") {
      repeat = 3;
      continue;
    }

    if (/^\d+$/.test(token)) {
      if (repeat > 1 && token.length === 1) {
        result += token.repeat(repeat);
      } else {
        result += token;
      }
      repeat = 1;
      continue;
    }

    if (DIGIT_WORDS[token] !== undefined) {
      result += DIGIT_WORDS[token].repeat(repeat);
      repeat = 1;
    } else {
      repeat = 1;
    }
  }

  return result;
}

/**
 * Extracts an integer or decimal acreage value from spoken English/Hindi/Kannada input.
 */
export function parseSpokenDecimal(transcript) {
  const normalized = normalizeScriptDigits(transcript).toLowerCase().trim();
  const numericMatch = normalized.match(/\d+(\.\d+)?/);
  if (numericMatch) {
    return numericMatch[0];
  }

  if (normalized.includes("साढ़े") || normalized.includes("sadhe")) {
    const baseDigits = parseSpokenDigits(normalized);
    if (baseDigits) return `${parseInt(baseDigits, 10)}.5`;
  }
  if (normalized.includes("अढ़ाई") || normalized.includes("ढाई") || normalized.includes("dhai")) {
    return "2.5";
  }
  if (normalized.includes("डेढ़") || normalized.includes("dedh")) {
    return "1.5";
  }
  if (normalized.includes("half") || normalized.includes("आधा") || normalized.includes("ಅರ್ಧ")) {
    return "0.5";
  }

  if (normalized.includes("point") || normalized.includes("दशमलव") || normalized.includes("ಪಾಯಿಂಟ್")) {
    const parts = normalized.split(/point|दशमलव|ಪಾಯಿಂಟ್/);
    const left = parseSpokenDigits(parts[0]) || "0";
    const right = parseSpokenDigits(parts[1] || "");
    return right ? `${left}.${right}` : left;
  }

  const fallbackDigits = parseSpokenDigits(normalized);
  return fallbackDigits || "";
}

/**
 * Matches a spoken crop phrase to one of the 9 canonical AgriClaim Shield crops.
 */
export function matchSpokenCrop(transcript) {
  const text = String(transcript || "").toLowerCase().trim();
  if (!text) return "";

  for (const entry of CROP_ALIASES) {
    if (entry.terms.some((term) => text.includes(term))) {
      return entry.canonical;
    }
  }
  return "";
}

/**
 * Detects whether a spoken review response affirms submission.
 */
export function isSpokenConfirmation(transcript) {
  const text = String(transcript || "").toLowerCase().trim();
  return CONFIRM_WORDS.some((word) => text.includes(word));
}

/**
 * Detects whether the speaker asked to go back to the previous question.
 */
export function isSpokenBack(transcript) {
  const text = String(transcript || "").toLowerCase().trim();
  return BACK_WORDS.some((word) => text === word || text.includes(word));
}

/**
 * Detects whether the speaker asked to repeat the current question.
 */
export function isSpokenRepeat(transcript) {
  const text = String(transcript || "").toLowerCase().trim();
  return REPEAT_WORDS.some((word) => text === word || text.includes(word));
}

export function getSpeechRecognitionCtor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isSpeechSynthesisSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

let activeSpeechId = 0;

export function stopSpeaking() {
  activeSpeechId += 1;
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function speakPrompt(text, lang = "en", { onStart, onEnd } = {}) {
  const speechId = ++activeSpeechId;
  if (!isSpeechSynthesisSupported() || !text) {
    onEnd?.();
    return;
  }

  let settled = false;
  let watchdog = null;

  const finish = (shouldTriggerOnEnd = true) => {
    if (settled) return;
    settled = true;
    if (watchdog) {
      clearTimeout(watchdog);
      watchdog = null;
    }
    if (shouldTriggerOnEnd && speechId === activeSpeechId) {
      onEnd?.();
    }
  };

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetBcp47 = SPEECH_LANG_MAP[lang] || "en-IN";
    utterance.lang = targetBcp47;
    utterance.rate = 0.92;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const exactVoice = voices.find((v) => v.lang.toLowerCase() === targetBcp47.toLowerCase());
    const prefixVoice = voices.find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase()));
    if (exactVoice || prefixVoice) {
      utterance.voice = exactVoice || prefixVoice;
    }

    utterance.onstart = () => {
      if (speechId === activeSpeechId) {
        onStart?.();
      }
    };
    utterance.onend = () => finish(true);
    utterance.onerror = (evt) => {
      const interrupted = evt?.error === "interrupted" || evt?.error === "canceled";
      finish(!interrupted);
    };

    // Fallback in case browser TTS hangs without firing onend
    const maxWaitMs = Math.max(2500, Math.min(12000, text.length * 85));
    watchdog = setTimeout(() => finish(true), maxWaitMs);

    window.speechSynthesis.speak(utterance);
  } catch {
    finish(true);
  }
}

