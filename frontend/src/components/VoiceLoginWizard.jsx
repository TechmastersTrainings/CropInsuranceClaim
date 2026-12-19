import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  ArrowRight,
  ArrowLeft,
  Check,
  Phone,
  KeyRound,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { useLocale } from "../locales/useLocale";
import {
  SPEECH_LANG_MAP,
  parseSpokenDigits,
  isSpokenBack,
  isSpokenRepeat,
  getSpeechRecognitionCtor,
  isSpeechSynthesisSupported,
  speakPrompt,
  stopSpeaking,
} from "../utils/voiceParser";

const LOGIN_STEPS = [
  {
    key: "phone",
    icon: Phone,
    titleKey: "voice_login_step1_title",
    promptKey: "voice_login_step1_prompt",
    maxLength: 10,
  },
  {
    key: "pin",
    icon: KeyRound,
    titleKey: "voice_login_step2_title",
    promptKey: "voice_login_step2_prompt",
    maxLength: 64,
  },
];

export function VoiceLoginWizard({ onComplete, onCancel, isSubmitting }) {
  const { lang, setLang, t } = useLocale();
  const [stepIdx, setStepIdx] = useState(0);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [autoContinue, setAutoContinue] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [heardText, setHeardText] = useState("");
  const [stepError, setStepError] = useState(null);
  const [credentials, setCredentials] = useState({ phone: "", pin: "" });

  const credsRef = useRef(credentials);
  const autoContinueRef = useRef(autoContinue);
  const voiceMutedRef = useRef(voiceMuted);
  const langRef = useRef(lang);
  const stepIdxRef = useRef(stepIdx);
  const isListeningRef = useRef(isListening);
  const handsFreeActiveRef = useRef(false);
  const isMountedRef = useRef(true);
  const recognitionRef = useRef(null);
  const pendingTimerRef = useRef(null);
  const startListeningRef = useRef(null);

  const sttSupported = Boolean(getSpeechRecognitionCtor());
  const ttsSupported = isSpeechSynthesisSupported();
  const activeStep = LOGIN_STEPS[stepIdx];

  const clearPendingTimer = useCallback(() => {
    if (pendingTimerRef.current) {
      clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
  }, []);

  const abortRecognition = useCallback(() => {
    clearPendingTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore already-stopped recognition
      }
      recognitionRef.current = null;
    }
  }, [clearPendingTimer]);

  const stopListening = useCallback(() => {
    abortRecognition();
    setIsListening(false);
  }, [abortRecognition]);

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

  const handleSpokenTranscript = useCallback((transcript) => {
    const idx = stepIdxRef.current;
    const currentLang = langRef.current;
    const step = LOGIN_STEPS[idx];

    if (isSpokenRepeat(transcript)) {
      speakAndMaybeListen(t(step.promptKey), currentLang, true);
      return;
    }

    if (isSpokenBack(transcript) && idx > 0) {
      stopListening();
      setHeardText("");
      setStepError(null);
      setStepIdx(0);
      return;
    }

    const digits = parseSpokenDigits(transcript);
    if (step.key === "phone") {
      const normalized = digits.length > 10 ? digits.slice(-10) : digits;
      if (normalized.length < 10) {
        setStepError(t("voice_phone_invalid"));
        speakAndMaybeListen(t("voice_phone_invalid"), currentLang, true);
        return;
      }
      const next = { ...credsRef.current, phone: normalized };
      credsRef.current = next;
      setCredentials(next);
      setStepError(null);

      const readback = normalized.split("").join(" ");
      if (autoContinueRef.current) {
        if (voiceMutedRef.current) {
          clearPendingTimer();
          pendingTimerRef.current = setTimeout(() => {
            if (isMountedRef.current) {
              setHeardText("");
              setStepIdx(1);
            }
          }, 400);
        } else {
          speakPrompt(readback, currentLang, {
            onStart: () => isMountedRef.current && setIsSpeaking(true),
            onEnd: () => {
              if (!isMountedRef.current) return;
              setIsSpeaking(false);
              setHeardText("");
              setStepIdx(1);
            },
          });
        }
      }
      return;
    }

    // Step 2: PIN (digits or spoken fallback)
    const pinVal = digits.length >= 6 ? digits.slice(0, 6) : transcript.trim();
    if (pinVal.length < 6) {
      setStepError(t("voice_login_pin_short"));
      speakAndMaybeListen(t("voice_login_pin_short"), currentLang, true);
      return;
    }

    const next = { ...credsRef.current, pin: pinVal };
    credsRef.current = next;
    setCredentials(next);
    setStepError(null);
    handsFreeActiveRef.current = false;
    stopListening();
    onComplete(next);
  }, [clearPendingTimer, onComplete, speakAndMaybeListen, stopListening, t]);

  const startListening = useCallback(() => {
    const Recognition = getSpeechRecognitionCtor();
    if (!Recognition) {
      setStepError(t("voice_stt_unsupported"));
      return;
    }

    stopListening();
    stopSpeaking();
    setIsSpeaking(false);
    setStepError(null);

    try {
      const recognition = new Recognition();
      recognition.lang = SPEECH_LANG_MAP[langRef.current] || "en-IN";
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        if (isMountedRef.current) setIsListening(true);
      };

      recognition.onresult = (event) => {
        if (!isMountedRef.current) return;
        const result = event.results[event.results.length - 1];
        const transcript = result[0]?.transcript || "";
        setHeardText(transcript);
        if (result.isFinal) {
          setIsListening(false);
          recognitionRef.current = null;
          handleSpokenTranscript(transcript);
        }
      };

      recognition.onerror = (err) => {
        if (!isMountedRef.current) return;
        const code = err?.error || "unknown";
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
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch (err) {
      setIsListening(false);
      setStepError(`${t("voice_mic_error")} (${err?.message || "start failed"})`);
    }
  }, [handleSpokenTranscript, stopListening, t]);

  useEffect(() => {
    credsRef.current = credentials;
    autoContinueRef.current = autoContinue;
    voiceMutedRef.current = voiceMuted;
    langRef.current = lang;
    stepIdxRef.current = stepIdx;
    isListeningRef.current = isListening;
    startListeningRef.current = startListening;
  }, [credentials, autoContinue, voiceMuted, lang, stepIdx, isListening, startListening]);

  useEffect(() => {
    isMountedRef.current = true;
    const promptText = t(LOGIN_STEPS[stepIdx].promptKey);
    speakAndMaybeListen(promptText, lang, handsFreeActiveRef.current);
    return () => {
      abortRecognition();
      stopSpeaking();
    };
  }, [stepIdx, lang, speakAndMaybeListen, abortRecognition, t]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      handsFreeActiveRef.current = false;
      abortRecognition();
      stopSpeaking();
    };
  }, [abortRecognition]);

  const handleToggleListening = () => {
    if (isListening) {
      handsFreeActiveRef.current = false;
      stopListening();
      return;
    }
    handsFreeActiveRef.current = true;
    startListening();
  };

  const handleNextOrSubmit = () => {
    if (stepIdx === 0) {
      const digits = credentials.phone.replace(/\D/g, "");
      if (digits.length < 10) {
        setStepError(t("voice_phone_invalid"));
        if (!voiceMuted) speakPrompt(t("voice_phone_invalid"), lang);
        return;
      }
      stopListening();
      setHeardText("");
      setStepError(null);
      setStepIdx(1);
      return;
    }

    if (credentials.pin.trim().length < 6) {
      setStepError(t("voice_login_pin_short"));
      if (!voiceMuted) speakPrompt(t("voice_login_pin_short"), lang);
      return;
    }
    handsFreeActiveRef.current = false;
    stopListening();
    onComplete(credentials);
  };

  const StepIcon = activeStep.icon;
  const currentValue = credentials[activeStep.key];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Language & Audio Controls */}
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
              onClick={() => {
                stopListening();
                setHeardText("");
                setStepError(null);
                setLang(item.code);
              }}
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
            onClick={() => speakAndMaybeListen(t(activeStep.promptKey), lang, false)}
            disabled={!ttsSupported || voiceMuted}
            style={{ padding: "6px 12px", fontSize: "0.82rem" }}
          >
            <Volume2 size={16} />
            <span>{t("voice_listen_again")}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              const nextMuted = !voiceMuted;
              voiceMutedRef.current = nextMuted;
              setVoiceMuted(nextMuted);
              if (nextMuted) {
                stopSpeaking();
                setIsSpeaking(false);
              } else if (!isListeningRef.current) {
                speakAndMaybeListen(t(activeStep.promptKey), lang, false);
              }
            }}
            style={{
              padding: "6px 12px",
              fontSize: "0.82rem",
              borderColor: voiceMuted ? "var(--color-danger)" : "var(--color-primary)",
              background: voiceMuted ? "var(--color-danger-soft)" : "var(--color-primary-soft)",
              color: voiceMuted ? "var(--color-danger)" : "var(--color-primary)",
            }}
          >
            {voiceMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span>{voiceMuted ? t("voice_unmute") : t("voice_mute")}</span>
          </button>
        </div>
      </div>

      {/* Main Prompt Card */}
      <div style={{
        padding: 20,
        borderRadius: "var(--radius-md)",
        background: "var(--color-primary-soft)",
        border: "1px solid var(--color-primary-tint)",
        textAlign: "center",
      }}>
        <div style={{
          width: 48,
          height: 48,
          borderRadius: "50%",
          background: "var(--color-primary)",
          color: "#fff",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 8,
        }}>
          <StepIcon size={24} />
        </div>

        <h3 style={{ fontSize: "1.15rem", fontWeight: 800, color: "var(--text-main)", marginBottom: 6 }}>
          {t(activeStep.titleKey)}
        </h3>
        <p style={{ fontSize: "0.92rem", color: "var(--text-muted)", marginBottom: 16 }}>
          {t(activeStep.promptKey)}
        </p>

        <button
          type="button"
          onClick={handleToggleListening}
          disabled={!sttSupported || isSubmitting}
          style={{
            width: 88,
            height: 88,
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
            opacity: sttSupported ? 1 : 0.5,
          }}
        >
          {isListening ? <Mic size={30} /> : <MicOff size={30} />}
          <span style={{ fontSize: "0.7rem", fontWeight: 700 }}>
            {isListening ? t("voice_stop_mic") : t("voice_tap_mic")}
          </span>
        </button>

        <div style={{ marginTop: 10, fontSize: "0.82rem", fontWeight: 600, color: isListening ? "var(--color-primary)" : "var(--color-danger)" }}>
          {isListening ? t("voice_listening") : isSpeaking ? t("voice_speaking") : t("voice_ready")}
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
      </div>

      <input
        type={activeStep.key === "phone" ? "tel" : "password"}
        maxLength={activeStep.maxLength}
        className="form-control"
        style={{ fontSize: "1.1rem", padding: "12px 14px", textAlign: "center", fontWeight: 700 }}
        placeholder={activeStep.key === "phone" ? "10-digit mobile number" : "6-digit Voice PIN or password"}
        value={currentValue}
        onChange={(e) => {
          let val = e.target.value;
          if (activeStep.key === "phone") val = val.replace(/\D/g, "").slice(0, 10);
          setCredentials((prev) => ({ ...prev, [activeStep.key]: val }));
          setStepError(null);
        }}
      />

      {stepError && (
        <div className="alert-banner alert-danger" style={{ fontSize: "0.85rem" }}>
          <AlertTriangle size={18} />
          <span>{stepError}</span>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={isSubmitting}
          onClick={() => {
            if (stepIdx === 0) {
              handsFreeActiveRef.current = false;
              stopListening();
              stopSpeaking();
              onCancel();
            } else {
              stopListening();
              setHeardText("");
              setStepError(null);
              setStepIdx(0);
            }
          }}
          style={{ flex: 1, justifyContent: "center" }}
        >
          <ArrowLeft size={16} />
          <span>{stepIdx === 0 ? t("voice_back_to_form") : t("voice_prev")}</span>
        </button>

        <button
          type="button"
          className="btn btn-primary"
          disabled={isSubmitting}
          onClick={handleNextOrSubmit}
          style={{ flex: 1.5, justifyContent: "center" }}
        >
          {stepIdx === 0 ? (
            <>
              <span>{t("voice_next")}</span>
              <ArrowRight size={16} />
            </>
          ) : (
            <>
              <Check size={16} />
              <span>{isSubmitting ? t("voice_login_signing_in") : t("voice_login_submit")}</span>
            </>
          )}
        </button>
      </div>

      {currentValue && (
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setCredentials((prev) => ({ ...prev, [activeStep.key]: "" }));
            setHeardText("");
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
