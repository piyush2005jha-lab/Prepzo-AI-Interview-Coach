import { useState } from "react";

import "../../styles/AIInsights/InsightOverview.css";

const PRESET_MENTOR_QUESTIONS = [
  "What are my three biggest weaknesses?",
  "What should I practice in the next 7 days?",
  "Compare my latest three interviews.",
  "Am I ready for backend developer interviews?",
];

export default function InsightOverview({
  insights,
  setActiveTab,
  onOpenEvidence,
  onSelectSkill,
  trendLimit,
  setTrendLimit,
  trendTrack,
  setTrendTrack,
  onUpdateTargetRole,
  onUpdateGoals,
  onAskMentor,
  onStartMock,
}) {
  const [showReadinessFormula, setShowReadinessFormula] = useState(false);
  const [mentorQuestion, setMentorQuestion] = useState("");
  const [mentorLoading, setMentorLoading] = useState(false);
  const [mentorError, setMentorError] = useState(null);
  const [latestMentorReply, setLatestMentorReply] = useState(null);

  const [editingGoals, setEditingGoals] = useState(false);
  const [goalScoreInput, setGoalScoreInput] = useState(
    insights?.goalsProgress?.targetReadinessScore || 80
  );
  const [goalWeeklyMocksInput, setGoalWeeklyMocksInput] = useState(
    insights?.goalsProgress?.weeklyMockGoal || 3
  );

  const readiness = insights?.readiness || {};
  const readinessScore = typeof readiness.score === "number" ? readiness.score : 0;
  const hasReadinessScore = typeof readiness.score === "number";

  const strengths = insights?.strengthsWeaknesses?.strengths || [];
  const weaknesses = insights?.strengthsWeaknesses?.weaknesses || [];
  const skills = insights?.skills || [];
  const actionPlanTasks = insights?.actionPlan?.tasks || [];
  const performanceTrend = insights?.performanceTrend || {};
  const targetRoleReadiness = insights?.targetRoleReadiness || {};
  const goalsProgress = insights?.goalsProgress || {};
  const mentorHistory = insights?.mentorHistory || [];

  const handleSubmitMentor = async (qText) => {
    const query = String(qText ?? mentorQuestion).trim();
    if (!query || mentorLoading) return;
    setMentorLoading(true);
    setMentorError(null);
    try {
      const reply = await onAskMentor(query);
      setLatestMentorReply(reply);
      setMentorQuestion("");
    } catch (err) {
      setMentorError(err.message || "Unable to reach AI Mentor.");
    } finally {
      setMentorLoading(false);
    }
  };

  const handleSaveGoals = async (e) => {
    e.preventDefault();
    await onUpdateGoals({
      targetReadinessScore: Number(goalScoreInput) || 80,
      weeklyMockGoal: Number(goalWeeklyMocksInput) || 3,
    });
    setEditingGoals(false);
  };

  return (
    <div className="insight-overview">

      {/* =========================
          MAIN 5-CARD OVERVIEW GRID (STRICT UI PRESERVATION)
      ========================= */}

      <div className="ai-overview-grid">

        {/* 1. READINESS CARD */}

        <div className="readiness-card">

          <div className="ai-card-heading">

            <div>

              <span>
                READINESS INDEX
              </span>

              <h2>
                Interview readiness
              </h2>

            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <button
                type="button"
                className="ai-evidence-link"
                style={{ marginTop: 0 }}
                onClick={() => setShowReadinessFormula((prev) => !prev)}
              >
                {showReadinessFormula ? "Hide breakdown" : "How it's calculated"}
              </button>
              <strong style={{ color: "#c9a24b", fontFamily: '"DM Mono", monospace', fontSize: "8px" }}>
                {hasReadinessScore ? "LIVE" : "AWAITING DATA"}
              </strong>
            </div>

          </div>


          <div className="readiness-body">

            <div className="large-readiness-ring">

              <svg viewBox="0 0 100 100">

                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  className="ring-background"
                />

                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  className="ring-progress"
                  strokeDasharray="264"
                  strokeDashoffset={
                    264 -
                    (264 * readinessScore) / 100
                  }
                />

              </svg>

              <div>

                <strong>
                  {hasReadinessScore ? `${readinessScore}%` : "N/A"}
                </strong>

                <span>
                  {hasReadinessScore ? "READY" : "NO DATA"}
                </span>

              </div>

            </div>


            <div className="readiness-copy">

              <h3>
                {hasReadinessScore
                  ? `${readiness.category} (${readiness.interviewsAnalyzed} mock${
                      readiness.interviewsAnalyzed === 1 ? "" : "s"
                    } analyzed)`
                  : insights?.hasData
                  ? `Evaluation data pending (${
                      insights?.summaryCards?.mocksAnalyzed?.count ||
                      readiness.interviewsAnalyzed ||
                      1
                    } mock${
                      (insights?.summaryCards?.mocksAnalyzed?.count ||
                        readiness.interviewsAnalyzed ||
                        1) === 1
                        ? ""
                        : "s"
                    } completed)`
                  : "Not enough interview data yet"}
              </h3>

              <p>
                {readiness.narrative?.readinessNarrative ||
                  readiness.explanation ||
                  "Complete a mock interview to generate your personalized multi-dimensional readiness analysis."}
              </p>

              <div className="readiness-improvement">

                <strong>
                  {readiness.deltaText || "0 mocks evaluated"}
                </strong>

                <span>
                  {hasReadinessScore
                    ? `· Confidence: ${String(readiness.confidenceLevel || "low").toUpperCase()} (${readiness.questionsAnalyzed} Qs)`
                    : insights?.hasData
                    ? "· Submit answered questions to compute Readiness Index"
                    : "· Start a mock interview to unlock"}
                </span>

                {readiness.narrative?.source === "ai" ? (
                  <span className="ai-gold-pill">AI INTERPRETED</span>
                ) : (
                  <span className="ai-gold-pill">MEASURED DATA</span>
                )}

              </div>

              {!hasReadinessScore && (
                <div style={{ marginTop: "10px" }}>
                  <button
                    type="button"
                    className="ai-secondary-btn"
                    onClick={() => onStartMock("DSA", "Software")}
                  >
                    {insights?.hasData
                      ? "+ Complete a Scored Mock Interview"
                      : "+ Start Your First Mock Interview"}
                  </button>
                </div>
              )}

            </div>

          </div>

          {/* Transparent Readiness Breakdown Drawer */}
          {showReadinessFormula && (
            <div
              style={{
                padding: "10px 18px 14px",
                borderTop: "1px solid rgba(201, 162, 75, 0.10)",
                background: "#151516",
                fontSize: "8.5px",
                color: "#aaa69e",
              }}
            >
              <div
                style={{
                  color: "#c9a24b",
                  fontFamily: '"DM Mono", monospace',
                  fontSize: "7.5px",
                  marginBottom: "6px",
                }}
              >
                MULTI-DIMENSIONAL WEIGHTED BREAKDOWN (CAMERA METRICS EXCLUDED FROM SCORE)
              </div>
              {Array.isArray(readiness.dimensions) && readiness.dimensions.length > 0 ? (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: "6px 14px",
                  }}
                >
                  {readiness.dimensions.map((d) => (
                    <div
                      key={d.key}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        borderBottom: "1px solid rgba(255,255,255,0.04)",
                        paddingBottom: "3px",
                      }}
                    >
                      <span>
                        {d.label} ({Math.round(d.baseWeight * 100)}%)
                      </span>
                      <strong style={{ color: d.available ? "#f3f1ea" : "#67645d" }}>
                        {d.available
                          ? `${d.score}% (wt ${Math.round(d.effectiveWeight * 100)}%)`
                          : "Not evaluated"}
                      </strong>
                    </div>
                  ))}
                </div>
              ) : (
                <div>No evaluated dimensions recorded yet.</div>
              )}
              {readiness.confidenceMultiplier && (
                <div style={{ marginTop: "6px", color: "#77746d", fontSize: "8px" }}>
                  Raw weighted score: {readiness.rawScoreBeforeConfidence}% × Sample-size confidence factor ({readiness.confidenceMultiplier}) ={" "}
                  <strong style={{ color: "#c9a24b" }}>{readiness.score}%</strong>
                </div>
              )}
            </div>
          )}

        </div>


        {/* 2. STRENGTHS CARD */}

        <div className="insight-list-card">

          <div className="ai-card-heading">

            <div>

              <span>
                WHAT YOU DO WELL
              </span>

              <h2>
                Strengths
              </h2>

            </div>

            <span className="positive-mark">
              ↑
            </span>

          </div>


          <div className="insight-list">

            {strengths.length === 0 ? (
              <div className="insight-list-item">
                <span>—</span>
                <p>
                  {insights?.hasData
                    ? "No verified strengths ≥70% recorded yet. Keep practicing to build high-confidence areas."
                    : "Complete mock interviews to surface verified strengths from your question evaluations."}
                </p>
              </div>
            ) : (
              strengths.slice(0, 3).map((item, index) => (
                <div
                  className="insight-list-item"
                  key={item.id || item.topic || index}
                >
                  <span>
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <p style={{ color: "#e9e6df", fontWeight: 500 }}>
                      {item.title || item.topic}
                    </p>
                    <p style={{ fontSize: "8.5px", color: "#8d8981", marginTop: "2px" }}>
                      {item.explanation}
                    </p>
                    {item.evidence && (
                      <button
                        type="button"
                        className="ai-evidence-link"
                        onClick={() =>
                          onOpenEvidence(
                            item.evidence.reportUrl || item.evidence.sessionId,
                            item.evidence.questionNumber
                          )
                        }
                      >
                        ↗ Evidence: {item.evidence.interviewTitle} (Q#{item.evidence.questionNumber} · {item.evidence.score}%)
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}

          </div>

        </div>


        {/* 3. WEAKNESSES CARD */}

        <div className="insight-list-card">

          <div className="ai-card-heading">

            <div>

              <span>
                AREAS TO IMPROVE
              </span>

              <h2>
                Weaknesses
              </h2>

            </div>

            <span className="warning-mark">
              !
            </span>

          </div>


          <div className="insight-list">

            {weaknesses.length === 0 ? (
              <div className="insight-list-item">
                <span>—</span>
                <p>
                  {insights?.hasData
                    ? "No recurring low-score weaknesses (<72%) detected across your evaluated topics."
                    : "Weaknesses are only identified from attempted evaluations — never inferred from untested topics."}
                </p>
              </div>
            ) : (
              weaknesses.slice(0, 3).map((item, index) => (
                <div
                  className="insight-list-item"
                  key={item.id || item.topic || index}
                >
                  <span>
                    {String(index + 1).padStart(2, "0")}
                  </span>

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <p style={{ color: "#e9e6df", fontWeight: 500 }}>
                      {item.title || item.topic}
                    </p>
                    <p style={{ fontSize: "8.5px", color: "#8d8981", marginTop: "2px" }}>
                      {item.explanation}
                    </p>
                    {item.evidence && (
                      <button
                        type="button"
                        className="ai-evidence-link"
                        onClick={() =>
                          onOpenEvidence(
                            item.evidence.reportUrl || item.evidence.sessionId,
                            item.evidence.questionNumber
                          )
                        }
                      >
                        ↗ Evidence: {item.evidence.interviewTitle} (Q#{item.evidence.questionNumber} · {item.evidence.score}%)
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}

          </div>

        </div>


        {/* 4. SKILL BREAKDOWN MINI CARD */}

        <div className="overview-skill-card">
          <SkillMiniPreview
            skills={skills}
            interviewsCount={
              insights?.summaryCards?.mocksAnalyzed?.count ??
              readiness.interviewsAnalyzed ??
              0
            }
            onSelectSkill={onSelectSkill}
            onViewAll={() => setActiveTab("Skill Breakdown")}
          />
        </div>


        {/* 5. ACTION PLAN MINI CARD */}

        <div className="overview-action-card">
          <ActionMiniPreview
            tasks={actionPlanTasks}
            onViewAll={() => setActiveTab("Action Plan")}
            onOpenEvidence={onOpenEvidence}
          />
        </div>

      </div>


      {/* =========================
          ADDITIONAL INTELLIGENT SECTIONS (PHASES 11, 13, 14, 16)
      ========================= */}

      <div className="ai-extra-panels-grid">

        {/* PHASE 11 — PERFORMANCE TREND & TRACK PROGRESS */}
        <div className="ai-panel-card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: "10px",
              flexWrap: "wrap",
              marginBottom: "12px",
            }}
          >
            <div>
              <span
                style={{
                  color: "#65615a",
                  fontFamily: '"DM Mono", monospace',
                  fontSize: "8px",
                  letterSpacing: "0.8px",
                }}
              >
                HISTORICAL TRAJECTORY
              </span>
              <h2
                style={{
                  margin: "4px 0 0",
                  color: "#e9e6df",
                  fontFamily: '"Fraunces", serif',
                  fontSize: "19px",
                  fontWeight: 500,
                }}
              >
                Performance Trend
              </h2>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
              {[5, 10, 30].map((lim) => (
                <button
                  key={lim}
                  type="button"
                  className="ai-secondary-btn"
                  style={{
                    borderColor:
                      trendLimit === lim ? "#c9a24b" : "rgba(201, 162, 75, 0.2)",
                    background:
                      trendLimit === lim ? "rgba(201, 162, 75, 0.16)" : "transparent",
                  }}
                  onClick={() => setTrendLimit(lim)}
                >
                  Last {lim}
                </button>
              ))}

              <select
                aria-label="Filter trend by track"
                className="ai-select-dark"
                value={trendTrack}
                onChange={(e) => setTrendTrack(e.target.value)}
              >
                {(performanceTrend.availableTracks || ["All Tracks"]).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!performanceTrend.points || performanceTrend.points.length === 0 ? (
            <div style={{ color: "#77746d", fontSize: "10px", padding: "18px 0" }}>
              No completed interviews available for this filter yet.
            </div>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "10px",
                  fontSize: "9.5px",
                  color: "#aaa69e",
                }}
              >
                <span>
                  Evaluated sessions: <strong style={{ color: "#f3f1ea" }}>{performanceTrend.evaluatedSessionsCount}</strong> · Average:{" "}
                  <strong style={{ color: "#c9a24b" }}>{performanceTrend.averageScore}%</strong>
                </span>
                <span
                  style={{
                    color:
                      performanceTrend.direction === "improving"
                        ? "#8ca783"
                        : performanceTrend.direction === "declining"
                        ? "#c87555"
                        : "#c9a24b",
                  }}
                >
                  {performanceTrend.delta !== null
                    ? `${performanceTrend.delta >= 0 ? `+${performanceTrend.delta}` : performanceTrend.delta}% (${performanceTrend.direction})`
                    : "Single session baseline"}
                </span>
              </div>

              {/* Interactive SVG Bar/Line Trend Chart */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${performanceTrend.points.length}, minmax(0, 1fr))`,
                  gap: "6px",
                  alignItems: "end",
                  height: "110px",
                  padding: "12px 8px 6px",
                  background: "#161617",
                  border: "1px solid rgba(201, 162, 75, 0.08)",
                }}
              >
                {performanceTrend.points.map((pt) => (
                  <div
                    key={pt.sessionId}
                    onClick={() => onOpenEvidence(pt.reportUrl || pt.sessionId)}
                    title={`${pt.title} (${pt.track}): ${pt.score}% — Click to view report`}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "flex-end",
                      height: "100%",
                      cursor: "pointer",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "7.5px",
                        color: "#c9a24b",
                        fontFamily: '"DM Mono", monospace',
                        marginBottom: "3px",
                      }}
                    >
                      {pt.score}%
                    </span>
                    <div
                      style={{
                        width: "100%",
                        maxWidth: "28px",
                        height: `${Math.max(8, Math.round((pt.score / 100) * 68))}px`,
                        background:
                          pt.score >= 75
                            ? "#8ca783"
                            : pt.score >= 60
                            ? "#c9a24b"
                            : "#c87555",
                        transition: "height 0.2s ease",
                      }}
                    />
                    <span
                      style={{
                        fontSize: "7px",
                        color: "#77746d",
                        marginTop: "4px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        maxWidth: "100%",
                      }}
                    >
                      #{pt.index}
                    </span>
                  </div>
                ))}
              </div>

              {/* Track-wise Comparison */}
              {performanceTrend.trackComparison?.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "8px",
                    marginTop: "10px",
                  }}
                >
                  {performanceTrend.trackComparison.map((tc) => (
                    <span
                      key={tc.track}
                      style={{
                        padding: "3px 8px",
                        background: "#171718",
                        border: "1px solid rgba(201, 162, 75, 0.14)",
                        fontSize: "8.5px",
                        color: "#d8d4cc",
                      }}
                    >
                      {tc.track}: <strong style={{ color: "#c9a24b" }}>{tc.averageScore}%</strong> ({tc.sessionsCount} mock{tc.sessionsCount === 1 ? "" : "s"})
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* PHASE 14 & PHASE 16 — TARGET ROLE READINESS & GOALS */}
        <div className="ai-panel-card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: "8px",
              flexWrap: "wrap",
              marginBottom: "10px",
            }}
          >
            <div>
              <span
                style={{
                  color: "#65615a",
                  fontFamily: '"DM Mono", monospace',
                  fontSize: "8px",
                  letterSpacing: "0.8px",
                }}
              >
                ROLE BENCHMARK & GOALS
              </span>
              <h2
                style={{
                  margin: "4px 0 0",
                  color: "#e9e6df",
                  fontFamily: '"Fraunces", serif',
                  fontSize: "19px",
                  fontWeight: 500,
                }}
              >
                Target Role Readiness
              </h2>
            </div>

            <select
              aria-label="Select Target Role"
              className="ai-select-dark"
              value={targetRoleReadiness.targetRole || ""}
              onChange={(e) => onUpdateTargetRole(e.target.value || null)}
            >
              <option value="">Select Target Role…</option>
              {(
                targetRoleReadiness.supportedRoles || [
                  "SDE Intern",
                  "Software Engineer",
                  "Backend Developer",
                  "Frontend Developer",
                  "Full Stack Developer",
                  "AI/ML Engineer",
                ]
              ).map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>

          {!targetRoleReadiness.configured ? (
            <div
              style={{
                padding: "12px",
                border: "1px dashed rgba(201, 162, 75, 0.25)",
                background: "#161617",
                fontSize: "9.5px",
                color: "#aaa69e",
                marginBottom: "12px",
              }}
            >
              {targetRoleReadiness.message ||
                "Choose a target role above to compare your evaluated skills against role-specific expectations."}
            </div>
          ) : (
            <div style={{ marginBottom: "12px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "9.5px",
                  color: "#d8d4cc",
                  marginBottom: "8px",
                }}
              >
                <span>
                  Role Readiness:{" "}
                  <strong style={{ color: "#c9a24b" }}>
                    {targetRoleReadiness.roleReadinessScore !== null
                      ? `${targetRoleReadiness.roleReadinessScore}%`
                      : "Not evaluated yet"}
                  </strong>{" "}
                  (Target: {targetRoleReadiness.targetReadinessThreshold}%)
                </span>
                <span style={{ color: "#77746d" }}>
                  {targetRoleReadiness.coverageCount}/{targetRoleReadiness.totalRequiredCount} required skills tested
                </span>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: "6px",
                }}
              >
                {(targetRoleReadiness.requiredSkills || []).map((req) => (
                  <div
                    key={req.category}
                    style={{
                      padding: "6px 8px",
                      background: "#161617",
                      border: "1px solid rgba(201, 162, 75, 0.10)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: "8.5px",
                    }}
                  >
                    <span style={{ color: "#e9e6df", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {req.category}
                    </span>
                    <span
                      style={{
                        color:
                          req.statusCode === "sufficient"
                            ? "#8ca783"
                            : req.statusCode === "below_target"
                            ? "#c87555"
                            : "#77746d",
                        fontFamily: '"DM Mono", monospace',
                        fontSize: "7.5px",
                        flexShrink: 0,
                      }}
                    >
                      {req.currentScore !== null
                        ? `${req.currentScore}%/${req.targetScore}%`
                        : "Not evaluated yet"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Readiness Goals & Weekly Practice Tracker (Phase 16) */}
          <div
            style={{
              borderTop: "1px solid rgba(201, 162, 75, 0.10)",
              paddingTop: "10px",
              fontSize: "9px",
              color: "#aaa69e",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: '"DM Mono", monospace', fontSize: "7.5px", color: "#6b675f" }}>
                READINESS GOALS & WEEKLY CONSISTENCY
              </span>
              <button
                type="button"
                className="ai-evidence-link"
                style={{ marginTop: 0 }}
                onClick={() => setEditingGoals((prev) => !prev)}
              >
                {editingGoals ? "Cancel" : "Edit Goals"}
              </button>
            </div>

            {editingGoals ? (
              <form
                onSubmit={handleSaveGoals}
                style={{ display: "flex", gap: "8px", alignItems: "center", marginTop: "8px", flexWrap: "wrap" }}
              >
                <label style={{ fontSize: "8.5px" }}>
                  Target Score (%):{" "}
                  <input
                    type="number"
                    min="10"
                    max="100"
                    className="ai-input-dark"
                    style={{ width: "58px" }}
                    value={goalScoreInput}
                    onChange={(e) => setGoalScoreInput(e.target.value)}
                  />
                </label>
                <label style={{ fontSize: "8.5px" }}>
                  Weekly Mocks:{" "}
                  <input
                    type="number"
                    min="1"
                    max="50"
                    className="ai-input-dark"
                    style={{ width: "52px" }}
                    value={goalWeeklyMocksInput}
                    onChange={(e) => setGoalWeeklyMocksInput(e.target.value)}
                  />
                </label>
                <button type="submit" className="ai-secondary-btn">
                  Save Goals
                </button>
              </form>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: "6px",
                  marginTop: "6px",
                }}
              >
                <div style={{ padding: "6px 8px", background: "#161617" }}>
                  <div style={{ fontSize: "7.5px", color: "#77746d" }}>Target Readiness</div>
                  <strong style={{ color: "#c9a24b", fontSize: "11px" }}>
                    {goalsProgress.currentReadinessScore ?? 0}% / {goalsProgress.targetReadinessScore || 80}%
                  </strong>
                </div>
                <div style={{ padding: "6px 8px", background: "#161617" }}>
                  <div style={{ fontSize: "7.5px", color: "#77746d" }}>Weekly Mocks</div>
                  <strong style={{ color: "#f3f1ea", fontSize: "11px" }}>
                    {goalsProgress.weeklyMocksCompleted || 0} / {goalsProgress.weeklyMockGoal || 3}
                  </strong>
                </div>
                <div style={{ padding: "6px 8px", background: "#161617" }}>
                  <div style={{ fontSize: "7.5px", color: "#77746d" }}>Action Plan</div>
                  <strong style={{ color: "#8ca783", fontSize: "11px" }}>
                    {goalsProgress.completedTasksCount || 0}/{goalsProgress.totalTasksCount || 0} done
                  </strong>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>


      {/* =========================
          PHASE 13 — PERSONAL AI INTERVIEW MENTOR PANEL
      ========================= */}

      <div className="ai-panel-card" style={{ marginTop: "10px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "12px",
            flexWrap: "wrap",
            marginBottom: "10px",
          }}
        >
          <div>
            <span
              style={{
                color: "#65615a",
                fontFamily: '"DM Mono", monospace',
                fontSize: "8px",
                letterSpacing: "0.8px",
              }}
            >
              PERSONAL AI INTERVIEW MENTOR
            </span>
            <h2
              style={{
                margin: "4px 0 0",
                color: "#e9e6df",
                fontFamily: '"Fraunces", serif',
                fontSize: "19px",
                fontWeight: 500,
              }}
            >
              Ask About Your Interview Performance
            </h2>
          </div>

          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {PRESET_MENTOR_QUESTIONS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="ai-secondary-btn"
                disabled={mentorLoading}
                onClick={() => handleSubmitMentor(preset)}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmitMentor();
          }}
          style={{ display: "flex", gap: "8px", marginBottom: "10px" }}
        >
          <input
            type="text"
            className="ai-input-dark"
            style={{ flex: 1 }}
            placeholder="Ask your AI Mentor (e.g., Why is my DSA score low? What should I revise before my next mock?)"
            aria-label="Ask Personal AI Interview Mentor"
            value={mentorQuestion}
            onChange={(e) => setMentorQuestion(e.target.value)}
            maxLength={1000}
          />
          <button
            type="submit"
            className="ai-secondary-btn"
            disabled={mentorLoading || !mentorQuestion.trim()}
          >
            {mentorLoading ? "Analyzing…" : "Ask Mentor →"}
          </button>
        </form>

        {mentorError && (
          <div style={{ color: "#c87555", fontSize: "9.5px", marginBottom: "8px" }}>
            {mentorError}
          </div>
        )}

        {(latestMentorReply || mentorHistory.length > 0) && (
          <div
            style={{
              padding: "12px 14px",
              background: "#161617",
              border: "1px solid rgba(201, 162, 75, 0.16)",
            }}
          >
            {(() => {
              const activeReply = latestMentorReply || mentorHistory[0];
              return (
                <>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "6px",
                    }}
                  >
                    <strong style={{ color: "#c9a24b", fontSize: "10px" }}>
                      Q: {activeReply.question}
                    </strong>
                    <span className="ai-gold-pill">
                      {activeReply.source === "ai"
                        ? `AI MENTOR (${activeReply.provider || "LLM"})`
                        : "VERIFIED DATA ANALYSIS"}
                    </span>
                  </div>
                  <div
                    style={{
                      color: "#e9e6df",
                      fontSize: "10px",
                      lineHeight: 1.6,
                      whiteSpace: "pre-line",
                    }}
                  >
                    {activeReply.answer}
                  </div>
                  {activeReply.aiNotice && (
                    <div style={{ color: "#77746d", fontSize: "8px", marginTop: "6px" }}>
                      Note: {activeReply.aiNotice}
                    </div>
                  )}
                  {activeReply.references?.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "10px",
                        marginTop: "8px",
                      }}
                    >
                      {activeReply.references.map((ref, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="ai-evidence-link"
                          onClick={() =>
                            onOpenEvidence(ref.reportUrl || ref.sessionId, ref.questionNumber)
                          }
                        >
                          ↗ Source: {ref.interviewTitle} (Q#{ref.questionNumber} · {ref.score}%)
                        </button>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </div>

    </div>
  );
}


/* =========================================
   MINI SKILL PREVIEW (CONNECTED TO REAL DATA)
========================================= */

function SkillMiniPreview({ skills = [], interviewsCount = 0, onSelectSkill, onViewAll }) {
  return (
    <>

      <div className="mini-heading">

        <div>

          <span>
            PERFORMANCE ANALYSIS
          </span>

          <h2>
            Skill Breakdown
          </h2>

        </div>

        <button
          type="button"
          className="ai-evidence-link"
          style={{ marginTop: 0 }}
          onClick={onViewAll}
        >
          {interviewsCount > 0 ? `From ${interviewsCount} mock${interviewsCount === 1 ? "" : "s"} →` : "No mocks yet"}
        </button>

      </div>


      <div className="mini-skills">

        {skills.length === 0 ? (
          <div style={{ color: "#77746d", fontSize: "9.5px", padding: "16px 0" }}>
            No evaluated skills yet. Complete a mock interview so Prepzo can measure your topic-level mastery. Never shows unattempted skills as scored.
          </div>
        ) : (
          skills.slice(0, 6).map((skill) => (
            <div
              className="mini-skill"
              key={skill.name}
              onClick={() => onSelectSkill && onSelectSkill(skill)}
              title={`Click to view ${skill.name} questions, mistakes, and report links`}
            >

              <span className="mini-skill-name">
                {skill.name}
              </span>

              <div className="mini-bar">

                <div
                  className={`mini-bar-fill ${skill.type}`}
                  style={{
                    width: `${skill.score}%`,
                  }}
                />

              </div>

              <strong>
                {skill.score}%
              </strong>

            </div>
          ))
        )}

      </div>

    </>
  );
}


/* =========================================
   MINI ACTION PREVIEW (CONNECTED TO REAL DATA)
========================================= */

function ActionMiniPreview({ tasks = [], onViewAll, onOpenEvidence }) {
  return (
    <>

      <div className="mini-heading">

        <div>

          <span>
            AI RECOMMENDATIONS
          </span>

          <h2>
            Your next best moves
          </h2>

        </div>

        <button
          type="button"
          className="ai-evidence-link"
          style={{ marginTop: 0 }}
          onClick={onViewAll}
        >
          Open Action Plan →
        </button>

      </div>


      <div className="mini-actions">

        {tasks.length === 0 ? (
          <div style={{ color: "#77746d", fontSize: "9.5px", padding: "16px 0" }}>
            Complete your first mock interview or choose a target role to generate your personalized preparation roadmap.
          </div>
        ) : (
          tasks.slice(0, 3).map((task, idx) => (
            <div className="mini-action" key={task.taskId || idx}>

              <span>{String(idx + 1).padStart(2, "0")}</span>

              <div style={{ minWidth: 0, flex: 1 }}>
                <strong
                  style={{
                    textDecoration: task.completed ? "line-through" : "none",
                    opacity: task.completed ? 0.65 : 1,
                  }}
                >
                  {task.title}
                </strong>

                <p>
                  {task.reason}
                </p>

                {task.evidenceRef?.sessionId && (
                  <button
                    type="button"
                    className="ai-evidence-link"
                    onClick={() =>
                      onOpenEvidence(
                        task.evidenceRef.reportUrl || task.evidenceRef.sessionId,
                        task.evidenceRef.questionNumber
                      )
                    }
                  >
                    ↗ Source: {task.evidenceRef.interviewTitle} (Q#{task.evidenceRef.questionNumber})
                  </button>
                )}
              </div>

            </div>
          ))
        )}

      </div>

    </>
  );
}
