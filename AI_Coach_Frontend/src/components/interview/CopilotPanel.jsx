import CameraAnalysis from "./CameraAnalysis";
import { HelpCircle, TrendingUp, Sparkles, X, Send, RotateCcw, CheckCircle2, AlertCircle } from "lucide-react";

const DEFAULT_FOLLOWUPS = [
  "How would you handle a hot key that suddenly goes viral?",
  "What happens if two users request the same custom alias simultaneously?",
  "How would you scale this to 10B redirects per day?",
];

export default function CopilotPanel({
  status = "Ready", // "Listening" | "Thinking" | "Ready"
  analysingText = "Ready to analyze your technical response and architecture.",
  followups = DEFAULT_FOLLOWUPS,
  hintPrefix = "Consider mentioning ",
  hintBold = "key architectural trade-offs",
  hintSuffix = " to demonstrate deep engineering judgment.",
  cameraProps,
  copilotResponse = null,
  onClearResponse,
  onExplainConcept,
  onImproveAnswer,
  onGenerateResponse,
  onFollowupClick,
  followUpState = null,
  onFollowUpDraftChange,
  onSubmitFollowUp,
  onCancelFollowUp,
}) {
  return (
    <aside className="iv-copilot">
      {/* Real AI Camera */}
      <CameraAnalysis {...cameraProps} />

      {/* Header */}
      <div className="iv-copilot-header">
        <div className="iv-avatar">P</div>

        <div>
          <div className="iv-copilot-name">Prepzo Copilot</div>

          <div className="iv-copilot-status">
            <span
              className="iv-status-dot"
              style={{
                background:
                  status === "Listening"
                    ? "#48bb78"
                    : status === "Thinking"
                    ? "#C89B3C"
                    : "#a0aec0",
              }}
            />
            {status}
          </div>
        </div>
      </div>

      {/* Thinking Bubble */}
      <div className="iv-typing-bubble">
        {analysingText}

        {status === "Thinking" && (
          <div className="iv-typing-dots">
            <span />
            <span />
            <span />
          </div>
        )}
      </div>

      {/* Copilot Dialog / Guidance when active */}
      {copilotResponse && (
        <div
          className="iv-copilot-section"
          style={{
            background: "rgba(200, 155, 60, 0.08)",
            border: "1px solid rgba(200, 155, 60, 0.3)",
            borderRadius: "12px",
            padding: "12px",
            position: "relative",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
            <span style={{ fontSize: "11px", fontWeight: "700", color: "var(--iv-gold, #C89B3C)" }}>
              {copilotResponse.title || "Copilot Guidance"}
            </span>
            <button
              type="button"
              onClick={onClearResponse}
              style={{ background: "none", border: "none", color: "#aaa", cursor: "pointer", padding: "2px" }}
              title="Dismiss"
            >
              <X size={12} />
            </button>
          </div>
          <div style={{ fontSize: "12px", lineHeight: "1.45", color: "var(--iv-text-light, #eee)" }}>
            {copilotResponse.text}
          </div>
        </div>
      )}

      {/* Follow Ups */}
      <div className="iv-copilot-section">
        <div className="iv-label">Suggested Follow-ups</div>

        {followups?.map((question, index) => {
          const isSelected = followUpState?.selectedQuestion === question;
          return (
            <button
              key={index}
              type="button"
              className="iv-followup-chip"
              disabled={Boolean(followUpState?.submitted) && !isSelected}
              style={
                isSelected
                  ? { borderColor: "var(--iv-gold, #C89B3C)", background: "rgba(200, 155, 60, 0.14)" }
                  : undefined
              }
              onClick={() => onFollowupClick?.(question)}
            >
              {question}
            </button>
          );
        })}

        {/* Interactive Follow-Up Response & Evaluation Box */}
        {followUpState?.selectedQuestion && (
          <div
            style={{
              marginTop: "10px",
              padding: "12px",
              borderRadius: "10px",
              background: "rgba(255, 255, 255, 0.03)",
              border: "1px solid rgba(200, 155, 60, 0.28)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--iv-gold, #C89B3C)" }}>
                FOLLOW-UP PROBE
              </span>
              {!followUpState.submitted && !followUpState.submitting && (
                <button
                  type="button"
                  onClick={onCancelFollowUp}
                  style={{ background: "none", border: "none", color: "#aaa", cursor: "pointer", padding: "2px" }}
                  title="Close follow-up"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <div style={{ fontSize: "12px", color: "var(--iv-text-light, #eee)", marginBottom: "8px", lineHeight: 1.4 }}>
              {followUpState.selectedQuestion}
            </div>

            {!followUpState.submitted ? (
              <>
                <textarea
                  value={followUpState.draftAnswer || ""}
                  onChange={(e) => onFollowUpDraftChange?.(e.target.value)}
                  disabled={Boolean(followUpState.submitting)}
                  placeholder="Write your follow-up explanation..."
                  rows={3}
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    borderRadius: "8px",
                    padding: "8px 10px",
                    fontSize: "12px",
                    background: "rgba(0, 0, 0, 0.25)",
                    color: "#f5f5f5",
                    border: "1px solid rgba(255, 255, 255, 0.14)",
                    resize: "vertical",
                    marginBottom: "8px",
                  }}
                />

                {followUpState.error && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "11.5px",
                      color: "#f87171",
                      marginBottom: "8px",
                    }}
                  >
                    <AlertCircle size={13} />
                    <span>{followUpState.error}</span>
                  </div>
                )}

                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <button
                    type="button"
                    disabled={
                      Boolean(followUpState.submitting) ||
                      !String(followUpState.draftAnswer || "").trim()
                    }
                    onClick={() => onSubmitFollowUp?.()}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "6px 12px",
                      borderRadius: "8px",
                      border: "none",
                      background: "var(--iv-gold, #C89B3C)",
                      color: "#111",
                      fontSize: "12px",
                      fontWeight: 600,
                      cursor: followUpState.submitting ? "wait" : "pointer",
                      opacity:
                        followUpState.submitting || !String(followUpState.draftAnswer || "").trim()
                          ? 0.6
                          : 1,
                    }}
                  >
                    {followUpState.error && followUpState.retryable ? (
                      <>
                        <RotateCcw size={13} />
                        {followUpState.submitting ? "Retrying..." : "Retry"}
                      </>
                    ) : (
                      <>
                        <Send size={13} />
                        {followUpState.submitting ? "Evaluating..." : "Submit Follow-up"}
                      </>
                    )}
                  </button>
                </div>
              </>
            ) : (
              <div
                style={{
                  marginTop: "6px",
                  padding: "10px",
                  borderRadius: "8px",
                  background: "rgba(72, 187, 120, 0.08)",
                  border: "1px solid rgba(72, 187, 120, 0.3)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "11.5px", fontWeight: 700, color: "#48bb78" }}>
                    <CheckCircle2 size={13} />
                    Follow-Up Evaluated
                  </span>
                  {typeof followUpState.evaluation?.score === "number" && (
                    <span style={{ fontSize: "12px", fontWeight: 700, color: "var(--iv-gold, #C89B3C)" }}>
                      {followUpState.evaluation.score}/100
                    </span>
                  )}
                </div>
                <div style={{ fontSize: "12px", color: "#e5e7eb", lineHeight: 1.45 }}>
                  {followUpState.evaluation?.feedback || "Follow-up response recorded separately (original question score preserved)."}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Hint */}
      <div className="iv-copilot-section">
        <div className="iv-label">AI Hint</div>

        <div className="iv-hint-box">
          {hintPrefix}
          <b>{hintBold}</b>
          {hintSuffix}
        </div>
      </div>

      {/* Actions */}
      <div className="iv-copilot-section">
        <div className="iv-label">Copilot Actions</div>

        <div className="iv-copilot-actions">
          <button
            type="button"
            className="iv-cp-action"
            onClick={onExplainConcept}
          >
            <HelpCircle size={15} />
            Explain this concept
          </button>

          <button
            type="button"
            className="iv-cp-action"
            onClick={onImproveAnswer}
          >
            <TrendingUp size={15} />
            Improve my answer
          </button>

          <button
            type="button"
            className="iv-cp-action"
            onClick={onGenerateResponse}
          >
            <Sparkles size={15} />
            Generate better response
          </button>
        </div>
      </div>
    </aside>
  );
}
