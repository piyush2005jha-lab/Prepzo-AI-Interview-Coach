import { useState } from "react";
import { CheckCircle2, AlertTriangle, ArrowRight, Home, Video, Award, ShieldAlert, Sparkles } from "lucide-react";
import { apiRequest } from "../../services/api";

export default function EvaluationModal({
  isOpen,
  sessionId = null,
  evaluation,
  visionMetrics,
  audioMetrics,
  questions = [],
  onCloseToDashboard,
  onViewHistory,
}) {
  const [followUpQuestions, setFollowUpQuestions] = useState([]);
  const [followUpAnswers, setFollowUpAnswers] = useState({});
  const [isLoadingFollowUps, setIsLoadingFollowUps] = useState(false);
  const [isEvaluatingFollowUps, setIsEvaluatingFollowUps] = useState(false);
  const [followUpError, setFollowUpError] = useState(null);
  const [verifiedFollowUp, setVerifiedFollowUp] = useState(null);

  if (!isOpen || !evaluation) return null;

  const isCodingOnly =
    Array.isArray(questions) &&
    questions.length > 0 &&
    questions.every((q) => q?.questionType === "coding" || Boolean(q?.codingSubmission?.code));

  const primaryIntegrity =
    evaluation.integritySummary ||
    questions?.[0]?.integrityEvaluation ||
    null;

  const activeIntegrity = verifiedFollowUp?.integrityEvaluation || primaryIntegrity;
  const pastePct =
    typeof activeIntegrity?.pastePercentage === "number"
      ? activeIntegrity.pastePercentage
      : typeof activeIntegrity?.retainedPastedCodePercentage === "number"
      ? activeIntegrity.retainedPastedCodePercentage
      : null;
  const similarityPct =
    typeof activeIntegrity?.codeSimilarityPercentage === "number"
      ? activeIntegrity.codeSimilarityPercentage
      : typeof activeIntegrity?.measuredPlagiarismSimilarity === "number"
      ? activeIntegrity.measuredPlagiarismSimilarity
      : null;
  const matchedRef = activeIntegrity?.similarityBreakdown?.matchedReference || null;
  const integrityRisk = activeIntegrity?.integrityRiskLevel || null;
  const integrityConfidence =
    typeof activeIntegrity?.analysisConfidence === "number" ? activeIntegrity.analysisConfidence : null;
  const independentScore =
    typeof verifiedFollowUp?.followUpEvaluation?.independentProblemSolvingScore === "number"
      ? verifiedFollowUp.followUpEvaluation.independentProblemSolvingScore
      : typeof activeIntegrity?.independentProblemSolvingScore === "number"
      ? activeIntegrity.independentProblemSolvingScore
      : null;
  const conceptualScore =
    typeof verifiedFollowUp?.followUpEvaluation?.conceptualUnderstandingScore === "number"
      ? verifiedFollowUp.followUpEvaluation.conceptualUnderstandingScore
      : typeof activeIntegrity?.conceptualUnderstandingScore === "number"
      ? activeIntegrity.conceptualUnderstandingScore
      : null;
  const followUpScore =
    typeof verifiedFollowUp?.followUpEvaluation?.followUpAssessmentScore === "number"
      ? verifiedFollowUp.followUpEvaluation.followUpAssessmentScore
      : typeof activeIntegrity?.followUpAssessmentScore === "number"
      ? activeIntegrity.followUpAssessmentScore
      : null;

  const technicalScore =
    typeof evaluation.rawTechnicalScore === "number"
      ? evaluation.rawTechnicalScore
      : typeof evaluation.technicalScore === "number"
      ? evaluation.technicalScore
      : typeof evaluation.codingScore === "number"
      ? evaluation.codingScore
      : null;

  const isDisqualified = Boolean(
    evaluation.disqualified ||
      evaluation.integrityViolation ||
      evaluation.verdict === "DISQUALIFIED" ||
      evaluation.rating === "DISQUALIFIED" ||
      activeIntegrity?.disqualified ||
      activeIntegrity?.integrityViolation ||
      activeIntegrity?.verdict === "DISQUALIFIED"
  );
  const violationReason =
    evaluation.violationReason ||
    activeIntegrity?.violationReason ||
    null;
  const skipFollowUps = Boolean(
    isDisqualified ||
      evaluation.skipFollowUpQuestions ||
      activeIntegrity?.skipFollowUpQuestions
  );
  const aiAuthorship = activeIntegrity?.aiAuthorshipAssessment || null;

  const rawOverallScore = isDisqualified
    ? 0
    : typeof verifiedFollowUp?.interview?.score === "number"
    ? verifiedFollowUp.interview.score
    : typeof evaluation.overallScore === "number"
    ? evaluation.overallScore
    : null;
  const needsVerification =
    !isDisqualified && integrityRisk === "HIGH" && independentScore === null;
  const overallScore = isDisqualified ? 0 : needsVerification ? null : rawOverallScore;

  const communicationScore =
    !isCodingOnly && typeof evaluation.communicationScore === "number"
      ? evaluation.communicationScore
      : null;

  const deriveRatingFromScore = (score) => {
    if (isDisqualified) return "DISQUALIFIED";
    if (needsVerification) return "Verification Required";
    if (typeof score !== "number" || !Number.isFinite(score)) return "Not Evaluated";
    if (score >= 85) return "Excellent";
    if (score >= 70) return "Good";
    if (score >= 50) return "Average";
    return "Needs Improvement";
  };
  const rating = isDisqualified
    ? "DISQUALIFIED"
    : needsVerification
    ? "Verification Required"
    : evaluation.rating && evaluation.rating !== "Pending"
    ? evaluation.rating
    : deriveRatingFromScore(overallScore);

  const handleGenerateFollowUps = async () => {
    const token = localStorage.getItem("token");
    if (!sessionId || !token) return;
    setIsLoadingFollowUps(true);
    setFollowUpError(null);
    try {
      const res = await apiRequest(`/interviews/${sessionId}/follow-ups/generate`, {
        method: "POST",
        token,
        body: { questionIndex: 0 },
      });
      setFollowUpQuestions(res?.questions || []);
    } catch (err) {
      setFollowUpError(err.message || "Could not generate follow-up questions.");
    } finally {
      setIsLoadingFollowUps(false);
    }
  };

  const handleSubmitFollowUps = async () => {
    const token = localStorage.getItem("token");
    if (!sessionId || !token || followUpQuestions.length === 0) return;
    setIsEvaluatingFollowUps(true);
    setFollowUpError(null);
    try {
      const responses = followUpQuestions.map((fq, idx) => followUpAnswers[fq.id || idx] || "");
      const res = await apiRequest(`/interviews/${sessionId}/follow-ups/evaluate`, {
        method: "POST",
        token,
        body: { questionIndex: 0, questions: followUpQuestions, responses },
      });
      setVerifiedFollowUp(res);
    } catch (err) {
      setFollowUpError(err.message || "Failed to evaluate follow-up responses.");
    } finally {
      setIsEvaluatingFollowUps(false);
    }
  };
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
                rating === "DISQUALIFIED"
                  ? "rgba(248, 81, 73, 0.22)"
                  : rating === "Excellent"
                  ? "rgba(72, 187, 120, 0.2)"
                  : rating === "Good"
                  ? "rgba(200, 155, 60, 0.2)"
                  : "rgba(237, 137, 54, 0.2)",
              color:
                rating === "DISQUALIFIED"
                  ? "#ff7b72"
                  : rating === "Excellent"
                  ? "#48bb78"
                  : rating === "Good"
                  ? "#E4C778"
                  : "#ed8936",
              border:
                rating === "DISQUALIFIED"
                  ? "1px solid rgba(248, 81, 73, 0.55)"
                  : "1px solid rgba(200, 155, 60, 0.3)",
            }}
          >
            {rating === "DISQUALIFIED" ? "Verdict: DISQUALIFIED" : rating}
          </div>
        </div>

        {/* Strict Disqualification Notice */}
        {isDisqualified && (
          <div
            style={{
              background: "rgba(248, 81, 73, 0.12)",
              border: "1px solid rgba(248, 81, 73, 0.5)",
              borderRadius: "12px",
              padding: "14px 16px",
              marginBottom: "20px",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: "800", color: "#ff7b72" }}>
              <ShieldAlert size={16} />
              <span>INTERVIEW DISQUALIFIED — STRICT INTEGRITY POLICY ENFORCED</span>
            </div>
            <div style={{ fontSize: "13px", color: "#f8d7da" }}>
              <strong>Reason:</strong> {violationReason || "Verified interview integrity policy violation detected."}
            </div>
            <div style={{ fontSize: "12px", color: "#cbd5e0" }}>
              Raw Technical Score: <strong>{technicalScore !== null ? `${technicalScore}/100` : "—"}</strong> · Final Interview Score: <strong>0/100</strong> · Follow-up verification skipped.
            </div>
          </div>
        )}

        {/* Score Cards Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "14px",
            marginBottom: "24px",
          }}
        >
          {/* Overall Interview Performance */}
          <div
            style={{
              background: isDisqualified ? "rgba(248, 81, 73, 0.08)" : "rgba(255, 255, 255, 0.03)",
              border: isDisqualified ? "1px solid rgba(248, 81, 73, 0.45)" : "1px solid rgba(200, 155, 60, 0.25)",
              borderRadius: "14px",
              padding: "16px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "12px", color: "#a0aec0", marginBottom: "6px" }}>Final Interview Score</div>
            <div style={{ fontSize: overallScore !== null ? "36px" : "20px", fontWeight: "800", color: isDisqualified ? "#ff7b72" : "var(--iv-gold, #C89B3C)" }}>
              {overallScore !== null ? `${overallScore}/100` : needsVerification ? "Pending" : "—"}
            </div>
            <div style={{ fontSize: "11px", color: isDisqualified ? "#ff7b72" : "#888" }}>
              {isDisqualified ? "Verdict: DISQUALIFIED" : needsVerification ? "Complete follow-up to verify" : "Combined Readiness"}
            </div>
          </div>

          {/* Technical Correctness (Preserved independently of integrity risk) */}
          <div
            style={{
              background: "rgba(255, 255, 255, 0.03)",
              border: "1px solid rgba(255, 255, 255, 0.08)",
              borderRadius: "14px",
              padding: "16px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "12px", color: "#a0aec0", marginBottom: "6px" }}>Technical Score (Reference)</div>
            <div style={{ fontSize: "36px", fontWeight: "800", color: "#fff" }}>
              {technicalScore !== null ? `${technicalScore}/100` : "—"}
            </div>
            <div style={{ fontSize: "11px", color: "#888" }}>Raw Code & Rubric Merit</div>
          </div>

          {/* Independent Problem-Solving (Separate from Technical Correctness) */}
          {isCodingOnly ? (
            <div
              style={{
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid rgba(255, 255, 255, 0.08)",
                borderRadius: "14px",
                padding: "16px",
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: "12px", color: "#a0aec0", marginBottom: "6px" }}>Independent Problem-Solving</div>
              <div style={{ fontSize: independentScore !== null ? "36px" : "18px", fontWeight: "800", color: independentScore !== null ? "#48bb78" : "#E4C778" }}>
                {independentScore !== null ? `${independentScore}%` : "Unverified"}
              </div>
              <div style={{ fontSize: "11px", color: "#888" }}>
                {independentScore !== null ? "Follow-up verified" : "Pending follow-up Q&A"}
              </div>
            </div>
          ) : (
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
          )}
        </div>

        {/* Structured Integrity, Paste Telemetry & Similarity Panel */}
        {activeIntegrity && (
          <div
            style={{
              background: integrityRisk === "HIGH" ? "rgba(248, 81, 73, 0.06)" : "rgba(255, 255, 255, 0.025)",
              border: integrityRisk === "HIGH" ? "1px solid rgba(248, 81, 73, 0.35)" : "1px solid rgba(255, 255, 255, 0.08)",
              borderRadius: "14px",
              padding: "16px",
              marginBottom: "20px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: "700", color: "#fff" }}>
                <ShieldAlert size={16} color={integrityRisk === "HIGH" ? "#ff7b72" : "#E4C778"} />
                <span>Integrity, Paste Telemetry & Similarity Report</span>
              </div>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: "700",
                  padding: "3px 10px",
                  borderRadius: "999px",
                  background:
                    integrityRisk === "HIGH"
                      ? "rgba(248, 81, 73, 0.2)"
                      : integrityRisk === "MODERATE"
                      ? "rgba(228, 199, 120, 0.2)"
                      : integrityRisk === "LOW"
                      ? "rgba(72, 187, 120, 0.2)"
                      : "rgba(255,255,255,0.08)",
                  color:
                    integrityRisk === "HIGH"
                      ? "#ff7b72"
                      : integrityRisk === "MODERATE"
                      ? "#E4C778"
                      : integrityRisk === "LOW"
                      ? "#48bb78"
                      : "#aaa",
                }}
              >
                Risk: {integrityRisk || "INCONCLUSIVE"}
              </span>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "10px", marginBottom: "12px" }}>
              <div style={{ background: "rgba(0,0,0,0.22)", padding: "10px", borderRadius: "10px" }}>
                <div style={{ fontSize: "11px", color: "#999" }}>Retained Paste Rate</div>
                <div style={{ fontSize: "18px", fontWeight: "700", color: pastePct >= 50 ? "#ff7b72" : "#fff" }}>
                  {pastePct !== null ? `${pastePct}%` : "Unmeasured"}
                </div>
              </div>
              <div style={{ background: "rgba(0,0,0,0.22)", padding: "10px", borderRadius: "10px" }}>
                <div style={{ fontSize: "11px", color: "#999" }}>Code Similarity</div>
                <div style={{ fontSize: "18px", fontWeight: "700", color: similarityPct >= 75 ? "#ff7b72" : "#fff" }}>
                  {similarityPct !== null ? `${similarityPct}%` : "Unmeasured"}
                </div>
                {matchedRef && (
                  <div style={{ fontSize: "10px", color: "#aaa" }}>Ref: {matchedRef.sourceProvenance}</div>
                )}
              </div>
              <div style={{ background: "rgba(0,0,0,0.22)", padding: "10px", borderRadius: "10px" }}>
                <div style={{ fontSize: "11px", color: "#999" }}>Integrity Confidence</div>
                <div style={{ fontSize: "18px", fontWeight: "700", color: "#E4C778" }}>
                  {integrityConfidence !== null ? `${integrityConfidence}%` : "—"}
                </div>
              </div>
              <div style={{ background: "rgba(0,0,0,0.22)", padding: "10px", borderRadius: "10px" }}>
                <div style={{ fontSize: "11px", color: "#999" }}>AI Assistance Assessment</div>
                <div style={{ fontSize: "15px", fontWeight: "700", color: "#E4C778" }}>
                  {aiAuthorship?.likelihood || (activeIntegrity?.externalAssistanceRisk ? "Evaluated" : "Inconclusive")}
                </div>
              </div>
              {!isDisqualified && (
                <div style={{ background: "rgba(0,0,0,0.22)", padding: "10px", borderRadius: "10px" }}>
                  <div style={{ fontSize: "11px", color: "#999" }}>Conceptual Understanding</div>
                  <div style={{ fontSize: "18px", fontWeight: "700", color: conceptualScore !== null ? "#48bb78" : "#aaa" }}>
                    {conceptualScore !== null ? `${conceptualScore}%` : "Pending"}
                  </div>
                </div>
              )}
            </div>

            {Array.isArray(activeIntegrity.supportingEvidence) && activeIntegrity.supportingEvidence.length > 0 && (
              <ul style={{ margin: "0 0 10px", paddingLeft: "18px", fontSize: "12px", color: "#ccc", lineHeight: "1.5" }}>
                {activeIntegrity.supportingEvidence.map((evItem, i) => (
                  <li key={i}>{evItem}</li>
                ))}
              </ul>
            )}

            {/* Dynamic AI Follow-Up Verification Panel (Skipped for confirmed disqualification cases) */}
            {sessionId && independentScore === null && !skipFollowUps && (
              <div style={{ marginTop: "12px", paddingTop: "12px", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                {followUpQuestions.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleGenerateFollowUps}
                    disabled={isLoadingFollowUps}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 14px",
                      borderRadius: "8px",
                      border: "1px solid rgba(200, 155, 60, 0.5)",
                      background: "rgba(200, 155, 60, 0.14)",
                      color: "#E4C778",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer",
                    }}
                  >
                    <Sparkles size={14} />
                    {isLoadingFollowUps ? "Generating Code-Grounded Questions..." : "Verify Independent Understanding (AI Follow-Up)"}
                  </button>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#E4C778" }}>
                      Answer these targeted questions about your submitted code:
                    </div>
                    {followUpQuestions.map((fq, idx) => (
                      <div key={fq.id || idx}>
                        <div style={{ fontSize: "12px", color: "#eee", marginBottom: "4px" }}>
                          {idx + 1}. {fq.prompt}
                        </div>
                        <textarea
                          rows={2}
                          value={followUpAnswers[fq.id || idx] || ""}
                          onChange={(e) =>
                            setFollowUpAnswers((prev) => ({ ...prev, [fq.id || idx]: e.target.value }))
                          }
                          placeholder="Explain your reasoning, complexity, or dry-run..."
                          style={{
                            width: "100%",
                            background: "rgba(0,0,0,0.35)",
                            border: "1px solid rgba(255,255,255,0.15)",
                            borderRadius: "8px",
                            padding: "8px",
                            color: "#fff",
                            fontSize: "12px",
                          }}
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={handleSubmitFollowUps}
                      disabled={isEvaluatingFollowUps}
                      style={{
                        alignSelf: "flex-start",
                        padding: "8px 16px",
                        borderRadius: "8px",
                        border: "none",
                        background: "#C89B3C",
                        color: "#0F0E12",
                        fontSize: "12px",
                        fontWeight: "700",
                        cursor: "pointer",
                      }}
                    >
                      {isEvaluatingFollowUps ? "Evaluating Responses..." : "Submit Follow-Up Answers"}
                    </button>
                  </div>
                )}
                {followUpError && (
                  <div style={{ fontSize: "12px", color: "#ff7b72", marginTop: "8px" }}>{followUpError}</div>
                )}
              </div>
            )}

            {followUpScore !== null && (
              <div style={{ fontSize: "12px", color: "#48bb78", marginTop: "8px" }}>
                Follow-Up Verification Completed — Follow-Up Score: <strong>{followUpScore}%</strong> | Independent Problem-Solving: <strong>{independentScore}%</strong>
              </div>
            )}
          </div>
        )}

        {/* Visual Presentation Summary (Camera Metrics) — Hidden in coding-only interviews */}
        {!isCodingOnly && (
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
        )}

        {/* Audio & Voice Telemetry Summary — Hidden in coding-only interviews */}
        {!isCodingOnly && (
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
            <span style={{ fontSize: "16px" }}>🎙</span>
            <span style={{ fontSize: "13px", fontWeight: "700", color: "#fff" }}>
              Voice & Acoustic Telemetry
            </span>
          </div>

          {audioMetrics?.isMeasured ? (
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
                  <div style={{ fontSize: "11px", color: "#888" }}>Speaking Rate</div>
                  <div style={{ fontSize: "16px", fontWeight: "700", color: "#C89B3C" }}>
                    {audioMetrics.wpm || 0} WPM
                  </div>
                  <div style={{ fontSize: "10px", color: "#666" }}>
                    {audioMetrics.wpm >= 120 && audioMetrics.wpm <= 165
                      ? "Optimal Pace"
                      : audioMetrics.wpm > 165
                      ? "Fast Paced"
                      : "Deliberate Pace"}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "#888" }}>Pauses & Gaps</div>
                  <div style={{ fontSize: "16px", fontWeight: "700", color: "#C89B3C" }}>
                    {audioMetrics.pauseCount || 0}
                  </div>
                  <div style={{ fontSize: "10px", color: "#666" }}>
                    {audioMetrics.longPauseCount || 0} extended pauses
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "#888" }}>Filler Density</div>
                  <div style={{ fontSize: "16px", fontWeight: "700", color: "#C89B3C" }}>
                    {audioMetrics.fillerWordCount || 0}
                  </div>
                  <div style={{ fontSize: "10px", color: "#666" }}>
                    {audioMetrics.fillerWords?.length > 0
                      ? audioMetrics.fillerWords.slice(0, 3).join(", ")
                      : "None detected"}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "11px", color: "#888" }}>Speech Continuity</div>
                  <div style={{ fontSize: "16px", fontWeight: "700", color: "#C89B3C" }}>
                    {audioMetrics.speechContinuityScore || 100}%
                  </div>
                  <div style={{ fontSize: "10px", color: "#666" }}>Pacing consistency</div>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: "12px", color: "#888", fontStyle: "italic" }}>
              Voice mode audio telemetry was not measured for this session.
            </div>
          )}
        </div>
        )}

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
            {strengths.length > 0 ? (
              <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12px", lineHeight: "1.6", color: "#ddd" }}>
                {strengths.map((str, idx) => (
                  <li key={idx}>{str}</li>
                ))}
              </ul>
            ) : (
              <div style={{ fontSize: "12px", color: "#999", fontStyle: "italic" }}>
                No distinct strengths recorded for this attempt.
              </div>
            )}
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

        {/* Per-Question Relevance & Originality Snapshot */}
        {Array.isArray(questions) && questions.length > 0 && (
          <div style={{ marginBottom: "24px" }}>
            <div style={{ fontSize: "13px", fontWeight: "700", color: "#fff", marginBottom: "10px" }}>
              Question Relevance & Originality Summary
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {questions.map((q, idx) => {
                const rel = q.relevanceEvaluation || q.aiEvaluation?.relevanceEvaluation;
                const orig = q.originality || q.aiEvaluation?.originality || q.codingSubmission?.originality;
                const integrity = q.integrityEvaluation || null;
                const evalStatus =
                  q.evaluationStatus ||
                  (q.isSkipped
                    ? "skipped"
                    : typeof q.score === "number"
                    ? "completed"
                    : "unavailable");

                const isSkippedQ = evalStatus === "skipped" || Boolean(q.isSkipped);
                const isFailedQ = evalStatus === "failed";
                const isFailedOrUnavailableQ = isFailedQ || evalStatus === "unavailable";

                // NEVER fabricate "relevant" or "irrelevant" when relevanceEvaluation is absent
                const rawRelStatus = rel?.relevance?.status || rel?.status || null;
                const relStatus = isSkippedQ
                  ? "skipped"
                  : isFailedOrUnavailableQ && !rawRelStatus
                  ? evalStatus
                  : rawRelStatus || "unavailable";

                const isOoc = Boolean(
                  !isSkippedQ &&
                  (rel?.relevance?.isOutOfContext ||
                    relStatus === "irrelevant" ||
                    relStatus === "mostly_irrelevant")
                );
                const isRelNeutral =
                  isSkippedQ ||
                  relStatus === "unavailable" ||
                  relStatus === "failed" ||
                  relStatus === "skipped";

                const riskLevel = integrity?.integrityRiskLevel || null;
                const origLabel =
                  orig?.displayLabel ||
                  orig?.statusLabel ||
                  (riskLevel
                    ? `Integrity: ${riskLevel}${integrity?.measuredPlagiarismSimilarity !== null && integrity?.measuredPlagiarismSimilarity !== undefined ? ` (${integrity.measuredPlagiarismSimilarity}% sim)` : ""}`
                    : isSkippedQ || orig?.status === "skipped"
                    ? "Skipped (no answer)"
                    : isFailedQ
                    ? `Evaluation failed: ${q.evaluationReason || "Retry required"}`
                    : orig?.status === "insufficient_data"
                    ? "Integrity: INCONCLUSIVE"
                    : orig?.status === "unavailable" || orig?.status === "failed"
                    ? "Evaluation pending / retry"
                    : orig?.isFlagged
                    ? "Integrity: HIGH risk"
                    : orig?.status === "completed" || orig?.status === "analyzed"
                    ? "Integrity: LOW risk"
                    : "Integrity: INCONCLUSIVE");

                const isOrigFlagged = Boolean(orig?.isFlagged || riskLevel === "HIGH");
                const isOrigPotential = origLabel.includes("MODERATE") || origLabel === "Potential similarity detected";
                const isOrigClear = origLabel.includes("LOW") || origLabel === "No matches detected";
                const origBg = isOrigFlagged
                  ? "rgba(248, 81, 73, 0.2)"
                  : isOrigPotential
                  ? "rgba(228, 199, 120, 0.15)"
                  : isOrigClear
                  ? "rgba(72, 187, 120, 0.15)"
                  : "rgba(255, 255, 255, 0.06)";
                const origColor = isOrigFlagged
                  ? "#ff7b72"
                  : isOrigPotential
                  ? "#E4C778"
                  : isOrigClear
                  ? "#48bb78"
                  : "#aaa";

                const relBg = isOoc
                  ? "rgba(248, 81, 73, 0.2)"
                  : isRelNeutral
                  ? "rgba(255, 255, 255, 0.07)"
                  : relStatus === "partially_relevant"
                  ? "rgba(228, 199, 120, 0.15)"
                  : "rgba(72, 187, 120, 0.15)";
                const relColor = isOoc
                  ? "#ff7b72"
                  : isRelNeutral
                  ? "#aaa"
                  : relStatus === "partially_relevant"
                  ? "#E4C778"
                  : "#48bb78";

                return (
                  <div
                    key={idx}
                    style={{
                      background: isOoc ? "rgba(248, 81, 73, 0.08)" : "rgba(255, 255, 255, 0.02)",
                      border: isOoc
                        ? "1px solid rgba(248, 81, 73, 0.35)"
                        : "1px solid rgba(255, 255, 255, 0.06)",
                      borderRadius: "10px",
                      padding: "10px 14px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "4px",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                      <span style={{ fontSize: "12px", fontWeight: "600", color: "#eee" }}>
                        Q{idx + 1}: {String(q.questionText || "").slice(0, 72)}
                        {String(q.questionText || "").length > 72 ? "…" : ""}
                      </span>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                        <span
                          style={{
                            fontSize: "10.5px",
                            padding: "2px 7px",
                            borderRadius: "4px",
                            background: relBg,
                            color: relColor,
                            fontWeight: "600",
                          }}
                          title={rel?.reason || rel?.relevance?.reason || q.evaluationReason || undefined}
                        >
                          {isSkippedQ
                            ? "Skipped"
                            : isFailedOrUnavailableQ && !rawRelStatus
                            ? `Evaluation: ${evalStatus}`
                            : `Relevance: ${String(relStatus).replace(/_/g, " ")}`}
                        </span>
                        <span
                          style={{
                            fontSize: "10.5px",
                            padding: "2px 7px",
                            borderRadius: "4px",
                            background: origBg,
                            color: origColor,
                            fontWeight: "600",
                          }}
                        >
                          Originality: {origLabel}
                          {orig?.showSimilarityPercentage && typeof orig?.similarityScore === "number"
                            ? ` (${orig.similarityScore}%)`
                            : ""}
                        </span>
                        {orig?.aiPatternAnalysis?.patternIndicators?.length > 0 ? (
                          <span
                            style={{
                              fontSize: "10px",
                              padding: "2px 6px",
                              borderRadius: "4px",
                              background: "rgba(228, 199, 120, 0.12)",
                              color: "#E4C778",
                              fontWeight: "600",
                              border: "1px solid rgba(228, 199, 120, 0.3)",
                            }}
                            title="Advisory pattern indicators noted (formulaic intro/transitions)"
                          >
                            AI Pattern Advisory ({orig.aiPatternAnalysis.patternIndicators.length})
                          </span>
                        ) : orig?.aiPatternAnalysis?.status === "analyzed" ? (
                          <span
                            style={{
                              fontSize: "10px",
                              padding: "2px 6px",
                              borderRadius: "4px",
                              background: "rgba(72, 187, 120, 0.12)",
                              color: "#48bb78",
                              fontWeight: "600",
                              border: "1px solid rgba(72, 187, 120, 0.25)",
                            }}
                            title="Natural phrasing with balanced conversational burstiness"
                          >
                            Natural Phrasing
                          </span>
                        ) : null}
                        <span style={{ fontSize: "11px", fontWeight: "700", color: "#E4C778" }}>
                          {typeof q.score === "number" ? `${q.score}/100` : "—"}
                        </span>
                      </div>
                    </div>
                    {isOoc && (
                      <div style={{ fontSize: "11.5px", color: "#ff7b72" }}>
                        {rel?.feedbackMessage ||
                          "Your response did not directly address the interview question."}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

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
