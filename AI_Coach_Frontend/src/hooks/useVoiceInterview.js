import { useState, useEffect, useRef, useCallback } from "react";

// SpeechRecognition Polyfill check
const SpeechRecognition =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

const AudioContextClass =
  typeof window !== "undefined"
    ? window.AudioContext || window.webkitAudioContext
    : null;

const FILLER_REGEX = /\b(um+|uh+|like|basically|actually|literally|you know|kind of|kinda|sort of)\b/gi;

export function useVoiceInterview() {
  // Speech-to-Text State
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [finalTranscript, setFinalTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micError, setMicError] = useState(null);
  const isSpeechRecognitionSupported = Boolean(SpeechRecognition);

  const finalTranscriptRef = useRef("");
  const interimTranscriptRef = useRef("");
  const recognitionRef = useRef(null);
  const isIntentionallyListeningRef = useRef(false);

  // Audio Telemetry & Acoustic Tracking Refs
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const audioStreamRef = useRef(null);
  const audioTimerRef = useRef(null);
  const telemetryRef = useRef({
    startTime: null,
    firstSpeechTime: null,
    totalSpeakingMs: 0,
    pauseStartTime: null,
    pauseCount: 0,
    longPauseCount: 0,
    totalPauseDurationSec: 0,
  });

  const [liveAudioMetrics, setLiveAudioMetrics] = useState({
    wpm: 0,
    pauseCount: 0,
    fillerWordCount: 0,
    fillerWords: [],
    speechContinuityScore: 100,
    speakingDurationSec: 0,
    totalDurationSec: 0,
    isMeasured: false,
  });

  // Keep refs in sync with state
  useEffect(() => {
    finalTranscriptRef.current = finalTranscript;
  }, [finalTranscript]);

  useEffect(() => {
    interimTranscriptRef.current = interimTranscript;
  }, [interimTranscript]);

  // Flush any lingering interim transcript into final transcript
  const flushTranscript = useCallback(() => {
    const interim = interimTranscriptRef.current.trim();
    if (interim) {
      setFinalTranscript((prev) => {
        const separator = prev && !prev.endsWith(" ") ? " " : "";
        const combined = (prev + separator + interim).trim();
        finalTranscriptRef.current = combined;
        return combined;
      });
      interimTranscriptRef.current = "";
      setInterimTranscript("");
    }
  }, []);

  // Get full combined transcript (final + active interim)
  const getCompleteTranscript = useCallback(() => {
    const finalT = finalTranscriptRef.current.trim();
    const interimT = interimTranscriptRef.current.trim();
    if (!interimT) return finalT;
    if (!finalT) return interimT;
    return `${finalT} ${interimT}`.trim();
  }, []);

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
          const conf = typeof res[0]?.confidence === "number" && res[0].confidence > 0 ? res[0].confidence : null;
          if (res.isFinal) {
            newFinal += (newFinal ? " " : "") + text;
            if (conf !== null && telemetryRef.current) {
              telemetryRef.current.confidenceSum = (telemetryRef.current.confidenceSum || 0) + conf;
              telemetryRef.current.confidenceCount = (telemetryRef.current.confidenceCount || 0) + 1;
            }
          } else {
            currentInterim += text;
          }
        }

        if (newFinal.trim()) {
          setFinalTranscript((prev) => {
            const separator = prev && !prev.endsWith(" ") ? " " : "";
            const combined = (prev + separator + newFinal.trim()).trim();
            finalTranscriptRef.current = combined;
            return combined;
          });
        }
        interimTranscriptRef.current = currentInterim;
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
        // Flush any lingering interim text into final rather than dropping it
        if (interimTranscriptRef.current.trim()) {
          const lingering = interimTranscriptRef.current.trim();
          setFinalTranscript((prev) => {
            const separator = prev && !prev.endsWith(" ") ? " " : "";
            const combined = (prev + separator + lingering).trim();
            finalTranscriptRef.current = combined;
            return combined;
          });
          interimTranscriptRef.current = "";
        }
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

  const stopAudioTelemetry = useCallback(() => {
    if (audioTimerRef.current) {
      clearInterval(audioTimerRef.current);
      audioTimerRef.current = null;
    }
    if (audioStreamRef.current) {
      try {
        audioStreamRef.current.getTracks().forEach((t) => t.stop());
      } catch {}
      audioStreamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      try {
        audioContextRef.current.close();
      } catch {}
      audioContextRef.current = null;
    }
  }, []);

  const startAudioTelemetry = useCallback(async () => {
    stopAudioTelemetry();
    telemetryRef.current = {
      startTime: Date.now(),
      firstSpeechTime: null,
      totalSpeakingMs: 0,
      pauseStartTime: null,
      pauseCount: 0,
      longPauseCount: 0,
      totalPauseDurationSec: 0,
    };

    if (!AudioContextClass || !navigator?.mediaDevices?.getUserMedia) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      audioStreamRef.current = stream;

      const audioCtx = new AudioContextClass();
      audioContextRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.3;
      source.connect(analyser);
      analyserRef.current = analyser;

      const buffer = new Float32Array(analyser.frequencyBinCount);
      const SAMPLE_INTERVAL_MS = 150;

      audioTimerRef.current = setInterval(() => {
        if (!analyserRef.current) return;
        analyserRef.current.getFloatTimeDomainData(buffer);

        let sumSquare = 0;
        for (let i = 0; i < buffer.length; i++) {
          sumSquare += buffer[i] * buffer[i];
        }
        const rms = Math.sqrt(sumSquare / buffer.length);
        const isSpeakingNow = rms > 0.025;
        const now = Date.now();
        const tel = telemetryRef.current;

        if (isSpeakingNow) {
          if (!tel.firstSpeechTime) {
            tel.firstSpeechTime = now;
          }
          if (tel.pauseStartTime) {
            const pauseLen = (now - tel.pauseStartTime) / 1000;
            if (pauseLen >= 0.8) {
              tel.pauseCount += 1;
              tel.totalPauseDurationSec += pauseLen;
              if (pauseLen >= 2.0) {
                tel.longPauseCount += 1;
              }
            }
            tel.pauseStartTime = null;
          }
          tel.totalSpeakingMs += SAMPLE_INTERVAL_MS;
        } else {
          if (tel.firstSpeechTime && !tel.pauseStartTime) {
            tel.pauseStartTime = now;
          }
        }

        const totalSec = Math.max(1, (now - tel.startTime) / 1000);
        const speakingSec = Math.max(0.5, tel.totalSpeakingMs / 1000);
        const text = getCompleteTranscript();
        const words = text.trim().split(/\s+/).filter(Boolean);
        const liveWpm = Math.round(words.length / (speakingSec / 60));
        const fillers = (text.match(FILLER_REGEX) || []).map((w) => w.toLowerCase());

        let continuity = 100 - tel.longPauseCount * 10 - tel.pauseCount * 2;
        if (words.length > 5 && fillers.length > 0) {
          const ratio = fillers.length / words.length;
          if (ratio > 0.08) continuity -= 18;
          else if (ratio > 0.04) continuity -= 8;
        }
        continuity = Math.max(25, Math.min(100, Math.round(continuity)));

        setLiveAudioMetrics({
          wpm: liveWpm,
          pauseCount: tel.pauseCount,
          longPauseCount: tel.longPauseCount,
          fillerWordCount: fillers.length,
          fillerWords: [...new Set(fillers)],
          speechContinuityScore: continuity,
          speakingDurationSec: Number(speakingSec.toFixed(1)),
          totalDurationSec: Number(totalSec.toFixed(1)),
          isMeasured: true,
        });
      }, SAMPLE_INTERVAL_MS);
    } catch (audioErr) {
      console.warn("Acoustic telemetry initialization notice:", audioErr.message);
    }
  }, [getCompleteTranscript, stopAudioTelemetry]);

  const getAudioMetrics = useCallback(() => {
    const tel = telemetryRef.current;
    const now = Date.now();
    const startTime = tel.startTime || now;
    let finalPauses = tel.pauseCount;
    let finalLongPauses = tel.longPauseCount;
    let totalPauseSec = tel.totalPauseDurationSec;

    if (tel.pauseStartTime) {
      const lingering = (now - tel.pauseStartTime) / 1000;
      if (lingering >= 0.8) {
        finalPauses += 1;
        totalPauseSec += lingering;
        if (lingering >= 2.0) {
          finalLongPauses += 1;
        }
      }
    }

    const totalDurationSec = Number((Math.max(1, now - startTime) / 1000).toFixed(1));
    const speakingDurationSec = Number((tel.totalSpeakingMs / 1000).toFixed(1));
    const activeSec = speakingDurationSec > 0 ? speakingDurationSec : totalDurationSec;
    const text = getCompleteTranscript();
    const words = text.trim().split(/\s+/).filter(Boolean);
    const wpm = words.length > 0 ? Math.round(words.length / (activeSec / 60)) : 0;
    const rawFillers = (text.match(FILLER_REGEX) || []).map((w) => w.toLowerCase());
    const avgPauseSec = finalPauses > 0 ? Number((totalPauseSec / finalPauses).toFixed(2)) : 0;

    let continuity = 100 - finalLongPauses * 10 - finalPauses * 2;
    if (words.length > 5 && rawFillers.length > 0) {
      const ratio = rawFillers.length / words.length;
      if (ratio > 0.08) continuity -= 18;
      else if (ratio > 0.04) continuity -= 8;
    }
    continuity = Math.max(25, Math.min(100, Math.round(continuity)));

    const responseLatencySec = tel.firstSpeechTime
      ? Number(((tel.firstSpeechTime - startTime) / 1000).toFixed(1))
      : 0;

    const confCount = tel.confidenceCount || 0;
    const transcriptionQuality =
      confCount > 0 ? Math.max(0, Math.min(100, Math.round((tel.confidenceSum / confCount) * 100))) : null;
    const transcriptionStatus =
      confCount > 0 ? "measured" : words.length > 0 ? "confidence_unavailable" : "no_speech";

    return {
      wpm,
      totalDurationSec,
      speakingDurationSec,
      pauseCount: finalPauses,
      longPauseCount: finalLongPauses,
      avgPauseDurationSec: avgPauseSec,
      fillerWordCount: rawFillers.length,
      fillerWords: [...new Set(rawFillers)],
      speechContinuityScore: continuity,
      responseLatencySec,
      transcriptionQuality,
      transcriptionStatus,
      isMeasured: Boolean(totalDurationSec > 2 && words.length > 0),
    };
  }, [getCompleteTranscript]);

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
      startAudioTelemetry();
    } catch (err) {
      if (err.name !== "InvalidStateError") {
        console.warn("Speech start exception:", err);
      }
    }
  }, [startAudioTelemetry]);

  // Pause Voice Recording
  const pauseRecording = useCallback(() => {
    setIsPaused(true);
    isIntentionallyListeningRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {}
    stopAudioTelemetry();
    setIsRecording(false);
  }, [stopAudioTelemetry]);

  // Stop Voice Recording
  const stopRecording = useCallback(() => {
    isIntentionallyListeningRef.current = false;
    setIsPaused(false);
    flushTranscript();
    try {
      recognitionRef.current?.stop();
    } catch {}
    stopAudioTelemetry();
    setIsRecording(false);
  }, [flushTranscript, stopAudioTelemetry]);

  // Restart / Clear Recording for current question
  const restartRecording = useCallback(() => {
    stopRecording();
    finalTranscriptRef.current = "";
    interimTranscriptRef.current = "";
    setFinalTranscript("");
    setInterimTranscript("");
    setTimeout(() => {
      startRecording();
    }, 200);
  }, [startRecording, stopRecording]);

  // Reset transcript completely (e.g. moving between questions)
  const resetTranscript = useCallback((initialText = "") => {
    isIntentionallyListeningRef.current = false;
    setIsPaused(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsRecording(false);
    finalTranscriptRef.current = initialText;
    interimTranscriptRef.current = "";
    setFinalTranscript(initialText);
    setInterimTranscript("");
  }, []);

  // Set manual transcript (when user edits in text mode)
  const setTranscript = useCallback((text) => {
    finalTranscriptRef.current = text;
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

  // Stop speech and audio telemetry on unmount
  useEffect(() => {
    return () => {
      stopSpeaking();
      stopAudioTelemetry();
    };
  }, [stopSpeaking, stopAudioTelemetry]);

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
    flushTranscript,
    getCompleteTranscript,

    // Audio Telemetry
    liveAudioMetrics,
    getAudioMetrics,

    // TTS
    isSpeaking,
    isTtsMuted,
    speakQuestion,
    stopSpeaking,
    toggleMuteTts,
  };
}
