import { CheckCircle2, AlertTriangle, ArrowRight, Home, Video, Award } from "lucide-react";

export default function EvaluationModal({
  isOpen,
  evaluation,
  visionMetrics,
  questions = [],
  onCloseToDashboard,
  onViewHistory,
}) {
  if (!isOpen || !evaluation) return null;

  const overallScore =
    typeof evaluation.overallScore === "number" ? evaluation.overallScore : null;
  const technicalScore =
    typeof evaluation.technicalScore === "number" ? evaluation.technicalScore : null;
  const communicationScore =
    typeof evaluation.communicationScore === "number" ? evaluation.communicationScore : null;
  const rating = evaluation.rating || (overallScore !== null ? "Average" : "Not Evaluated");
  const strengths = evaluation.strengths || [];
  const improvements = evaluation.improvements || [];
  const summary = evaluation.summary || "";
  const recommendations = evaluation.recommendations || [];
  const overallRubricSummary = evaluation.overallRubricSummary || null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(7, 7, 10, 0.88)",
        backdropFilter: "blur(12px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        overflowY: "auto",
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        style={{
          width: "100%",
          maxWidth: "800px",
          background: "linear-gradient(165deg, #18171E 0%, #0F0E12 100%)",
          border: "1px solid rgba(200, 155, 60, 0.35)",
          borderRadius: "18px",
          padding: "28px",
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.8), 0 0 40px rgba(200, 155, 60, 0.1)",
          maxHeight: "90vh",
          overflowY: "auto",
          color: "#fff",
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "22px" }}>
          <div>
            <div style={{ fontSize: "11px", fontWeight: "700", letterSpacing: "1px", textTransform: "uppercase", color: "var(--iv-gold, #C89B3C)", marginBottom: "4px" }}>
              Performance Evaluation Report
            </div>
            <h2 style={{ fontSize: "24px", fontWeight: "700", margin: 0, color: "#fff" }}>
              Interview Results & Analysis
            </h2>
          </div>

          <div
            style={{
              padding: "6px 14px",
              borderRadius: "100px",
              fontSize: "12px",
              fontWeight: "700",
              background:
                rating === "Excellent"
                  ? "rgba(72, 187, 120, 0.2)"
                  : rating === "Good"
                  ? "rgba(200, 155, 60, 0.2)"
                  : "rgba(237, 137, 54, 0.2)",
              color:
                rating === "Excellent"
                  ? "#48bb78"
                  : rating === "Good"
                  ? "#E4C778"
                  : "#ed8936",
              border: "1px solid rgba(200, 155, 60, 0.3)",
            }}
          >
            {rating}
          </div>
        </div>

        {/* Score Cards Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "14px",
            marginBottom: "24px",
          }}
        >
          {/* Overall Score */}
          <div
            style={{
              background: "rgba(255, 255, 255, 0.03)",
              border: "1px solid rgba(200, 155, 60, 0.25)",
              borderRadius: "14px",
              padding: "16px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "12px", color: "#a0aec0", marginBottom: "6px" }}>Overall Score</div>
            <div style={{ fontSize: "36px", fontWeight: "800", color: "var(--iv-gold, #C89B3C)" }}>
              {overallScore !== null ? `${overallScore}%` : "—"}
            </div>
            <div style={{ fontSize: "11px", color: "#888" }}>Aggregated Performance</div>
          </div>

          {/* Technical Correctness */}
          <div
            style={{
              background: "rgba(255, 255, 255, 0.03)",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              borderRadius: "14px",
              padding: "16px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "12px", color: "#a0aec0", marginBottom: "6px" }}>Technical Depth</div>
            <div style={{ fontSize: "36px", fontWeight: "800", color: "#fff" }}>
              {technicalScore !== null ? `${technicalScore}%` : "—"}
            </div>
            <div style={{ fontSize: "11px", color: "#888" }}>Concepts & Reasoning</div>
          </div>

          {/* Communication */}
          <div
            style={{
              background: "rgba(255, 255, 255, 0.03)",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              borderRadius: "14px",
              padding: "16px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "12px", color: "#a0aec0", marginBottom: "6px" }}>Communication Clarity</div>
            <div style={{ fontSize: "36px", fontWeight: "800", color: "#fff" }}>
              {communicationScore !== null ? `${communicationScore}%` : "—"}
            </div>
            <div style={{ fontSize: "11px", color: "#888" }}>Structure & Articulation</div>
          </div>
        </div>

        {/* Visual Presentation Summary (Camera Metrics) */}
        <div
          style={{
            background: "rgba(255, 255, 255, 0.02)",
            border: "1px solid rgba(255, 255, 255, 0.07)",
            borderRadius: "14px",
            padding: "16px",
            marginBottom: "20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
            <Video size={16} color="#C89B3C" />
            <span style={{ fontSize: "13px", fontWeight: "700", color: "#fff" }}>
              Visual Presentation Metrics (Camera Analysis)
            </span>
          </div>

          {visionMetrics?.hasData ? (
            <div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                  gap: "10px",
                  marginBottom: "8px",
                }}
              >
                <div>
                  <div style={{ fontSize: "11px", color: "#888" }}>Eye Contact Proxy</div>
                  <div style={{ fontSize: "16px", fontWeight: "700", color: "#C89B3C" }}>
                    {visionMetrics.eyeContactAvg}%
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "#888" }}>Presentation Composure</div>
                  <div style={{ fontSize: "16px", fontWeight: "700", color: "#C89B3C" }}>
                    {visionMetrics.confidenceAvg}%
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "#888" }}>Visual Attention</div>
                  <div style={{ fontSize: "16px", fontWeight: "700", color: "#C89B3C" }}>
                    {visionMetrics.attentionAvg}%
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "#888" }}>Posture Alignment</div>
                  <div style={{ fontSize: "16px", fontWeight: "700", color: "#C89B3C" }}>
                    {visionMetrics.postureAvg}%
                  </div>
                </div>
              </div>
              <div style={{ fontSize: "10.5px", color: "#777", fontStyle: "italic", lineHeight: "1.4" }}>
                * Note: Visual presentation indicators are physical proxies based on head orientation, camera-facing gaze and posture stability. They do not infer psychological traits, honesty, or technical ability.
              </div>
            </div>
          ) : (
            <div style={{ fontSize: "12px", color: "#888" }}>
              Camera analysis was idle or disabled during this session. Only technical answer text was evaluated.
            </div>
          )}
        </div>

        {/* Summary */}
        {summary && (
          <div style={{ marginBottom: "20px", fontSize: "13px", lineHeight: "1.6", color: "#ccc" }}>
            {summary}
          </div>
        )}

        {/* Question-Specific Evidence Rubric Summary */}
        {overallRubricSummary && (
          <div
            style={{
              background: "rgba(200, 155, 60, 0.05)",
              border: "1px solid rgba(200, 155, 60, 0.25)",
              borderRadius: "14px",
              padding: "16px",
              marginBottom: "20px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "16px" }}>📋</span>
                <span style={{ fontSize: "13px", fontWeight: "700", color: "#fff" }}>
                  Evidence-Based Rubric Summary
                </span>
              </div>
              <span
                style={{
                  fontSize: "12px",
                  fontWeight: "700",
                  color: "var(--iv-gold, #C89B3C)",
                  fontFamily: "monospace",
                }}
              >
                {overallRubricSummary.totalMarksAwarded} / {overallRubricSummary.totalMaxMarks} Marks ({overallRubricSummary.totalPercentage}%)
              </span>
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "11px", padding: "3px 8px", borderRadius: "4px", background: "rgba(72, 187, 120, 0.15)", color: "#48bb78", border: "1px solid rgba(72, 187, 120, 0.3)" }}>
                ✓ {overallRubricSummary.coveredCount} Covered
              </span>
              <span style={{ fontSize: "11px", padding: "3px 8px", borderRadius: "4px", background: "rgba(200, 155, 60, 0.15)", color: "#E4C778", border: "1px solid rgba(200, 155, 60, 0.3)" }}>
                ◐ {overallRubricSummary.partiallyCoveredCount} Partial
              </span>
              <span style={{ fontSize: "11px", padding: "3px 8px", borderRadius: "4px", background: "rgba(237, 137, 54, 0.15)", color: "#ed8936", border: "1px solid rgba(237, 137, 54, 0.3)" }}>
                ✗ {overallRubricSummary.missingCount} Missing
              </span>
              <span style={{ fontSize: "11px", padding: "3px 8px", borderRadius: "4px", background: "rgba(255, 255, 255, 0.05)", color: "#aaa", border: "1px solid rgba(255, 255, 255, 0.1)" }}>
                {overallRubricSummary.totalCriteriaCount} Total Criteria Evaluated
              </span>
            </div>
          </div>
        )}

        {/* Strengths & Improvements */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "24px" }}>
          {/* Strengths */}
          <div
            style={{
              background: "rgba(72, 187, 120, 0.06)",
              border: "1px solid rgba(72, 187, 120, 0.2)",
              borderRadius: "12px",
              padding: "14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px", color: "#48bb78", fontWeight: "700", fontSize: "13px" }}>
              <CheckCircle2 size={15} /> Identified Strengths
            </div>
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px", lineHeight: "1.6", color: "#ddd" }}>
              {strengths.map((str, idx) => (
                <li key={idx}>{str}</li>
              ))}
            </ul>
          </div>

          {/* Improvements */}
          <div
            style={{
              background: "rgba(200, 155, 60, 0.06)",
              border: "1px solid rgba(200, 155, 60, 0.2)",
              borderRadius: "12px",
              padding: "14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px", color: "#E4C778", fontWeight: "700", fontSize: "13px" }}>
              <AlertTriangle size={15} /> Areas for Growth
            </div>
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px", lineHeight: "1.6", color: "#ddd" }}>
              {improvements.map((imp, idx) => (
                <li key={idx}>{imp}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Actionable Recommendations */}
        {recommendations.length > 0 && (
          <div style={{ marginBottom: "24px" }}>
            <div style={{ fontSize: "13px", fontWeight: "700", color: "#fff", marginBottom: "8px", display: "flex", alignItems: "center", gap: "6px" }}>
              <Award size={15} color="#C89B3C" /> Actionable Next Steps
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {recommendations.map((rec, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: "12px",
                    background: "rgba(255, 255, 255, 0.02)",
                    border: "1px solid rgba(255, 255, 255, 0.05)",
                    padding: "8px 12px",
                    borderRadius: "8px",
                    color: "#bbb",
                  }}
                >
                  <b>{i + 1}.</b> {rec}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Modal Buttons */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", borderTop: "1px solid rgba(255, 255, 255, 0.08)", paddingTop: "18px" }}>
          <button
            type="button"
            onClick={onCloseToDashboard}
            style={{
              padding: "10px 18px",
              borderRadius: "10px",
              background: "rgba(255, 255, 255, 0.06)",
              border: "1px solid rgba(255, 255, 255, 0.12)",
              color: "#fff",
              cursor: "pointer",
              fontSize: "13px",
              fontWeight: "600",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <Home size={14} /> Return to Dashboard
          </button>

          <button
            type="button"
            onClick={onViewHistory}
            style={{
              padding: "10px 22px",
              borderRadius: "10px",
              background: "linear-gradient(135deg, #C89B3C, #E4C778)",
              border: "none",
              color: "#0B0B0D",
              cursor: "pointer",
              fontSize: "13px",
              fontWeight: "700",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            View in Mock History <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
