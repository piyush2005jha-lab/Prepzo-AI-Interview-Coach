import { useState } from "react";
import VoiceRecorder from "./VoiceRecorder";
import TextAnswer from "./TextAnswer";

export default function AnswerPanel({
  mode: controlledMode,
  onModeChange,
  finalTranscript = "",
  interimTranscript = "",
  textAnswer = "",
  onTextAnswerChange,
  isRecording = false,
  isPaused = false,
  micError = null,
  audioMetrics = null,

  onStartRecording,
  onRestartRecording,
  onPauseRecording,
  onStopRecording,
  onCopyTranscript,

  onPrevious,
  onSkip,
  onEndInterview,
  onNextQuestion,

  isFirstQuestion = false,
  isLastQuestion = false,
  isSubmitting = false,
}) {
  const [internalMode, setInternalMode] = useState("voice");
  const mode = controlledMode || internalMode;

  const setMode = (newMode) => {
    setInternalMode(newMode);
    onModeChange?.(newMode);
  };

  // Combine transcripts or manual text
  const currentAnswer = textAnswer || finalTranscript;

  const handleTextChange = (val) => {
    onTextAnswerChange?.(val);
  };

  return (
    <>
      {/* Answer Card */}
      <div className="iv-answer-card">
        {/* Mode Switch */}
        <div className="iv-mode-switch">
          <button
            type="button"
            className={`iv-mode-btn ${mode === "voice" ? "active" : ""}`}
            onClick={() => setMode("voice")}
          >
            Voice Mode
          </button>

          <button
            type="button"
            className={`iv-mode-btn ${mode === "text" ? "active" : ""}`}
            onClick={() => setMode("text")}
          >
            Text Mode
          </button>
        </div>

        {/* Content */}
        {mode === "voice" ? (
          <VoiceRecorder
            isRecording={isRecording}
            isPaused={isPaused}
            finalText={finalTranscript}
            interimText={interimTranscript}
            micError={micError}
            audioMetrics={audioMetrics}
            onStart={onStartRecording}
            onRestart={onRestartRecording}
            onPause={onPauseRecording}
            onStop={onStopRecording}
            onCopyTranscript={onCopyTranscript}
          />
        ) : (
          <TextAnswer
            value={currentAnswer}
            onChange={handleTextChange}
            aiAnalyzing={Boolean(isSubmitting)}
          />
        )}
      </div>

      {/* Actions */}
      <div className="iv-action-row">
        <div className="iv-action-left">
          <button
            type="button"
            className="iv-btn"
            onClick={onPrevious}
            disabled={isFirstQuestion || isSubmitting}
          >
            ← Previous
          </button>

          <button
            type="button"
            className="iv-btn"
            onClick={onSkip}
            disabled={isSubmitting}
          >
            Skip
          </button>
        </div>

        <div className="iv-action-right">
          <button
            type="button"
            className="iv-btn danger"
            onClick={onEndInterview}
            disabled={isSubmitting}
          >
            End Interview
          </button>

          <button
            type="button"
            className="iv-btn primary"
            onClick={onNextQuestion}
            disabled={isSubmitting}
          >
            {isSubmitting
              ? "Evaluating..."
              : isLastQuestion
              ? "Finish & Review"
              : "Next Question →"}
          </button>
        </div>
      </div>
    </>
  );
}
