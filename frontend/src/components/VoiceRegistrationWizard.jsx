import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  RotateCcw,
  ArrowRight,
  ArrowLeft,
  Check,
  CheckCircle2,
  User,
  Phone,
  MapPin,
  Sprout,
  Compass,
  KeyRound,
  ShieldCheck,
  AlertTriangle,
  FileBadge,
} from "lucide-react";
import { useLocale } from "../locales/useLocale";
import {
  SPEECH_LANG_MAP,
  parseSpokenDigits,
  parseSpokenDecimal,
  matchSpokenCrop,
  isSpokenConfirmation,
  isSpokenBack,
  isSpokenRepeat,
  getSpeechRecognitionCtor,
  isSpeechSynthesisSupported,
  speakPrompt,
  stopSpeaking,
} from "../utils/voiceParser";

const COMMON_STATES = [
  "Karnataka",
  "Maharashtra",
  "Telangana",
  "Andhra Pradesh",
  "Madhya Pradesh",
  "Uttar Pradesh",
  "Punjab",
  "Tamil Nadu",
];

const CROP_OPTIONS = [
  { value: "Cotton", emoji: "☁️", en: "Cotton", hi: "कपास", kn: "ಹತ್ತಿ" },
  { value: "Paddy (Rice)", emoji: "🌾", en: "Paddy (Rice)", hi: "धान / चावल", kn: "ಭತ್ತ / ಅಕ್ಕಿ" },
  { value: "Maize", emoji: "🌽", en: "Maize", hi: "मक्का", kn: "ಮೆಕ್ಕೆಜೋಳ" },
  { value: "Soybean", emoji: "🫘", en: "Soybean", hi: "सोयाबीन", kn: "ಸೋಯಾಬೀನ್" },
  { value: "Wheat", emoji: "🌾", en: "Wheat", hi: "गेहूं", kn: "ಗೋಧಿ" },
  { value: "Pulses", emoji: "🫛", en: "Pulses", hi: "दाल / तूर", kn: "ಬೇಳೆ / ತೊಗರಿ" },
  { value: "Sugarcane", emoji: "🎋", en: "Sugarcane", hi: "गन्ना", kn: "ಕಬ್ಬು" },
  { value: "Vegetables", emoji: "🍅", en: "Vegetables", hi: "सब्जियां", kn: "ತರಕಾರಿ" },
  { value: "Fruits", emoji: "🥭", en: "Fruits", hi: "फल", kn: "ಹಣ್ಣು" },
];

const VOICE_STEPS = [
  {
    key: "fullName",
    icon: User,
    type: "text",
    titles: { en: "Your Full Name", hi: "आपका पूरा नाम", kn: "ನಿಮ್ಮ ಪೂರ್ಣ ಹೆಸರು" },
    prompts: {
      en: "Step 1. Tap the microphone button to unmute and speak your full name clearly.",
      hi: "चरण 1। माइक्रोफोन बटन को दबाकर अनम्यूट करें और अपना पूरा नाम स्पष्ट बोलें।",
      kn: "ಹಂತ 1. ಮೈಕ್ರೋಫೋನ್ ಬಟನ್ ಒತ್ತಿ ಅನ್‌ಮ್ಯೂಟ್ ಮಾಡಿ ಮತ್ತು ನಿಮ್ಮ ಪೂರ್ಣ ಹೆಸರನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ಹೇಳಿ.",
    },
    placeholders: { en: "e.g. Ramesh Patil", hi: "जैसे रमेश पाटिल", kn: "ಉದಾ. ರಮೇಶ್ ಪಾಟೀಲ್" },
  },
  {
    key: "phone",
    icon: Phone,
    type: "phone",
    titles: { en: "10-Digit Mobile Number", hi: "10 अंकों का मोबाइल नंबर", kn: "10 ಅಂಕಿಗಳ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ" },
    prompts: {
      en: "Step 2. Speak your 10 digit mobile number slowly, one digit at a time.",
      hi: "चरण 2। अपना 10 अंकों का मोबाइल नंबर धीरे-धीरे बोलें।",
      kn: "ಹಂತ 2. ನಿಮ್ಮ 10 ಅಂಕಿಗಳ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯನ್ನು ನಿಧಾನವಾಗಿ ಒಂದೊಂದಾಗಿ ಹೇಳಿ.",
    },
    placeholders: { en: "10-digit mobile number", hi: "10 अंकों का मोबाइल नंबर", kn: "10 ಅಂಕಿಗಳ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ" },
  },
  {
    key: "farmerState",
    icon: MapPin,
    type: "state",
    titles: { en: "Your State", hi: "आपका राज्य", kn: "ನಿಮ್ಮ ರಾಜ್ಯ" },
    prompts: {
      en: "Step 3. Say the name of your state, or tap your state from the list below.",
      hi: "चरण 3। अपने राज्य का नाम बोलें या नीचे दी गई सूची में से चुनें।",
      kn: "ಹಂತ 3. ನಿಮ್ಮ ರಾಜ್ಯದ ಹೆಸರನ್ನು ಹೇಳಿ ಅಥವಾ ಕೆಳಗಿನ ಪಟ್ಟಿಯಿಂದ ಆಯ್ಕೆಮಾಡಿ.",
    },
    placeholders: { en: "e.g. Karnataka", hi: "जैसे कर्नाटक", kn: "ಉದಾ. ಕರ್ನಾಟಕ" },
  },
  {
    key: "farmerDistrict",
    icon: MapPin,
    type: "text",
    titles: { en: "Your District", hi: "आपका जिला", kn: "ನಿಮ್ಮ ಜಿಲ್ಲೆ" },
    prompts: {
      en: "Step 4. Please speak your district name.",
      hi: "चरण 4। कृपया अपने जिले का नाम बोलें।",
      kn: "ಹಂತ 4. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಜಿಲ್ಲೆಯ ಹೆಸರನ್ನು ಹೇಳಿ.",
    },
    placeholders: { en: "e.g. Dharwad", hi: "जैसे धारवाड़", kn: "ಉದಾ. ಧಾರವಾಡ" },
  },
  {
    key: "farmerVillage",
    icon: Compass,
    type: "text",
    titles: { en: "Village or Taluk", hi: "गाँव या तालुका", kn: "ಗ್ರಾಮ ಅಥವಾ ತಾಲ್ಲೂಕು" },
    prompts: {
      en: "Step 5. Please speak the name of your village or taluk.",
      hi: "चरण 5। कृपया अपने गाँव या तालुका का नाम बोलें।",
      kn: "ಹಂತ 5. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಗ್ರಾಮ ಅಥವಾ ತಾಲ್ಲೂಕಿನ ಹೆಸರನ್ನು ಹೇಳಿ.",
    },
    placeholders: { en: "e.g. Navalgund", hi: "जैसे नवलगुंद", kn: "ಉದಾ. ನವಲಗುಂದ" },
  },
  {
    key: "farmerSurvey",
    icon: FileBadge,
    type: "text",
    titles: { en: "Land Survey Number", hi: "भूमि सर्वेक्षण संख्या", kn: "ಜಮೀನು ಸರ್ವೆ ಸಂಖ್ಯೆ" },
    prompts: {
      en: "Step 6. Please speak your land survey number.",
      hi: "चरण 6। कृपया अपनी भूमि का सर्वेक्षण नंबर या खसरा नंबर बोलें।",
      kn: "ಹಂತ 6. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಜಮೀನಿನ ಸರ್ವೆ ಸಂಖ್ಯೆಯನ್ನು ಹೇಳಿ.",
    },
    placeholders: { en: "e.g. 442/1B", hi: "जैसे 442/1B", kn: "ಉದಾ. 442/1B" },
  },
  {
    key: "farmerCrop",
    icon: Sprout,
    type: "crop",
    titles: { en: "Cultivated Crop", hi: "आपकी फसल चुनें", kn: "ಬೆಳೆಯುತ್ತಿರುವ ಬೆಳೆ" },
    prompts: {
      en: "Step 7. Say your crop name, or tap the crop picture below.",
      hi: "चरण 7। अपनी फसल का नाम बोलें या नीचे फसल के चित्र पर टैप करें।",
      kn: "ಹಂತ 7. ನಿಮ್ಮ ಬೆಳೆಯ ಹೆಸರನ್ನು ಹೇಳಿ ಅಥವಾ ಕೆಳಗಿನ ಚಿತ್ರವನ್ನು ಒತ್ತಿ.",
    },
    placeholders: { en: "Select crop", hi: "फसल चुनें", kn: "ಬೆಳೆ ಆಯ್ಕೆಮಾಡಿ" },
  },
  {
    key: "farmerAcres",
    icon: Compass,
    type: "decimal",
    titles: { en: "Farm Area (Acres)", hi: "जमीन का क्षेत्रफल (एकड़)", kn: "ಜಮೀನಿನ ವಿಸ್ತೀರ್ಣ (ಎಕರೆ)" },
    prompts: {
      en: "Step 8. How many acres is your farm land? Say the number.",
      hi: "चरण 8। आपकी खेती की जमीन कितने एकड़ है? संख्या बोलें।",
      kn: "ಹಂತ 8. ನಿಮ್ಮ ಜಮೀನು ಎಷ್ಟು ಎಕರೆ ಇದೆ? ಸಂಖ್ಯೆಯನ್ನು ಹೇಳಿ.",
    },
    placeholders: { en: "e.g. 4.5", hi: "जैसे 4.5", kn: "ಉದಾ. 4.5" },
  },
  {
    key: "farmerAadhaar4",
    icon: ShieldCheck,
    type: "aadhaar4",
    titles: { en: "Last 4 Digits of Aadhaar", hi: "आधार कार्ड के अंतिम 4 अंक", kn: "ಆಧಾರ್ ಕೊನೆಯ 4 ಅಂಕಿಗಳು" },
    prompts: {
      en: "Step 9. Speak only the last 4 digits of your Aadhaar card.",
      hi: "चरण 9। कृपया अपने आधार कार्ड के केवल अंतिम 4 अंक बोलें।",
      kn: "ಹಂತ 9. ನಿಮ್ಮ ಆಧಾರ್ ಕಾರ್ಡ್‌ನ ಕೊನೆಯ 4 ಅಂಕಿಗಳನ್ನು ಮಾತ್ರ ಹೇಳಿ.",
    },
    placeholders: { en: "4 digits", hi: "4 अंक", kn: "4 ಅಂಕಿಗಳು" },
  },
  {
    key: "pin",
    icon: KeyRound,
    type: "pin",
    titles: { en: "Create 6-Digit Voice PIN", hi: "6 अंकों का पिन बनाएं", kn: "6 ಅಂಕಿಗಳ ಪಿನ್ ರಚಿಸಿ" },
    prompts: {
      en: "Step 10. Choose a 6 digit secret PIN number to log in later. Speak 6 digits.",
      hi: "चरण 10। बाद में लॉगिन करने के लिए 6 अंकों का गुप्त पिन बोलें।",
      kn: "ಹಂತ 10. ಮುಂದೆ ಲಾಗಿನ್ ಮಾಡಲು 6 ಅಂಕಿಗಳ ರಹಸ್ಯ ಪಿನ್ ಸಂಖ್ಯೆಯನ್ನು ಹೇಳಿ.",
    },
    placeholders: { en: "6-digit PIN", hi: "6 अंकों का पिन", kn: "6 ಅಂಕಿಗಳ ಪಿನ್" },
  },
];

function buildReviewSpeechText(data, lang) {
  const spokenPhone = (data.phone || "").split("").join(" ");
  if (lang === "hi") {
    return `कृपया अपनी जानकारी जांचें। नाम: ${data.fullName}। मोबाइल: ${spokenPhone}। गाँव: ${data.farmerVillage}, जिला: ${data.farmerDistrict}। फसल: ${data.farmerCrop}, ${data.farmerAcres} एकड़। पंजीकरण पूरा करने के लिए 'हाँ' बोलें या हरे बटन को दबाएं।`;
  }
  if (lang === "kn") {
    return `ದಯವಿಟ್ಟು ನಿಮ್ಮ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ. ಹೆಸರು: ${data.fullName}. ಮೊಬೈಲ್: ${spokenPhone}. ಗ್ರಾಮ: ${data.farmerVillage}, ಜಿಲ್ಲೆ: ${data.farmerDistrict}. ಬೆಳೆ: ${data.farmerCrop}, ${data.farmerAcres} ಎಕರೆ. ನೋಂದಣಿ ಪೂರ್ಣಗೊಳಿಸಲು 'ಹೌದು' ಎಂದು ಹೇಳಿ ಅಥವಾ ಹಸಿರು ಬಟನ್ ಒತ್ತಿರಿ.`;
  }
  return `Please check your details. Name: ${data.fullName}. Mobile: ${spokenPhone}. Village: ${data.farmerVillage}, District: ${data.farmerDistrict}. Crop: ${data.farmerCrop}, ${data.farmerAcres} acres. Say Yes or tap the green Confirm button to finish registration.`;
}

function validateStepValue(step, rawValue) {
  const val = (rawValue || "").trim();
  if (!val) return "voice_field_required";
  if (step.type === "phone" && val.replace(/\D/g, "").length < 10) return "voice_phone_invalid";
  if (step.type === "aadhaar4" && val.replace(/\D/g, "").length !== 4) return "voice_aadhaar_invalid";
  if (step.type === "pin" && val.length < 6) return "voice_pin_invalid";
  if (step.type === "decimal" && !(parseFloat(val) > 0)) return "voice_acres_invalid";
  return null;
}

function parseStepTranscript(step, transcript) {
  const trimmed = transcript.trim();
  if (step.type === "phone") {
    const digits = parseSpokenDigits(trimmed);
    return digits.length > 10 ? digits.slice(-10) : digits;
  }
  if (step.type === "aadhaar4") {
    return parseSpokenDigits(trimmed).slice(0, 4);
  }
  if (step.type === "pin") {
    return parseSpokenDigits(trimmed).slice(0, 6);
  }
  if (step.type === "decimal") {
    return parseSpokenDecimal(trimmed);
  }
  if (step.type === "crop") {
    return matchSpokenCrop(trimmed);
  }
  if (step.type === "state") {
    const matchedState = COMMON_STATES.find((s) =>
      trimmed.toLowerCase().includes(s.toLowerCase())
    );
    return matchedState || trimmed;
  }
  return trimmed;
}

export function VoiceRegistrationWizard({ onComplete, onCancel, isSubmitting }) {
  const { lang, setLang, t } = useLocale();
  const [stepIdx, setStepIdx] = useState(0);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [autoContinue, setAutoContinue] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [heardText, setHeardText] = useState("");
  const [stepError, setStepError] = useState(null);
  const [statusNotice, setStatusNotice] = useState(null);
  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    farmerState: "",
    farmerDistrict: "",
    farmerVillage: "",
    farmerSurvey: "",
    farmerCrop: "",
    farmerAcres: "",
    farmerAadhaar4: "",
    pin: "",
  });

  const formDataRef = useRef(formData);
  const autoContinueRef = useRef(autoContinue);
  const voiceMutedRef = useRef(voiceMuted);
  const langRef = useRef(lang);
  const stepIdxRef = useRef(stepIdx);
  const isListeningRef = useRef(isListening);

  // Becomes true once user interacts with the mic button so auto-listening satisfies browser user-gesture rules
  const handsFreeActiveRef = useRef(false);
  const isMountedRef = useRef(true);
  const recognitionRef = useRef(null);
  const micStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);
  const pendingTimerRef = useRef(null);
  const startListeningRef = useRef(null);

  const sttSupported = Boolean(getSpeechRecognitionCtor());
  const ttsSupported = isSpeechSynthesisSupported();
  const isReviewStep = stepIdx === VOICE_STEPS.length;
  const activeStep = !isReviewStep ? VOICE_STEPS[stepIdx] : null;

  const clearPendingTimer = useCallback(() => {
    if (pendingTimerRef.current) {
      clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
  }, []);

  const stopAssistantSpeech = useCallback(() => {
    stopSpeaking();
    setIsSpeaking(false);
  }, []);

  const cleanupAudioMonitor = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {
        // Ignore AudioContext close failures
      }
      audioCtxRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
  }, []);

  const abortRecognition = useCallback(() => {
    clearPendingTimer();
    cleanupAudioMonitor();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore abort errors on already-stopped recognition instances
      }
      recognitionRef.current = null;
    }
  }, [clearPendingTimer, cleanupAudioMonitor]);

  const stopListening = useCallback(() => {
    abortRecognition();
    setIsListening(false);
    setAudioLevel(0);
  }, [abortRecognition]);

  const changeStep = useCallback((nextIdx) => {
    stopListening();
    setHeardText("");
    setStepError(null);
    setStatusNotice(null);
    setStepIdx(nextIdx);
  }, [stopListening]);

  const changeLanguage = useCallback((nextLang) => {
    stopListening();
    setHeardText("");
    setStepError(null);
    setStatusNotice(null);
    setLang(nextLang);
  }, [stopListening, setLang]);

  const getStepPrompt = useCallback((idx, targetLang) => {
    if (idx === VOICE_STEPS.length) {
      return buildReviewSpeechText(formDataRef.current, targetLang);
    }
    const step = VOICE_STEPS[idx];
    return step?.prompts[targetLang] || step?.prompts.en || "";
  }, []);

  const startAudioLevelMonitor = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || micStreamRef.current) {
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isMountedRef.current || !recognitionRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      micStreamRef.current = stream;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        audioCtxRef.current = ctx;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateLevel = () => {
          if (!isMountedRef.current || !audioCtxRef.current) return;
          analyser.getByteFrequencyData(dataArray);
          const avg = dataArray.reduce((sum, val) => sum + val, 0) / dataArray.length;
          setAudioLevel(Math.min(100, Math.round((avg / 64) * 100)));
          rafRef.current = requestAnimationFrame(updateLevel);
        };
        updateLevel();
      }
    } catch {
      // Visual volume meter is optional; SpeechRecognition continues handling mic audio
    }
  }, []);

  const speakAndMaybeListen = useCallback((text, targetLang, shouldAutoListenAfter) => {
    if (voiceMutedRef.current || !text) {
      setIsSpeaking(false);
      if (shouldAutoListenAfter && autoContinueRef.current && handsFreeActiveRef.current) {
        clearPendingTimer();
        pendingTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) startListeningRef.current?.();
        }, 250);
      }
      return;
    }

    speakPrompt(text, targetLang, {
      onStart: () => {
        if (isMountedRef.current) setIsSpeaking(true);
      },
      onEnd: () => {
        if (!isMountedRef.current) return;
        setIsSpeaking(false);
        if (shouldAutoListenAfter && autoContinueRef.current && handsFreeActiveRef.current) {
          clearPendingTimer();
          pendingTimerRef.current = setTimeout(() => {
            if (isMountedRef.current) startListeningRef.current?.();
          }, 220);
        }
      },
    });
  }, [clearPendingTimer]);

  const speakCurrentStep = useCallback((autoListenAfter = false) => {
    const text = getStepPrompt(stepIdxRef.current, langRef.current);
    speakAndMaybeListen(text, langRef.current, autoListenAfter);
  }, [getStepPrompt, speakAndMaybeListen]);

  const handleSpokenTranscript = useCallback((transcript) => {
    const currentIdx = stepIdxRef.current;
    const currentLang = langRef.current;
    const reviewMode = currentIdx === VOICE_STEPS.length;
    const step = !reviewMode ? VOICE_STEPS[currentIdx] : null;

    if (isSpokenRepeat(transcript)) {
      speakCurrentStep(true);
      return;
    }

    if (isSpokenBack(transcript) && currentIdx > 0) {
      changeStep(currentIdx - 1);
      return;
    }

    if (reviewMode) {
      if (isSpokenConfirmation(transcript)) {
        handsFreeActiveRef.current = false;
        stopListening();
        onComplete(formDataRef.current);
      } else {
        setStepError(t("voice_confirm_hint"));
        speakAndMaybeListen(t("voice_confirm_hint"), currentLang, true);
      }
      return;
    }

    if (!step) return;

    const parsedValue = parseStepTranscript(step, transcript);
    if (!parsedValue) {
      const errKey = step.type === "crop" ? "voice_crop_unrecognized" : "voice_not_understood";
      setStepError(t(errKey));
      speakAndMaybeListen(t(errKey), currentLang, true);
      return;
    }

    const updatedData = { ...formDataRef.current, [step.key]: parsedValue };
    formDataRef.current = updatedData;
    setFormData(updatedData);

    const validationErrorKey = validateStepValue(step, parsedValue);
    if (validationErrorKey) {
      setStepError(t(validationErrorKey));
      speakAndMaybeListen(t(validationErrorKey), currentLang, true);
      return;
    }

    setStepError(null);
    const readback =
      step.type === "pin"
        ? `${parsedValue.length} ${currentLang === "hi" ? "अंक दर्ज किए गए" : currentLang === "kn" ? "ಅಂಕಿಗಳನ್ನು ದಾಖಲಿಸಲಾಗಿದೆ" : "digits recorded"}`
        : step.type === "phone" || step.type === "aadhaar4"
          ? parsedValue.split("").join(" ")
          : parsedValue;

    if (autoContinueRef.current) {
      setStatusNotice(t("voice_advancing"));
      const nextIdx = Math.min(VOICE_STEPS.length, currentIdx + 1);
      if (voiceMutedRef.current) {
        clearPendingTimer();
        pendingTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) changeStep(nextIdx);
        }, 450);
      } else {
        speakPrompt(readback, currentLang, {
          onStart: () => {
            if (isMountedRef.current) setIsSpeaking(true);
          },
          onEnd: () => {
            if (!isMountedRef.current) return;
            setIsSpeaking(false);
            changeStep(nextIdx);
          },
        });
      }
    } else if (!voiceMutedRef.current) {
      speakPrompt(readback, currentLang, {
        onStart: () => {
          if (isMountedRef.current) setIsSpeaking(true);
        },
        onEnd: () => {
          if (isMountedRef.current) setIsSpeaking(false);
        },
      });
    }
  }, [changeStep, clearPendingTimer, onComplete, speakAndMaybeListen, speakCurrentStep, stopListening, t]);

  const startListening = useCallback((skipMonitor = false) => {
    const Recognition = getSpeechRecognitionCtor();
    if (!Recognition) {
      setStepError(t("voice_stt_unsupported"));
      return;
    }

    stopListening();
    stopAssistantSpeech();
    setStepError(null);
    setStatusNotice(null);

    try {
      // Call SpeechRecognition.start() synchronously inside user activation so Chrome immediately opens mic capture
      const recognition = new Recognition();
      recognition.lang = SPEECH_LANG_MAP[langRef.current] || "en-IN";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        if (!isMountedRef.current) return;
        setIsListening(true);
        if (!skipMonitor) {
          startAudioLevelMonitor();
        }
      };

      recognition.onresult = (event) => {
        if (!isMountedRef.current) return;
        const result = event.results[event.results.length - 1];
        const transcript = result[0]?.transcript || "";
        setHeardText(transcript);

        if (result.isFinal) {
          cleanupAudioMonitor();
          setAudioLevel(0);
          setIsListening(false);
          recognitionRef.current = null;
          handleSpokenTranscript(transcript);
        }
      };

      recognition.onerror = (err) => {
        if (!isMountedRef.current) return;
        const code = err?.error || "unknown";

        if (code === "audio-capture" && !skipMonitor && micStreamRef.current) {
          cleanupAudioMonitor();
          setAudioLevel(0);
          startListeningRef.current?.(true);
          return;
        }

        cleanupAudioMonitor();
        setAudioLevel(0);
        setIsListening(false);
        recognitionRef.current = null;

        if (code === "aborted") return;
        if (code === "not-allowed" || code === "service-not-allowed") {
          handsFreeActiveRef.current = false;
          setStepError(t("voice_mic_denied"));
        } else if (code === "no-speech") {
          setStepError(t("voice_no_speech"));
        } else if (code === "network") {
          handsFreeActiveRef.current = false;
          setStepError(t("voice_stt_network"));
        } else if (code === "audio-capture") {
          handsFreeActiveRef.current = false;
          setStepError(t("voice_no_hardware"));
        } else {
          setStepError(`${t("voice_mic_error")} (${code})`);
        }
      };

      recognition.onend = () => {
        if (!isMountedRef.current) return;
        cleanupAudioMonitor();
        setAudioLevel(0);
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch (err) {
      cleanupAudioMonitor();
      setIsListening(false);
      setStepError(`${t("voice_mic_error")} (${err?.message || "start failed"})`);
    }
  }, [cleanupAudioMonitor, handleSpokenTranscript, startAudioLevelMonitor, stopAssistantSpeech, stopListening, t]);

  useEffect(() => {
    formDataRef.current = formData;
    autoContinueRef.current = autoContinue;
    voiceMutedRef.current = voiceMuted;
    langRef.current = lang;
    stepIdxRef.current = stepIdx;
    isListeningRef.current = isListening;
    startListeningRef.current = startListening;
  }, [formData, autoContinue, voiceMuted, lang, stepIdx, isListening, startListening]);

  // Speak step prompt only when stepIdx or lang changes — never abort mic on mute/unmute toggle
  useEffect(() => {
    isMountedRef.current = true;
    const promptText = getStepPrompt(stepIdx, lang);
    speakAndMaybeListen(promptText, lang, handsFreeActiveRef.current);

    return () => {
      abortRecognition();
      stopSpeaking();
    };
  }, [stepIdx, lang, getStepPrompt, speakAndMaybeListen, abortRecognition]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      handsFreeActiveRef.current = false;
      abortRecognition();
      stopSpeaking();
    };
  }, [abortRecognition]);

  const handleToggleMute = () => {
    const nextMuted = !voiceMuted;
    voiceMutedRef.current = nextMuted;
    setVoiceMuted(nextMuted);

    if (nextMuted) {
      stopAssistantSpeech();
    } else if (!isListeningRef.current) {
      speakCurrentStep(false);
    }
  };

  const handleToggleListening = () => {
    if (isListening) {
      handsFreeActiveRef.current = false;
      stopListening();
      return;
    }
    handsFreeActiveRef.current = true;
    startListening(false);
  };

  const handleNext = () => {
    if (!activeStep) return;
    const errKey = validateStepValue(activeStep, formData[activeStep.key]);
    if (errKey) {
      setStepError(t(errKey));
      if (!voiceMuted) speakPrompt(t(errKey), lang);
      return;
    }
    changeStep(Math.min(VOICE_STEPS.length, stepIdx + 1));
  };

  const handleBack = () => {
    if (stepIdx === 0) {
      handsFreeActiveRef.current = false;
      stopListening();
      stopAssistantSpeech();
      onCancel();
      return;
    }
    changeStep(Math.max(0, stepIdx - 1));
  };

  const StepIcon = activeStep ? activeStep.icon : CheckCircle2;
  const currentValue = activeStep ? formData[activeStep.key] : "";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Top Bar: Language Choice + Audio Controls */}
      <div style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        padding: 12,
        background: "var(--bg-subtle)",
        borderRadius: "var(--radius-md)",
        border: "1px solid var(--border-light)",
      }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[
            { code: "en", label: "English" },
            { code: "hi", label: "हिन्दी" },
            { code: "kn", label: "ಕನ್ನಡ" },
          ].map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => changeLanguage(item.code)}
              style={{
                padding: "8px 14px",
                borderRadius: "var(--radius-pill)",
                border: lang === item.code ? "2px solid var(--color-primary)" : "1px solid var(--border-dark)",
                background: lang === item.code ? "var(--color-primary)" : "var(--bg-surface)",
                color: lang === item.code ? "#fff" : "var(--text-main)",
                fontWeight: 700,
                fontSize: "0.85rem",
                cursor: "pointer",
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.8rem", fontWeight: 600, cursor: "pointer", color: "var(--text-main)" }}>
            <input
              type="checkbox"
              checked={autoContinue}
              onChange={(e) => setAutoContinue(e.target.checked)}
            />
            <span>{t("voice_auto_continue")}</span>
          </label>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => speakCurrentStep(false)}
            disabled={!ttsSupported || voiceMuted}
            style={{ padding: "6px 12px", fontSize: "0.82rem" }}
          >
            <Volume2 size={16} />
            <span>{t("voice_listen_again")}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleToggleMute}
            aria-pressed={voiceMuted}
            style={{
              padding: "6px 12px",
              fontSize: "0.82rem",
              borderColor: voiceMuted ? "var(--color-danger)" : "var(--color-primary)",
              background: voiceMuted ? "var(--color-danger-soft)" : "var(--color-primary-soft)",
              color: voiceMuted ? "var(--color-danger)" : "var(--color-primary)",
            }}
            aria-label={voiceMuted ? "Voice output muted, click to unmute" : "Voice output on, click to mute"}
          >
            {voiceMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span>{voiceMuted ? t("voice_unmute") : t("voice_mute")}</span>
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", fontWeight: 700, color: "var(--text-muted)", marginBottom: 6 }}>
          <span>
            {isReviewStep
              ? t("voice_review_title")
              : `${t("voice_step_label")} ${stepIdx + 1} / ${VOICE_STEPS.length}`}
          </span>
          <span>{Math.round(((isReviewStep ? VOICE_STEPS.length : stepIdx + 1) / VOICE_STEPS.length) * 100)}%</span>
        </div>
        <div style={{ height: 8, background: "var(--bg-subtle)", borderRadius: "var(--radius-pill)", overflow: "hidden" }}>
          <div style={{
            height: "100%",
            width: `${((isReviewStep ? VOICE_STEPS.length : stepIdx + 1) / VOICE_STEPS.length) * 100}%`,
            background: "var(--color-primary)",
            transition: "width 0.25s ease",
          }} />
        </div>
      </div>

      {!sttSupported && (
        <div className="alert-banner alert-warning" style={{ fontSize: "0.82rem" }}>
          <AlertTriangle size={18} />
          <span>{t("voice_stt_unsupported")}</span>
        </div>
      )}

      {/* Main Prompt Card */}
      <div style={{
        padding: 20,
        borderRadius: "var(--radius-md)",
        background: "var(--color-primary-soft)",
        border: "1px solid var(--color-primary-tint)",
        textAlign: "center",
      }}>
        <div style={{
          width: 52,
          height: 52,
          borderRadius: "50%",
          background: "var(--color-primary)",
          color: "#fff",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 10,
        }}>
          <StepIcon size={26} />
        </div>

        <h3 style={{ fontSize: "1.2rem", fontWeight: 800, color: "var(--text-main)", marginBottom: 6 }}>
          {isReviewStep
            ? t("voice_review_title")
            : activeStep.titles[lang] || activeStep.titles.en}
        </h3>

        <p style={{ fontSize: "0.95rem", color: "var(--text-muted)", marginBottom: 18, lineHeight: 1.5 }}>
          {isReviewStep
            ? t("voice_review_subtitle")
            : activeStep.prompts[lang] || activeStep.prompts.en}
        </p>

        {/* Big Tap-to-Speak Microphone Button */}
        <button
          type="button"
          onClick={handleToggleListening}
          disabled={!sttSupported || isSubmitting}
          style={{
            width: 96,
            height: 96,
            borderRadius: "50%",
            border: "4px solid #fff",
            background: isListening ? "var(--color-primary)" : "var(--color-danger)",
            color: "#fff",
            display: "inline-flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
            cursor: sttSupported ? "pointer" : "not-allowed",
            boxShadow: isListening
              ? "0 0 0 8px rgba(27, 94, 32, 0.28)"
              : "0 6px 18px rgba(198, 40, 40, 0.28)",
            transition: "all 0.2s ease",
            opacity: sttSupported ? 1 : 0.5,
          }}
          aria-label={isListening ? "Microphone is live and listening. Tap to mute." : "Microphone is muted. Tap to unmute and speak."}
        >
          {isListening ? <Mic size={32} /> : <MicOff size={32} />}
          <span style={{ fontSize: "0.7rem", fontWeight: 700 }}>
            {isListening ? t("voice_stop_mic") : t("voice_tap_mic")}
          </span>
        </button>

        {/* Live Microphone Audio Meter */}
        {isListening && (
          <div style={{ maxWidth: 260, margin: "12px auto 0" }}>
            <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--color-primary)", marginBottom: 4 }}>
              {t("voice_mic_level")}
            </div>
            <div style={{ height: 8, background: "rgba(255,255,255,0.8)", borderRadius: "var(--radius-pill)", overflow: "hidden", border: "1px solid var(--border-dark)" }}>
              <div style={{
                height: "100%",
                width: `${Math.max(8, audioLevel)}%`,
                background: audioLevel > 45 ? "var(--color-primary)" : "var(--color-accent-amber)",
                transition: "width 0.08s linear",
              }} />
            </div>
          </div>
        )}

        <div style={{ marginTop: 10, fontSize: "0.82rem", fontWeight: 600, color: isListening ? "var(--color-primary)" : "var(--color-danger)" }}>
          {isListening
            ? t("voice_listening")
            : isSpeaking
              ? t("voice_speaking")
              : t("voice_ready")}
        </div>

        {heardText && (
          <div style={{
            marginTop: 12,
            padding: "8px 12px",
            borderRadius: "var(--radius-sm)",
            background: "var(--bg-surface)",
            fontSize: "0.84rem",
            color: "var(--text-main)",
          }}>
            <strong>{t("voice_heard")}:</strong> &ldquo;{heardText}&rdquo;
          </div>
        )}

        {statusNotice && (
          <div style={{
            marginTop: 10,
            padding: "8px 12px",
            borderRadius: "var(--radius-sm)",
            background: "#e8f5e9",
            color: "var(--color-primary)",
            fontSize: "0.84rem",
            fontWeight: 700,
          }}>
            {statusNotice}
          </div>
        )}
      </div>

      {/* Step Input / Visual Tap Fallbacks */}
      {!isReviewStep && activeStep && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {activeStep.type === "crop" ? (
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
              gap: 10,
            }}>
              {CROP_OPTIONS.map((crop) => {
                const selected = formData.farmerCrop === crop.value;
                return (
                  <button
                    key={crop.value}
                    type="button"
                    onClick={() => {
                      setFormData((prev) => ({ ...prev, farmerCrop: crop.value }));
                      setStepError(null);
                    }}
                    style={{
                      padding: "12px 10px",
                      borderRadius: "var(--radius-md)",
                      border: selected ? "2px solid var(--color-primary)" : "1px solid var(--border-light)",
                      background: selected ? "var(--color-primary-soft)" : "var(--bg-surface)",
                      cursor: "pointer",
                      textAlign: "center",
                    }}
                  >
                    <div style={{ fontSize: "1.6rem", marginBottom: 4 }}>{crop.emoji}</div>
                    <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--text-main)" }}>
                      {crop[lang] || crop.en}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {activeStep.type === "state" && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {COMMON_STATES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({ ...prev, farmerState: st }));
                        setStepError(null);
                      }}
                      style={{
                        padding: "6px 12px",
                        borderRadius: "var(--radius-pill)",
                        border: formData.farmerState === st ? "2px solid var(--color-primary)" : "1px solid var(--border-dark)",
                        background: formData.farmerState === st ? "var(--color-primary-soft)" : "var(--bg-surface)",
                        fontSize: "0.82rem",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}

              <input
                type={activeStep.type === "decimal" ? "number" : activeStep.type === "phone" || activeStep.type === "aadhaar4" || activeStep.type === "pin" ? "tel" : "text"}
                step={activeStep.type === "decimal" ? "0.1" : undefined}
                maxLength={activeStep.type === "phone" ? 10 : activeStep.type === "aadhaar4" ? 4 : activeStep.type === "pin" ? 6 : undefined}
                className="form-control"
                style={{ fontSize: "1.1rem", padding: "12px 14px", textAlign: "center", fontWeight: 700 }}
                placeholder={activeStep.placeholders[lang] || activeStep.placeholders.en}
                value={currentValue}
                onChange={(e) => {
                  let val = e.target.value;
                  if (activeStep.type === "phone") val = val.replace(/\D/g, "").slice(0, 10);
                  if (activeStep.type === "aadhaar4") val = val.replace(/\D/g, "").slice(0, 4);
                  if (activeStep.type === "pin") val = val.replace(/\D/g, "").slice(0, 6);
                  setFormData((prev) => ({ ...prev, [activeStep.key]: val }));
                  setStepError(null);
                }}
              />
            </>
          )}
        </div>
      )}

      {/* Review Card Grid */}
      {isReviewStep && (
        <div style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 10,
          padding: 14,
          background: "var(--bg-subtle)",
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--border-light)",
          fontSize: "0.88rem",
        }}>
          <div><strong>{t("voice_label_name")}:</strong> {formData.fullName}</div>
          <div><strong>{t("voice_label_phone")}:</strong> {formData.phone}</div>
          <div><strong>{t("voice_label_location")}:</strong> {formData.farmerVillage}, {formData.farmerDistrict}, {formData.farmerState}</div>
          <div><strong>{t("voice_label_survey")}:</strong> {formData.farmerSurvey}</div>
          <div><strong>{t("voice_label_crop")}:</strong> {formData.farmerCrop}</div>
          <div><strong>{t("voice_label_acres")}:</strong> {formData.farmerAcres}</div>
          <div><strong>{t("voice_label_aadhaar")}:</strong> XXXX-XXXX-{formData.farmerAadhaar4}</div>
          <div><strong>{t("voice_label_pin")}:</strong> {"●".repeat(formData.pin.length)}</div>
        </div>
      )}

      {stepError && (
        <div className="alert-banner alert-danger" style={{ fontSize: "0.85rem" }}>
          <AlertTriangle size={18} />
          <span>{stepError}</span>
        </div>
      )}

      {/* Bottom Wizard Navigation */}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 4 }}>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleBack}
          disabled={isSubmitting}
          style={{ flex: 1, justifyContent: "center" }}
        >
          <ArrowLeft size={16} />
          <span>{stepIdx === 0 ? t("voice_back_to_form") : t("voice_prev")}</span>
        </button>

        {!isReviewStep ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleNext}
            style={{ flex: 1.5, justifyContent: "center" }}
          >
            <span>{t("voice_next")}</span>
            <ArrowRight size={16} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            disabled={isSubmitting}
            onClick={() => {
              handsFreeActiveRef.current = false;
              stopListening();
              onComplete(formData);
            }}
            style={{ flex: 1.5, justifyContent: "center" }}
          >
            <Check size={18} />
            <span>{isSubmitting ? t("voice_registering") : t("voice_confirm_register")}</span>
          </button>
        )}
      </div>

      {!isReviewStep && currentValue && (
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setFormData((prev) => ({ ...prev, [activeStep.key]: "" }));
            setHeardText("");
            setStatusNotice(null);
          }}
          style={{ alignSelf: "center", padding: "6px 14px", fontSize: "0.8rem" }}
        >
          <RotateCcw size={14} />
          <span>{t("voice_clear_retry")}</span>
        </button>
      )}
    </div>
  );
}
