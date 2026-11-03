import CameraAnalysis from "./CameraAnalysis";
import { HelpCircle, TrendingUp, Sparkles, X } from "lucide-react";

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

        {followups?.map((question, index) => (
          <button
            key={index}
            type="button"
            className="iv-followup-chip"
            onClick={() => onFollowupClick?.(question)}
          >
            {question}
          </button>
        ))}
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
