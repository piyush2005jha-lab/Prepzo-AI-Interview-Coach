import { useEffect, useRef, useState } from "react";
import { RotateCcw, Pause, Play, Copy, Mic } from "lucide-react";

function formatTime(totalSeconds) {
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");

  return `${minutes}:${seconds}`;
}

const WAVE_DELAYS = [
  0,
  0.1,
  0.2,
  0.3,
  0.15,
  0.05,
  0.25,
  0.1,
  0.3,
];

export default function VoiceRecorder({
  isRecording = false,
  isPaused = false,
  finalText = "",
  interimText = "",
  micError = null,
  audioMetrics = null,
  onStart,
  onRestart,
  onPause,
  onStop,
  onCopyTranscript,
}) {
  const [seconds, setSeconds] = useState(0);
  const intervalRef = useRef(null);

  // Timer
  useEffect(() => {
    if (isRecording && !isPaused) {
      intervalRef.current = setInterval(() => {
        setSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      clearInterval(intervalRef.current);
    }

    return () => {
      clearInterval(intervalRef.current);
    };
  }, [isRecording, isPaused]);

  const handleRestart = () => {
    setSeconds(0);
    onRestart?.();
  };

  const handleMicClick = () => {
    if (isRecording) {
      onPause?.();
    } else {
      onStart?.();
    }
  };

  return (
    <div className="iv-voice-mode">
      {/* Mic Animation */}
      <div
        className={`iv-mic-ring ${isRecording ? "recording" : ""}`}
        onClick={handleMicClick}
        role="button"
        tabIndex={0}
        title={isRecording ? "Click to pause recording" : "Click to start recording"}
        style={{ cursor: "pointer" }}
      >
        <div className="iv-mic-core">
          <Mic
            size={22}
            color={isRecording ? "#C89B3C" : "#0B0B0D"}
            strokeWidth={1.8}
          />
        </div>
      </div>

      {/* Waveform */}
      <div className="iv-waveform" style={{ opacity: isRecording && !isPaused ? 1 : 0.25 }}>
        {WAVE_DELAYS.map((delay, index) => (
          <i
            key={index}
            style={{
              animationDelay: `${delay}s`,
              animationPlayState: isRecording && !isPaused ? "running" : "paused",
            }}
          />
        ))}
      </div>

      {/* Timer */}
      <div className="iv-rec-timer">{formatTime(seconds)}</div>

      {/* Live Acoustic Telemetry Strip */}
      {audioMetrics?.isMeasured && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexWrap: "wrap",
            gap: "10px",
            fontSize: "12px",
            color: "rgba(255, 255, 255, 0.7)",
            background: "rgba(200, 155, 60, 0.08)",
            border: "1px solid rgba(200, 155, 60, 0.22)",
            borderRadius: "20px",
            padding: "4px 14px",
            margin: "8px auto",
            maxWidth: "92%",
          }}
        >
          <span style={{ color: "#F0D78C", fontWeight: 600 }}>
            ⚡ {audioMetrics.wpm || 0} WPM
            <span style={{ fontSize: "11px", opacity: 0.8, marginLeft: "4px" }}>
              {audioMetrics.wpm >= 120 && audioMetrics.wpm <= 165
                ? "(Optimal)"
                : audioMetrics.wpm > 165
                ? "(Fast)"
                : "(Slow)"}
            </span>
          </span>
          <span style={{ opacity: 0.4 }}>•</span>
          <span>⏸ {audioMetrics.pauseCount || 0} Pauses</span>
          <span style={{ opacity: 0.4 }}>•</span>
          <span>
            💬 {audioMetrics.fillerWordCount || 0} Fillers
            {audioMetrics.fillerWords?.length > 0 && (
              <span style={{ color: "rgba(255,255,255,0.45)", marginLeft: "4px" }}>
                ({audioMetrics.fillerWords.slice(0, 2).join(", ")})
              </span>
            )}
          </span>
        </div>
      )}

      {/* Controls */}
      <div className="iv-voice-controls">
        <button
          className="iv-vc-btn"
          title="Restart recording"
          onClick={handleRestart}
          type="button"
        >
          <RotateCcw size={17} />
        </button>

        <button
          className="iv-vc-btn"
          title={isRecording && !isPaused ? "Pause" : "Record"}
          onClick={isRecording && !isPaused ? onPause : onStart}
          type="button"
        >
          {isRecording && !isPaused ? <Pause size={17} /> : <Play size={17} />}
        </button>

        <button
          className="iv-vc-btn stop"
          title="Stop recording"
          onClick={onStop}
          type="button"
        >
          <span className="iv-stop-square" />
        </button>
      </div>

      {/* Transcript */}
      <div className="iv-transcript-box">
        <div className="iv-transcript-head">
          <div className="iv-transcript-label">
            <span
              className="iv-live-mini-dot"
              style={{
                background: isRecording ? "#48bb78" : "#888",
                animation: isRecording ? "iv-pulse 1.5s infinite" : "none",
              }}
            />
            {isRecording ? "Live Transcript (Listening...)" : "Voice Transcript"}
          </div>

          <button
            className="iv-transcript-copy"
            title="Copy transcript"
            onClick={onCopyTranscript}
            type="button"
          >
            <Copy size={13} />
          </button>
        </div>

        {micError && (
          <div
            style={{
              padding: "8px 12px",
              fontSize: "12px",
              color: "#ff9b82",
              background: "rgba(255, 90, 70, 0.08)",
              borderRadius: "8px",
              margin: "6px 0",
            }}
          >
            {micError}
          </div>
        )}

        <div className="iv-transcript-text">
          {finalText && <span className="final">{finalText} </span>}

          {interimText && <span className="interim">{interimText}</span>}

          {!finalText && !interimText && (
            <span style={{ color: "rgba(255, 255, 255, 0.3)", fontStyle: "italic", fontSize: "13px" }}>
              {isRecording
                ? "Listening to your voice... start speaking your answer."
                : "Click the microphone button to start voice recording, or switch to Text Mode."}
            </span>
          )}

          {(finalText || interimText || isRecording) && (
            <span className="iv-transcript-cursor" />
          )}
        </div>
      </div>
    </div>
  );
}
