import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";

import Sidebar from "../../components/dashboard/Sidebar";
import { apiRequest } from "../../services/api";

import "../../styles/MockHistory/MockHistory.css";
import "../../styles/MockHistory/MockReport.css";

function formatDateTime(dateStr) {
  if (!dateStr) return { date: "Unavailable", time: "" };
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return { date: "Unavailable", time: "" };
  return {
    date: d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    time: d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

function getBadgeTone(label = "") {
  const lower = String(label).toLowerCase();
  if (lower === "excellent" || lower === "good") return "excellent";
  if (lower === "average") return "average";
  if (lower === "poor" || lower === "low") return "poor";
  return "muted";
}

function renderScoreValue(value, fallbackLabel = "Not Measured") {
  if (typeof value === "number" && !Number.isNaN(value)) {
    return { text: `${Math.round(value)}%`, isAvailable: true };
  }
  return { text: fallbackLabel, isAvailable: false };
}

export default function MockReport() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const highlightedQuestionNumber = Number.parseInt(
    new URLSearchParams(location.search || "").get("question") || "",
    10
  );

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [errorStatus, setErrorStatus] = useState(null);
  const [expandedRubrics, setExpandedRubrics] = useState({});

  const toggleRubric = (questionNumber) => {
    setExpandedRubrics((prev) => ({
      ...prev,
      [questionNumber]: !prev[questionNumber],
    }));
  };

  const toggleAllRubrics = (qList) => {
    const allExpanded = qList.every((q) => expandedRubrics[q.questionNumber]);
    const nextState = {};
    qList.forEach((q) => {
      nextState[q.questionNumber] = !allExpanded;
    });
    setExpandedRubrics(nextState);
  };

  const fetchReport = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      setErrorStatus(401);
      setError("Authentication required to view this interview report.");
      setLoading(false);
      return;
    }

    if (!sessionId) {
      setErrorStatus(400);
      setError("Missing interview session ID.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setErrorStatus(null);

    try {
      const data = await apiRequest(`/mock-history/${sessionId}/report`, {
        token,
      });

      if (!data?.success || !data?.report) {
        throw new Error(data?.message || "Failed to load interview report.");
      }

      setReport(data.report);
    } catch (err) {
      setErrorStatus(err.status || 500);
      setError(err.message || "Unable to load interview report.");
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      if (document?.documentElement) document.documentElement.scrollTop = 0;
      if (document?.body) document.body.scrollTop = 0;
    }
    fetchReport();
  }, [fetchReport]);

  const overview = report?.overview || {};
  const overallPerformance = report?.overallPerformance || {};
  const questionEvaluations = report?.questionEvaluations || [];
  const codingReports = report?.codingReports || [];
  const cameraAnalysis = report?.cameraAnalysis || {};
  const finalAiFeedback = report?.finalAiFeedback || {};
  const overallRubricSummary = report?.overallRubricSummary || null;

  const { date: formattedDate, time: formattedTime } = formatDateTime(
    overview.completedAt || overview.startedAt
  );

  const finalScoreDisplay = renderScoreValue(overview.finalScore, "Unevaluated");
  const techPerfDisplay = renderScoreValue(
    overallPerformance.technicalPerformance,
    "Not Measured"
  );
  const commPerfDisplay = renderScoreValue(
    overallPerformance.communicationPerformance,
    "Not Measured"
  );
  const presPerfDisplay = renderScoreValue(
    overallPerformance.presentationPerformance,
    "Not Measured"
  );
  const codingPerfDisplay = renderScoreValue(
    overallPerformance.codingPerformance,
    codingReports.length > 0 ? "Not Measured" : "Not Applicable"
  );

  return (
    <div className="mock-report-shell">
      <Sidebar activeItem="Mock history" variant="mock-history-sidebar" />

      <main className="mock-report-main">
        {/* TOP BAR */}
        <header className="mock-history-topbar">
          <div />
          <div className="mock-history-topbar-right">
            <button
              type="button"
              className="notification-button"
              aria-label="Notifications"
            >
              ♧
              <span />
            </button>

            <div className="streak-small">
              <span>Session Report</span>
              <strong>{sessionId ? `#${String(sessionId).slice(-6)}` : "—"}</strong>
            </div>
          </div>
        </header>

        <section className="mock-report-content">
          {/* NAVIGATION BAR */}
          <div className="report-nav-bar">
            <button
              type="button"
              className="report-back-btn"
              onClick={() => navigate("/mock-history")}
            >
              <span>←</span> Back to Mock History
            </button>

            <div className="report-nav-right">
              {sessionId && (
                <span className="report-session-tag">
                  SESSION ID: {sessionId}
                </span>
              )}
              <button
                type="button"
                className="new-mock-button"
                onClick={() =>
                  navigate("/interview/setup", {
                    state: {
                      track: overview.track || overview.role || "Software",
                      round: overview.category || overview.role || "Technical Round",
                    },
                  })
                }
              >
                <span>+</span> Practice Again
              </button>
            </div>
          </div>

          {/* LOADING STATE */}
          {loading && (
            <div className="report-empty-panel" role="status">
              <div style={{ color: "#c9a24b", fontSize: "12px", marginBottom: "6px" }}>
                Loading Interview Report…
              </div>
              <div>
                Retrieving persisted session records, question evaluations, and telemetry for session{" "}
                <code>{sessionId}</code>.
              </div>
            </div>
          )}

          {/* ERROR / SECURITY / NOT FOUND STATES */}
          {!loading && error && (
            <div className="report-empty-panel" role="alert">
              <div
                style={{
                  color: "#c87555",
                  fontFamily: '"Fraunces", serif',
                  fontSize: "18px",
                  marginBottom: "8px",
                }}
              >
                {errorStatus === 400
                  ? "Invalid Session ID"
                  : errorStatus === 401 || errorStatus === 403
                  ? "Access Denied"
                  : errorStatus === 404
                  ? "Interview Report Not Found"
                  : "Unable to Load Interview Report"}
              </div>
              <p style={{ marginBottom: "14px", color: "#a3a099" }}>{error}</p>
              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  type="button"
                  className="report-back-btn"
                  onClick={() => navigate("/mock-history")}
                >
                  ← Return to Mock History
                </button>
                {errorStatus !== 400 && errorStatus !== 403 && errorStatus !== 404 && (
                  <button
                    type="button"
                    className="new-mock-button"
                    onClick={fetchReport}
                  >
                    Retry
                  </button>
                )}
              </div>
            </div>
          )}

          {/* FULL REPORT CONTENT */}
          {!loading && !error && report && (
            <>
              {/* =========================================================
                  SECTION A — INTERVIEW OVERVIEW
              ========================================================= */}
              <div className="report-overview-card">
                <div className="report-overview-top">
                  <div className="report-overview-heading">
                    <div className="report-eyebrow">
                      A · INTERVIEW SESSION OVERVIEW
                    </div>
                    <h1 className="report-title">{overview.title}</h1>

                    <div className="report-badges-row">
                      <span className="report-badge">
                        TRACK: {overview.track || overview.role}
                      </span>
                      <span className="report-badge muted">
                        ROLE: {overview.role}
                      </span>
                      <span
                        className={`report-badge ${getBadgeTone(
                          overview.performanceLabel
                        )}`}
                      >
                        {overview.performanceLabel}
                      </span>
                      {overview.evaluatedBy && (
                        <span className="report-badge muted">
                          EVALUATED BY: {String(overview.evaluatedBy).toUpperCase()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="report-score-hero">
                    <div className="report-score-hero-value">
                      {finalScoreDisplay.isAvailable
                        ? finalScoreDisplay.text
                        : "—"}
                    </div>
                    <div className="report-score-hero-meta">
                      <span className="report-score-hero-label">FINAL SCORE</span>
                      <span className="report-score-hero-rating">
                        {overview.performanceLabel}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="report-overview-grid">
                  <div className="report-meta-item">
                    <span className="report-meta-label">DATE & TIME</span>
                    <span className="report-meta-value">
                      {formattedDate}
                      {formattedTime ? ` · ${formattedTime}` : ""}
                    </span>
                  </div>

                  <div className="report-meta-item">
                    <span className="report-meta-label">DURATION</span>
                    <span className="report-meta-value">
                      {overview.formattedDuration || "Unavailable"}
                    </span>
                  </div>

                  <div className="report-meta-item">
                    <span className="report-meta-label">QUESTIONS ATTEMPTED</span>
                    <span className="report-meta-value">
                      {overview.totalQuestions > 0
                        ? `${overview.questionsAttempted} of ${overview.totalQuestions} attempted`
                        : "No questions recorded"}
                    </span>
                  </div>

                  <div className="report-meta-item">
                    <span className="report-meta-label">SESSION STATUS</span>
                    <span
                      className="report-meta-value"
                      style={{ textTransform: "capitalize" }}
                    >
                      {overview.status || "Completed"}
                    </span>
                  </div>

                  <div className="report-meta-item">
                    <span className="report-meta-label">TOPICS COVERED</span>
                    <span className="report-meta-value">
                      {Array.isArray(overview.topics) && overview.topics.length > 0
                        ? overview.topics.join(", ")
                        : "General"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Notice when session has no evaluation generated */}
              {report.reportStatus === "unavailable" && (
                <div
                  className="report-empty-panel"
                  style={{
                    marginBottom: "18px",
                    borderColor: "rgba(201, 162, 75, 0.3)",
                  }}
                >
                  <strong style={{ color: "#c9a24b" }}>
                    Evaluation Data Unavailable:{" "}
                  </strong>
                  This interview session was saved without an evaluation score or
                  AI rubric breakdown. Only the recorded session metadata and
                  raw question entries are shown below.
                </div>
              )}

              {/* =========================================================
                  SECTION B — OVERALL PERFORMANCE
              ========================================================= */}
              <div className="report-section">
                <div className="report-section-header">
                  <h2 className="report-section-title">
                    <span className="report-section-tag">B</span>
                    Overall Performance
                  </h2>
                </div>

                <div className="report-perf-grid">
                  <div className="report-perf-card">
                    <span className="report-perf-label">FINAL INTERVIEW SCORE</span>
                    <div
                      className={`report-perf-val ${
                        !finalScoreDisplay.isAvailable ? "unavailable" : ""
                      }`}
                    >
                      {finalScoreDisplay.text}
                    </div>
                    <span
                      className={`report-perf-sub ${
                        !finalScoreDisplay.isAvailable ? "muted" : ""
                      }`}
                    >
                      {finalScoreDisplay.isAvailable
                        ? `Rating: ${overview.performanceLabel}`
                        : "Score not recorded"}
                    </span>
                  </div>

                  <div className="report-perf-card">
                    <span className="report-perf-label">TECHNICAL PERFORMANCE</span>
                    <div
                      className={`report-perf-val ${
                        !techPerfDisplay.isAvailable ? "unavailable" : ""
                      }`}
                    >
                      {techPerfDisplay.text}
                    </div>
                    <span
                      className={`report-perf-sub ${
                        !techPerfDisplay.isAvailable ? "muted" : ""
                      }`}
                    >
                      {techPerfDisplay.isAvailable
                        ? "Accuracy & depth"
                        : "No technical metric saved"}
                    </span>
                  </div>

                  <div className="report-perf-card">
                    <span className="report-perf-label">COMMUNICATION</span>
                    <div
                      className={`report-perf-val ${
                        !commPerfDisplay.isAvailable ? "unavailable" : ""
                      }`}
                    >
                      {commPerfDisplay.text}
                    </div>
                    <span
                      className={`report-perf-sub ${
                        !commPerfDisplay.isAvailable ? "muted" : ""
                      }`}
                    >
                      {commPerfDisplay.isAvailable
                        ? "Clarity & structure"
                        : "Not measured in session"}
                    </span>
                  </div>

                  <div className="report-perf-card">
                    <span className="report-perf-label">PRESENTATION METRICS</span>
                    <div
                      className={`report-perf-val ${
                        !presPerfDisplay.isAvailable ? "unavailable" : ""
                      }`}
                    >
                      {presPerfDisplay.text}
                    </div>
                    <span
                      className={`report-perf-sub ${
                        !presPerfDisplay.isAvailable ? "muted" : ""
                      }`}
                    >
                      {presPerfDisplay.isAvailable
                        ? "Camera framing proxy"
                        : "Camera telemetry inactive"}
                    </span>
                  </div>

                  <div className="report-perf-card">
                    <span className="report-perf-label">CODING PERFORMANCE</span>
                    <div
                      className={`report-perf-val ${
                        !codingPerfDisplay.isAvailable ? "unavailable" : ""
                      }`}
                    >
                      {codingPerfDisplay.text}
                    </div>
                    <span
                      className={`report-perf-sub ${
                        !codingPerfDisplay.isAvailable ? "muted" : ""
                      }`}
                    >
                      {codingPerfDisplay.isAvailable
                        ? "Algorithm & code quality"
                        : codingReports.length > 0
                        ? "No numeric coding score"
                        : "No coding questions"}
                    </span>
                  </div>
                </div>
              </div>

              {/* =========================================================
                  SECTION C — QUESTION-BY-QUESTION EVALUATION
              ========================================================= */}
              <div className="report-section">
                <div className="report-section-header">
                  <h2 className="report-section-title">
                    <span className="report-section-tag">C</span>
                    Question-by-Question Evaluation
                  </h2>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {questionEvaluations.some((q) => q.criteria?.length > 0) && (
                      <button
                        type="button"
                        className="report-rubric-expand-all-btn"
                        onClick={() => toggleAllRubrics(questionEvaluations)}
                      >
                        {questionEvaluations.every((q) => expandedRubrics[q.questionNumber])
                          ? "▲ Collapse All Rubrics"
                          : "▼ Expand All Rubrics"}
                      </button>
                    )}
                    <span className="report-section-tag">
                      {questionEvaluations.length}{" "}
                      {questionEvaluations.length === 1 ? "QUESTION" : "QUESTIONS"}
                    </span>
                  </div>
                </div>

                {questionEvaluations.length === 0 ? (
                  <div className="report-empty-panel">
                    No individual question records were persisted for this
                    interview session.
                  </div>
                ) : (
                  <div className="report-questions-list">
                    {questionEvaluations.map((q) => {
                      const qScoreObj = renderScoreValue(q.score, "Unevaluated");
                      const techCorr = renderScoreValue(
                        q.metrics?.technicalCorrectness,
                        "N/A"
                      );
                      const comp = renderScoreValue(
                        q.metrics?.completeness,
                        "N/A"
                      );
                      const clarity = renderScoreValue(
                        q.metrics?.explanationClarity,
                        "N/A"
                      );
                      const reasoning = renderScoreValue(
                        q.metrics?.examplesAndReasoning,
                        "N/A"
                      );

                      return (
                        <div
                          id={`report-question-${q.questionNumber}`}
                          className={`report-question-card ${
                            highlightedQuestionNumber === q.questionNumber
                              ? "highlighted-question"
                              : ""
                          }`}
                          key={q.questionNumber}
                          style={
                            highlightedQuestionNumber === q.questionNumber
                              ? {
                                  borderColor: "#c9a24b",
                                  boxShadow: "0 0 0 1px rgba(201, 162, 75, 0.35)",
                                }
                              : undefined
                          }
                        >
                          <div className="report-q-header">
                            <div className="report-q-title-wrap">
                              <div className="report-q-meta-row">
                                <span className="report-q-num">
                                  QUESTION {String(q.questionNumber).padStart(2, "0")}
                                </span>
                                {q.questionType && (
                                  <span className="report-badge muted">
                                    {String(q.questionType).toUpperCase()}
                                  </span>
                                )}
                                {q.difficulty && (
                                  <span className="report-badge muted">
                                    {q.difficulty}
                                  </span>
                                )}
                              </div>
                              <div className="report-q-text">{q.questionText}</div>
                            </div>

                            <div className="report-q-score-pill">
                              {qScoreObj.text}
                            </div>
                          </div>

                          <div className="report-q-body">
                            {/* Submitted Answer / Transcript */}
                            <div className="report-q-block">
                              <div className="report-q-block-label">
                                SUBMITTED ANSWER / TRANSCRIPT
                              </div>
                              <div
                                className={`report-q-block-text ${
                                  q.isSkipped ? "skipped" : ""
                                }`}
                              >
                                {q.isSkipped
                                  ? "No answer was submitted for this question."
                                  : q.answerText}
                              </div>
                            </div>

                            {/* Expected & Missing Concepts */}
                            {(q.expectedConcepts?.length > 0 ||
                              q.missingConcepts?.length > 0) && (
                              <div className="report-concepts-row">
                                {q.expectedConcepts?.map((c, idx) => (
                                  <span
                                    className="report-concept-chip"
                                    key={`exp-${idx}`}
                                  >
                                    ✓ {c}
                                  </span>
                                ))}
                                {q.missingConcepts?.map((mc, idx) => (
                                  <span
                                    className="report-concept-chip missing"
                                    key={`miss-${idx}`}
                                  >
                                    ✗ Missing: {mc}
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* 4 Core Dimension Metrics */}
                            <div className="report-q-dimensions">
                              <div className="report-q-dim-item">
                                <span className="report-q-dim-name">
                                  Technical Correctness
                                </span>
                                <span
                                  className={`report-q-dim-val ${
                                    !techCorr.isAvailable ? "na" : ""
                                  }`}
                                >
                                  {techCorr.text}
                                </span>
                              </div>

                              <div className="report-q-dim-item">
                                <span className="report-q-dim-name">
                                  Completeness
                                </span>
                                <span
                                  className={`report-q-dim-val ${
                                    !comp.isAvailable ? "na" : ""
                                  }`}
                                >
                                  {comp.text}
                                </span>
                              </div>

                              <div className="report-q-dim-item">
                                <span className="report-q-dim-name">
                                  Explanation Clarity
                                </span>
                                <span
                                  className={`report-q-dim-val ${
                                    !clarity.isAvailable ? "na" : ""
                                  }`}
                                >
                                  {clarity.text}
                                </span>
                              </div>

                              <div className="report-q-dim-item">
                                <span className="report-q-dim-name">
                                  Examples & Reasoning
                                </span>
                                <span
                                  className={`report-q-dim-val ${
                                    !reasoning.isAvailable ? "na" : ""
                                  }`}
                                >
                                  {reasoning.text}
                                </span>
                              </div>
                            </div>

                            {/* Strengths, Improvements, Incorrect Claims */}
                            {(q.strengths?.length > 0 ||
                              q.improvements?.length > 0 ||
                              q.incorrectClaims?.length > 0) && (
                              <div className="report-q-lists-grid">
                                {q.strengths?.length > 0 && (
                                  <div className="report-list-box strengths">
                                    <div className="report-list-title">
                                      STRENGTHS
                                    </div>
                                    <ul>
                                      {q.strengths.map((s, i) => (
                                        <li key={i}>{s}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {q.improvements?.length > 0 && (
                                  <div className="report-list-box improvements">
                                    <div className="report-list-title">
                                      AREAS TO IMPROVE
                                    </div>
                                    <ul>
                                      {q.improvements.map((imp, i) => (
                                        <li key={i}>{imp}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {q.incorrectClaims?.length > 0 && (
                                  <div className="report-list-box mistakes">
                                    <div className="report-list-title">
                                      INCORRECT CLAIMS FLAGGED
                                    </div>
                                    <ul>
                                      {q.incorrectClaims.map((claim, i) => (
                                        <li key={i}>{claim}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* AI Feedback */}
                            {q.feedback && (
                              <div className="report-q-block">
                                <div className="report-q-block-label">
                                  AI EVALUATOR FEEDBACK
                                </div>
                                <div className="report-q-block-text">
                                  {q.feedback}
                                </div>
                              </div>
                            )}

                            {/* Suggested Improved Answer */}
                            {q.suggestedAnswer && (
                              <div className="report-q-block gold-border">
                                <div className="report-q-block-label">
                                  SUGGESTED IMPROVED ANSWER APPROACH
                                </div>
                                <div className="report-q-block-text">
                                  {q.suggestedAnswer}
                                </div>
                              </div>
                            )}

                            {/* Follow-up Question */}
                            {q.followUpQuestion && (
                              <div className="report-q-block">
                                <div className="report-q-block-label">
                                  RECOMMENDED FOLLOW-UP PROBE
                                </div>
                                <div className="report-q-block-text">
                                  {q.followUpQuestion}
                                </div>
                              </div>
                            )}

                            {/* Question-Specific Evidence-Based Evaluation Rubric */}
                            {Array.isArray(q.criteria) && q.criteria.length > 0 && (
                              <div className="report-rubric-wrap">
                                <div
                                  className="report-rubric-toggle-bar"
                                  onClick={() => toggleRubric(q.questionNumber)}
                                  role="button"
                                  tabIndex={0}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      toggleRubric(q.questionNumber);
                                    }
                                  }}
                                  aria-expanded={Boolean(expandedRubrics[q.questionNumber])}
                                >
                                  <div className="report-rubric-toggle-left">
                                    <span className="report-rubric-icon">📋</span>
                                    <div className="report-rubric-titles-col">
                                      <span className="report-rubric-title">
                                        {q.rubricName || "Question Evaluation Rubric"}
                                      </span>
                                      <div className="report-rubric-coverage-pills">
                                        <span className="report-rubric-mini-pill covered">
                                          ✓ {q.criteria.filter((c) => c.status === "Covered").length} Covered
                                        </span>
                                        <span className="report-rubric-mini-pill partial">
                                          ◐ {q.criteria.filter((c) => c.status === "Partially Covered").length} Partial
                                        </span>
                                        <span className="report-rubric-mini-pill missing">
                                          ✗ {q.criteria.filter((c) => c.status === "Missing").length} Missing
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="report-rubric-toggle-right">
                                    <span className="report-rubric-marks-pill">
                                      {q.totalAwardedMarks ?? q.criteria.reduce((s, c) => s + (c.marksAwarded || 0), 0)} /{" "}
                                      {q.totalApplicableMarks ?? q.criteria.reduce((s, c) => s + (c.status !== "Not Applicable" ? c.maxMarks || 0 : 0), 0)}{" "}
                                      Marks
                                    </span>
                                    <span className="report-rubric-toggle-chevron">
                                      {expandedRubrics[q.questionNumber] ? "▲ Hide Rubric" : "▼ Expand Rubric"}
                                    </span>
                                  </div>
                                </div>

                                {expandedRubrics[q.questionNumber] && (
                                  <div className="report-rubric-body">
                                    <div className="report-rubric-body-notice">
                                      Evidence-Based Rubric: Question score is calculated strictly as{" "}
                                      <strong>(Marks Awarded / Applicable Max Marks) × 100</strong>. Marks are awarded solely on factual evidence presented in the candidate&apos;s answer.
                                    </div>

                                    <div className="report-criteria-list">
                                      {q.criteria.map((crit, cIdx) => {
                                        const statusClass = String(crit.status || "")
                                          .toLowerCase()
                                          .replace(/\s+/g, "-");
                                        return (
                                          <div
                                            className={`report-criterion-card ${statusClass}`}
                                            key={`q-${q.questionNumber}-crit-${cIdx}`}
                                          >
                                            <div className="report-criterion-header">
                                              <div className="report-criterion-header-left">
                                                <span className="report-criterion-index">
                                                  CRITERION {cIdx + 1}
                                                </span>
                                                <span className="report-criterion-name">
                                                  {crit.criterionName}
                                                </span>
                                              </div>

                                              <div className="report-criterion-header-right">
                                                <span
                                                  className={`report-criterion-status-tag ${statusClass}`}
                                                >
                                                  {crit.status}
                                                </span>
                                                <span className="report-criterion-marks-badge">
                                                  {crit.marksAwarded ?? 0} / {crit.maxMarks} Marks
                                                </span>
                                              </div>
                                            </div>

                                            <div className="report-criterion-content">
                                              <div className="report-criterion-row">
                                                <span className="report-criterion-label">
                                                  WHAT AN IDEAL ANSWER DEMONSTRATES:
                                                </span>
                                                <div className="report-criterion-desc">
                                                  {crit.idealDemonstration}
                                                </div>
                                              </div>

                                              <div className="report-criterion-row evidence-row">
                                                <span className="report-criterion-label">
                                                  CANDIDATE&apos;S ACTUAL OBSERVED EVIDENCE:
                                                </span>
                                                <div className="report-criterion-desc evidence-text">
                                                  {crit.candidateEvidence
                                                    ? `“${crit.candidateEvidence}”`
                                                    : "No factual evidence found in submitted response."}
                                                </div>
                                              </div>

                                              {crit.improvementSuggestion && (
                                                <div className="report-criterion-row suggestion-row">
                                                  <span className="report-criterion-label">
                                                    SPECIFIC IMPROVEMENT SUGGESTION:
                                                  </span>
                                                  <div className="report-criterion-desc suggestion-text">
                                                    {crit.improvementSuggestion}
                                                  </div>
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* =========================================================
                  SECTION D — CODING QUESTION REPORTS
              ========================================================= */}
              <div className="report-section">
                <div className="report-section-header">
                  <h2 className="report-section-title">
                    <span className="report-section-tag">D</span>
                    Coding Question Reports
                  </h2>
                </div>

                {codingReports.length === 0 ? (
                  <div className="report-empty-panel">
                    No coding submissions were recorded during this interview
                    session.
                  </div>
                ) : (
                  <div className="report-questions-list">
                    {codingReports.map((cr) => (
                      <div
                        className="report-question-card"
                        key={`coding-${cr.questionNumber}`}
                      >
                        <div className="report-q-header">
                          <div className="report-q-title-wrap">
                            <div className="report-q-meta-row">
                              <span className="report-q-num">
                                CODING Q{cr.questionNumber}
                              </span>
                              <span className="report-badge">
                                LANGUAGE: {cr.language}
                              </span>
                              <span className="report-badge muted">
                                STATUS: {cr.executionStatus}
                              </span>
                            </div>
                            <div className="report-q-text">
                              {cr.questionText}
                            </div>
                          </div>
                        </div>

                        <div className="report-q-body">
                          {cr.submittedCode ? (
                            <div className="report-code-block-wrap">
                              <div className="report-q-block-label">
                                SUBMITTED CODE
                              </div>
                              <pre className="report-code-pre">
                                <code>{cr.submittedCode}</code>
                              </pre>
                            </div>
                          ) : (
                            <div className="report-q-block">
                              <div className="report-q-block-text skipped">
                                No code snippet submitted.
                              </div>
                            </div>
                          )}

                          <div className="report-q-dimensions">
                            <div className="report-q-dim-item">
                              <span className="report-q-dim-name">
                                Compilation Result
                              </span>
                              <span className="report-q-dim-val">
                                {cr.compilationResult}
                              </span>
                            </div>

                            <div className="report-q-dim-item">
                              <span className="report-q-dim-name">
                                Test Cases
                              </span>
                              <span
                                className={`report-q-dim-val ${
                                  !cr.executionVerified ? "na" : ""
                                }`}
                              >
                                {cr.executionVerified &&
                                cr.passedTestCases !== null
                                  ? `${cr.passedTestCases} passed / ${
                                      cr.failedTestCases ?? 0
                                    } failed`
                                  : "Not Verified by Runner"}
                              </span>
                            </div>

                            <div className="report-q-dim-item">
                              <span className="report-q-dim-name">
                                Time Complexity
                              </span>
                              <span
                                className={`report-q-dim-val ${
                                  !cr.timeComplexity ? "na" : ""
                                }`}
                              >
                                {cr.timeComplexity ||
                                  (cr.complexityScore !== null
                                    ? `${cr.complexityScore}% rubric`
                                    : "Not specified")}
                              </span>
                            </div>

                            <div className="report-q-dim-item">
                              <span className="report-q-dim-name">
                                Space Complexity
                              </span>
                              <span
                                className={`report-q-dim-val ${
                                  !cr.spaceComplexity ? "na" : ""
                                }`}
                              >
                                {cr.spaceComplexity || "Not specified"}
                              </span>
                            </div>
                          </div>

                          {cr.codeQualitySuggestions?.length > 0 && (
                            <div className="report-list-box improvements">
                              <div className="report-list-title">
                                CODE QUALITY & COMPLEXITY FEEDBACK
                              </div>
                              <ul>
                                {cr.codeQualitySuggestions.map((sug, i) => (
                                  <li key={i}>{sug}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* =========================================================
                  SECTION E — CAMERA AND PRESENTATION ANALYSIS
              ========================================================= */}
              <div className="report-section">
                <div className="report-section-header">
                  <h2 className="report-section-title">
                    <span className="report-section-tag">E</span>
                    Camera & Presentation Analysis
                  </h2>
                  <span className="report-section-tag">
                    {cameraAnalysis.available ? "MEASURED" : "UNAVAILABLE"}
                  </span>
                </div>

                {!cameraAnalysis.available ? (
                  <div className="report-empty-panel">
                    {cameraAnalysis.measurementStatus ||
                      "Camera analysis was not active during this interview session. No visual presentation metrics were recorded."}
                  </div>
                ) : (
                  <div className="report-camera-card">
                    <div className="report-camera-grid">
                      <div className="report-perf-card">
                        <span className="report-perf-label">
                          FACE VISIBILITY
                        </span>
                        <div className="report-perf-val">
                          {cameraAnalysis.faceVisibility !== null
                            ? `${cameraAnalysis.faceVisibility}%`
                            : "Not Measured"}
                        </div>
                        <span className="report-perf-sub">
                          Frame detection rate
                        </span>
                      </div>

                      <div className="report-perf-card">
                        <span className="report-perf-label">
                          EYE-CONTACT PROXY
                        </span>
                        <div className="report-perf-val">
                          {cameraAnalysis.eyeContactProxy !== null
                            ? `${cameraAnalysis.eyeContactProxy}%`
                            : "Not Measured"}
                        </div>
                        <span className="report-perf-sub">
                          Screen-facing gaze estimate
                        </span>
                      </div>

                      <div className="report-perf-card">
                        <span className="report-perf-label">
                          POSTURE ALIGNMENT
                        </span>
                        <div className="report-perf-val">
                          {cameraAnalysis.postureAlignment !== null
                            ? `${cameraAnalysis.postureAlignment}%`
                            : "Not Measured"}
                        </div>
                        <span className="report-perf-sub">
                          {cameraAnalysis.postureObservation ||
                            "Framing stability"}
                        </span>
                      </div>

                      <div className="report-perf-card">
                        <span className="report-perf-label">
                          HEAD ORIENTATION
                        </span>
                        <div className="report-perf-val">
                          {cameraAnalysis.headOrientationAttention !== null
                            ? `${cameraAnalysis.headOrientationAttention}%`
                            : "Not Measured"}
                        </div>
                        <span className="report-perf-sub">
                          {cameraAnalysis.headOrientationEstimate ||
                            "Forward orientation"}
                        </span>
                      </div>
                    </div>

                    <div className="report-camera-note">
                      * {cameraAnalysis.notes}
                    </div>
                  </div>
                )}

                {/* Behavioral Evaluation Breakdown (Visibility, Confidence, Communication, Body Language) */}
                {cameraAnalysis.behavioralBreakdown && (
                  <div className="report-behavioral-section">
                    <div className="report-eyebrow" style={{ marginTop: "18px", marginBottom: "10px" }}>
                      BEHAVIORAL EVALUATION (MEASURED INDICATORS & EVIDENCE)
                    </div>
                    <div className="report-behavioral-grid">
                      {Object.entries({
                        Visibility: cameraAnalysis.behavioralBreakdown.visibility,
                        Confidence: cameraAnalysis.behavioralBreakdown.confidence,
                        Communication: cameraAnalysis.behavioralBreakdown.communication,
                        "Body Language": cameraAnalysis.behavioralBreakdown.bodyLanguage,
                      }).map(([catLabel, b]) => {
                        if (!b) return null;
                        const isUnavailable =
                          !b.status ||
                          b.status.toLowerCase().includes("unavailable");
                        return (
                          <div
                            className={`report-behavioral-card ${
                              isUnavailable ? "unavailable" : ""
                            }`}
                            key={catLabel}
                          >
                            <div className="report-behavioral-header">
                              <span className="report-behavioral-name">
                                {catLabel}
                              </span>
                              <span
                                className={`report-badge ${
                                  isUnavailable
                                    ? "muted"
                                    : b.score !== null && b.score >= 70
                                    ? "good"
                                    : "average"
                                }`}
                              >
                                {b.status}
                              </span>
                            </div>

                            <div className="report-behavioral-score">
                              {b.score !== null ? `${b.score}%` : "—"}
                            </div>

                            <div className="report-behavioral-item">
                              <span className="report-meta-label">
                                MEASURABLE INDICATOR
                              </span>
                              <span className="report-behavioral-desc">
                                {b.indicator}
                              </span>
                            </div>

                            <div className="report-behavioral-item">
                              <span className="report-meta-label">
                                OBSERVED EVIDENCE
                              </span>
                              <p className="report-behavioral-evidence">
                                {b.evidence}
                              </p>
                            </div>

                            <div className="report-behavioral-item">
                              <span className="report-meta-label">
                                IMPROVEMENT SUGGESTION
                              </span>
                              <p className="report-behavioral-suggestion">
                                {b.suggestion}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* =========================================================
                  SECTION F — FINAL AI FEEDBACK
              ========================================================= */}
              <div className="report-section">
                <div className="report-section-header">
                  <h2 className="report-section-title">
                    <span className="report-section-tag">F</span>
                    Final AI Feedback & Action Plan
                  </h2>
                </div>

                {!finalAiFeedback.available ? (
                  <div className="report-empty-panel">
                    Final AI summary feedback is not available for this session.
                  </div>
                ) : (
                  <div className="report-final-card">
                    {finalAiFeedback.summary && (
                      <div className="report-q-block gold-border">
                        <div className="report-q-block-label">
                          EXECUTIVE SUMMARY
                        </div>
                        <div className="report-q-block-text">
                          {finalAiFeedback.summary}
                        </div>
                      </div>
                    )}

                    <div className="report-q-lists-grid">
                      {finalAiFeedback.overallStrengths?.length > 0 && (
                        <div className="report-list-box strengths">
                          <div className="report-list-title">
                            OVERALL STRENGTHS
                          </div>
                          <ul>
                            {finalAiFeedback.overallStrengths.map((str, i) => (
                              <li key={i}>{str}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {finalAiFeedback.mostImportantMistakes?.length > 0 && (
                        <div className="report-list-box mistakes">
                          <div className="report-list-title">
                            MOST IMPORTANT MISTAKES & GAPS
                          </div>
                          <ul>
                            {finalAiFeedback.mostImportantMistakes.map(
                              (m, i) => (
                                <li key={i}>{m}</li>
                              )
                            )}
                          </ul>
                        </div>
                      )}

                      {finalAiFeedback.recommendedImprovements?.length > 0 && (
                        <div className="report-list-box improvements">
                          <div className="report-list-title">
                            RECOMMENDED IMPROVEMENTS
                          </div>
                          <ul>
                            {finalAiFeedback.recommendedImprovements.map(
                              (rec, i) => (
                                <li key={i}>{rec}</li>
                              )
                            )}
                          </ul>
                        </div>
                      )}
                    </div>

                    {(finalAiFeedback.weakestTopics?.length > 0 ||
                      finalAiFeedback.suggestedRevisionTopics?.length > 0) && (
                      <div className="report-q-lists-grid">
                        {finalAiFeedback.weakestTopics?.length > 0 && (
                          <div className="report-q-block">
                            <div className="report-q-block-label">
                              WEAKEST TOPICS IDENTIFIED
                            </div>
                            <div className="report-concepts-row">
                              {finalAiFeedback.weakestTopics.map((wt, i) => (
                                <span
                                  className="report-concept-chip missing"
                                  key={i}
                                >
                                  {wt}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {finalAiFeedback.suggestedRevisionTopics?.length > 0 && (
                          <div className="report-q-block">
                            <div className="report-q-block-label">
                              SUGGESTED REVISION TOPICS
                            </div>
                            <div className="report-concepts-row">
                              {finalAiFeedback.suggestedRevisionTopics.map(
                                (rt, i) => (
                                  <span
                                    className="report-concept-chip"
                                    key={i}
                                  >
                                    {rt}
                                  </span>
                                )
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {finalAiFeedback.recommendedNextMock && (
                      <div className="report-next-mock-banner">
                        <div className="report-next-mock-info">
                          <div className="report-eyebrow">
                            RECOMMENDED NEXT MOCK INTERVIEW
                          </div>
                          <h4>
                            {finalAiFeedback.recommendedNextMock.track} —{" "}
                            {finalAiFeedback.recommendedNextMock.difficulty}{" "}
                            Difficulty
                          </h4>
                          <p>{finalAiFeedback.recommendedNextMock.reason}</p>
                        </div>

                        <button
                          type="button"
                          className="new-mock-button"
                          onClick={() =>
                            navigate("/interview/setup", {
                              state: {
                                track:
                                  finalAiFeedback.recommendedNextMock.track,
                                round:
                                  finalAiFeedback.recommendedNextMock.role ||
                                  overview.role,
                              },
                            })
                          }
                        >
                          Start Recommended Mock →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* =========================================================
                  SECTION G — OVERALL RUBRIC SUMMARY
              ========================================================= */}
              {overallRubricSummary && (
                <div className="report-section">
                  <div className="report-section-header">
                    <h2 className="report-section-title">
                      <span className="report-section-tag">G</span>
                      Overall Rubric Summary & Topic Breakdown
                    </h2>
                    <span className="report-section-tag">
                      {overallRubricSummary.totalMarksAwarded} / {overallRubricSummary.totalMaxMarks} MARKS ({overallRubricSummary.totalPercentage}%)
                    </span>
                  </div>

                  <div className="report-overall-rubric-card">
                    <div className="report-rubric-hero-row">
                      <div className="report-rubric-hero-stat">
                        <span className="report-eyebrow">TOTAL MARKS EARNED</span>
                        <div className="report-rubric-hero-val">
                          {overallRubricSummary.totalMarksAwarded}{" "}
                          <span className="report-rubric-hero-max">
                            / {overallRubricSummary.totalMaxMarks}
                          </span>
                        </div>
                        <span className="report-rubric-hero-sub">
                          {overallRubricSummary.totalPercentage}% Rubric Mastery
                        </span>
                      </div>

                      <div className="report-rubric-counts-grid">
                        <div className="report-rubric-count-item covered">
                          <span className="report-rubric-count-val">
                            {overallRubricSummary.coveredCount}
                          </span>
                          <span className="report-rubric-count-lbl">
                            Criteria Covered
                          </span>
                        </div>
                        <div className="report-rubric-count-item partial">
                          <span className="report-rubric-count-val">
                            {overallRubricSummary.partiallyCoveredCount}
                          </span>
                          <span className="report-rubric-count-lbl">
                            Partially Covered
                          </span>
                        </div>
                        <div className="report-rubric-count-item missing">
                          <span className="report-rubric-count-val">
                            {overallRubricSummary.missingCount}
                          </span>
                          <span className="report-rubric-count-lbl">
                            Missing Criteria
                          </span>
                        </div>
                        <div className="report-rubric-count-item total">
                          <span className="report-rubric-count-val">
                            {overallRubricSummary.totalCriteriaCount}
                          </span>
                          <span className="report-rubric-count-lbl">
                            Total Evaluated
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Category Breakdown */}
                    {overallRubricSummary.categoryBreakdown &&
                      Object.keys(overallRubricSummary.categoryBreakdown).length > 0 && (
                        <div className="report-category-breakdown-section">
                          <div className="report-eyebrow">
                            QUESTION CATEGORY PERFORMANCE
                          </div>
                          <div className="report-category-grid">
                            {Object.entries(overallRubricSummary.categoryBreakdown).map(
                              ([catName, stats]) => {
                                const catPercent =
                                  stats.max > 0
                                    ? Math.round((stats.awarded / stats.max) * 100)
                                    : 0;
                                return (
                                  <div className="report-category-card" key={catName}>
                                    <div className="report-category-header">
                                      <span className="report-category-name">
                                        {catName}
                                      </span>
                                      <span className="report-category-score">
                                        {stats.awarded} / {stats.max} pts ({catPercent}%)
                                      </span>
                                    </div>
                                    <div className="report-category-bar">
                                      <div
                                        className="report-category-fill"
                                        style={{
                                          width: `${Math.min(100, Math.max(0, catPercent))}%`,
                                        }}
                                      />
                                    </div>
                                    <span className="report-category-count-sub">
                                      {stats.criteriaCount}{" "}
                                      {stats.criteriaCount === 1 ? "criterion" : "criteria"} evaluated
                                    </span>
                                  </div>
                                );
                              }
                            )}
                          </div>
                        </div>
                      )}

                    {/* Mastered vs Criteria Needing Practice */}
                    <div className="report-q-lists-grid" style={{ marginTop: "18px" }}>
                      {overallRubricSummary.masteredCriteria?.length > 0 && (
                        <div className="report-list-box strengths">
                          <div className="report-list-title">
                            MASTERED CRITERIA & DEMONSTRATED SKILLS
                          </div>
                          <ul>
                            {overallRubricSummary.masteredCriteria.map((m, i) => (
                              <li key={i}>{m}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {overallRubricSummary.criteriaNeedingPractice?.length > 0 && (
                        <div className="report-list-box mistakes">
                          <div className="report-list-title">
                            CRITERIA NEEDING REINFORCEMENT & PRACTICE
                          </div>
                          <ul>
                            {overallRubricSummary.criteriaNeedingPractice.map((p, i) => (
                              <li key={i}>{p}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
