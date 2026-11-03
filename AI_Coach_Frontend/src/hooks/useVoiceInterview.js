import { useState, useEffect, useRef, useCallback } from "react";

// SpeechRecognition Polyfill check
const SpeechRecognition =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

export function useVoiceInterview() {
  // Speech-to-Text State
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micError, setMicError] = useState(null);
  const isSpeechRecognitionSupported = Boolean(SpeechRecognition);

  const recognitionRef = useRef(null);
  const isIntentionallyListeningRef = useRef(false);

  // Text-to-Speech (TTS) State
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isTtsMuted, setIsTtsMuted] = useState(false);
  const lastSpokenTextRef = useRef("");

  // Initialize SpeechRecognition instance
  useEffect(() => {
    if (!SpeechRecognition) return;

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onstart = () => {
        setMicError(null);
        setIsRecording(true);
        setIsPaused(false);
      };

      recognition.onresult = (event) => {
        let currentInterim = "";
        let newFinal = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript || "";
          if (res.isFinal) {
            newFinal += (newFinal ? " " : "") + text;
          } else {
            currentInterim += text;
          }
        }

        if (newFinal.trim()) {
          setFinalTranscript((prev) => {
            const separator = prev && !prev.endsWith(" ") ? " " : "";
            return (prev + separator + newFinal.trim()).trim();
          });
        }
        setInterimTranscript(currentInterim);
      };

      recognition.onerror = (event) => {
        console.warn("SpeechRecognition error:", event.error);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicError("Microphone access denied. Please grant microphone permission in your browser.");
          setIsRecording(false);
          isIntentionallyListeningRef.current = false;
        } else if (event.error === "no-speech") {
          // Normal silence, keep waiting
        } else if (event.error === "network") {
          setMicError("Network error during speech recognition. You can switch to Text Mode.");
        }
      };

      recognition.onend = () => {
        setInterimTranscript("");
        // If continuous listening is desired and not paused, restart seamlessly
        if (isIntentionallyListeningRef.current && !isPaused) {
          try {
            recognition.start();
          } catch {
            // Already started or busy
          }
        } else {
          setIsRecording(false);
        }
      };

      recognitionRef.current = recognition;
    } catch (err) {
      console.warn("SpeechRecognition init error:", err);
    }

    return () => {
      isIntentionallyListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, [isPaused]);

  // Start Voice Recording
  const startRecording = useCallback(() => {
    setMicError(null);
    if (!SpeechRecognition) {
      setMicError("Speech recognition is not supported in this browser. Please use Text Mode.");
      return;
    }

    isIntentionallyListeningRef.current = true;
    setIsPaused(false);

    try {
      recognitionRef.current?.start();
      setIsRecording(true);
    } catch (err) {
      // If already started, ignore
      if (err.name !== "InvalidStateError") {
        console.warn("Speech start exception:", err);
      }
    }
  }, []);

  // Pause Voice Recording
  const pauseRecording = useCallback(() => {
    setIsPaused(true);
    isIntentionallyListeningRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsRecording(false);
  }, []);

  // Stop Voice Recording
  const stopRecording = useCallback(() => {
    isIntentionallyListeningRef.current = false;
    setIsPaused(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsRecording(false);
    setInterimTranscript("");
  }, []);

  // Restart / Clear Recording for current question
  const restartRecording = useCallback(() => {
    stopRecording();
    setFinalTranscript("");
    setInterimTranscript("");
    setTimeout(() => {
      startRecording();
    }, 200);
  }, [startRecording, stopRecording]);

  // Reset transcript completely (e.g. moving between questions)
  const resetTranscript = useCallback((initialText = "") => {
    stopRecording();
    setFinalTranscript(initialText);
    setInterimTranscript("");
  }, [stopRecording]);

  // Set manual transcript (when user edits in text mode)
  const setTranscript = useCallback((text) => {
    setFinalTranscript(text);
  }, []);

  // -------------------------------------------------------------
  // Text-To-Speech (Interviewer Speaking the Question)
  // -------------------------------------------------------------
  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsSpeaking(false);
  }, []);

  const speakQuestion = useCallback(
    (text, force = false) => {
      if (typeof window === "undefined" || !window.speechSynthesis) return;
      if (isTtsMuted && !force) return;
      if (!text || (!force && lastSpokenTextRef.current === text)) return;

      lastSpokenTextRef.current = text;
      stopSpeaking();

      const cleanText = String(text).replace(/<\/?[^>]+(>|$)/g, "");
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = 0.95;
      utterance.pitch = 1.0;
      utterance.lang = "en-US";

      // Select natural English voice if available
      const voices = window.speechSynthesis.getVoices();
      const naturalVoice =
        voices.find((v) => v.lang.startsWith("en") && (v.name.includes("Natural") || v.name.includes("Google") || v.name.includes("Samantha") || v.name.includes("Daniel"))) ||
        voices.find((v) => v.lang.startsWith("en")) ||
        voices[0];

      if (naturalVoice) {
        utterance.voice = naturalVoice;
      }

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    },
    [isTtsMuted, stopSpeaking]
  );

  const toggleMuteTts = useCallback(() => {
    setIsTtsMuted((prev) => {
      if (!prev) stopSpeaking();
      return !prev;
    });
  }, [stopSpeaking]);

  // Stop speech on unmount
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, [stopSpeaking]);

  return {
    isRecording,
    isPaused,
    finalTranscript,
    interimTranscript,
    micError,
    isSpeechRecognitionSupported,
    startRecording,
    pauseRecording,
    stopRecording,
    restartRecording,
    resetTranscript,
    setTranscript,

    // TTS
    isSpeaking,
    isTtsMuted,
    speakQuestion,
    stopSpeaking,
    toggleMuteTts,
  };
}
