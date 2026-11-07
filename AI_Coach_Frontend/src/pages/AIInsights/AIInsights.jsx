import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";

import Sidebar from "../../components/dashboard/Sidebar";

import InsightOverview from "./InsightOverview";
import SkillBreakdown from "./SkillBreakdown";
import ActionPlan from "./ActionPlan";

import { apiRequest } from "../../services/api";

import "../../styles/AIInsights/AIInsights.css";
import "../../styles/AIInsights/InsightOverview.css";

function formatUpdatedLabel(isoDate) {
  if (!isoDate) return "No sessions yet";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "Updated recently";
  const now = new Date();
  const sameDay = d.toISOString().slice(0, 10) === now.toISOString().slice(0, 10);
  if (sameDay) return "Updated today";
  return `Updated ${d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  })}`;
}

export default function AIInsights() {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState("Overview");

  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Trend filters
  const [trendLimit, setTrendLimit] = useState(10);
  const [trendTrack, setTrendTrack] = useState("All Tracks");

  // Selected skill for detail modal (Phase 10)
  const [selectedSkill, setSelectedSkill] = useState(null);

  const fetchInsights = useCallback(
    async (opts = {}) => {
      const token = localStorage.getItem("token");
      if (!token) {
        setError("Authentication required. Please sign in to view your AI Insights.");
        setLoading(false);
        return;
      }

      if (!opts.silent) {
        setLoading(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({
          trendLimit: String(opts.limit ?? trendLimit),
          trendTrack: String(opts.track ?? trendTrack),
        });
        if (opts.refreshAi) {
          params.set("refreshAi", "true");
        }

        const response = await apiRequest(`/ai-insights/overview?${params.toString()}`, {
          token,
        });

        if (response?.success && response?.data) {
          setInsights(response.data);
        } else {
          throw new Error(response?.message || "Failed to load AI Insights.");
        }
      } catch (err) {
        setError(err.message || "Unable to load AI Insights.");
      } finally {
        setLoading(false);
      }
    },
    [trendLimit, trendTrack]
  );

  useEffect(() => {
    fetchInsights();
  }, [fetchInsights]);

  // Listen for interview completion refresh events and tab focus
  useEffect(() => {
    function onRefresh() {
      fetchInsights({ silent: true });
    }
    window.addEventListener("dashboard:refresh", onRefresh);
    window.addEventListener("focus", onRefresh);
    return () => {
      window.removeEventListener("dashboard:refresh", onRefresh);
      window.removeEventListener("focus", onRefresh);
    };
  }, [fetchInsights]);

  const handleOpenEvidence = useCallback(
    (reportUrlOrSessionId, questionNumber) => {
      if (!reportUrlOrSessionId) return;
      if (String(reportUrlOrSessionId).startsWith("/mock-history/")) {
        navigate(reportUrlOrSessionId);
      } else {
        const qQuery = questionNumber ? `?question=${questionNumber}` : "";
        navigate(`/mock-history/${reportUrlOrSessionId}/report${qQuery}`);
      }
    },
    [navigate]
  );

  const handleUpdateTargetRole = useCallback(
    async (newRole) => {
      const token = localStorage.getItem("token");
      if (!token) return;
      try {
        await apiRequest("/ai-insights/target-role", {
          method: "PUT",
          token,
          body: { targetRole: newRole || null },
        });
        await fetchInsights({ silent: true });
      } catch (err) {
        console.warn("Failed to update target role:", err.message);
      }
    },
    [fetchInsights]
  );

  const handleUpdateGoals = useCallback(
    async (goalsPatch) => {
      const token = localStorage.getItem("token");
      if (!token) return;
      try {
        await apiRequest("/ai-insights/goals", {
          method: "PUT",
          token,
          body: goalsPatch,
        });
        await fetchInsights({ silent: true });
      } catch (err) {
        console.warn("Failed to update readiness goals:", err.message);
      }
    },
    [fetchInsights]
  );

  const handleToggleTask = useCallback(
    async (taskId, completed) => {
      const token = localStorage.getItem("token");
      if (!token) return;
      try {
        const res = await apiRequest(`/ai-insights/action-plan/${encodeURIComponent(taskId)}`, {
          method: "PATCH",
          token,
          body: { completed },
        });
        if (res?.success && res?.data) {
          setInsights((prev) =>
            prev
              ? {
                  ...prev,
                  actionPlan: {
                    ...prev.actionPlan,
                    tasks: res.data.tasks,
                    completedCount: res.data.completedCount,
                    pendingCount: res.data.pendingCount,
                    totalCount: res.data.totalCount,
                  },
                }
              : prev
          );
        }
      } catch (err) {
        console.warn("Failed to update task status:", err.message);
      }
    },
    []
  );

  const handleRegenerateActionPlan = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) return null;
    const res = await apiRequest("/ai-insights/action-plan", {
      method: "POST",
      token,
      body: {},
    });
    if (res?.success && res?.data) {
      await fetchInsights({ silent: true });
      return res.data;
    }
    return null;
  }, [fetchInsights]);

  const handleAskMentor = useCallback(async (questionText) => {
    const token = localStorage.getItem("token");
    if (!token) throw new Error("Authentication required");
    const res = await apiRequest("/ai-insights/mentor", {
      method: "POST",
      token,
      body: { question: questionText },
    });
    if (res?.success && res?.data) {
      setInsights((prev) =>
        prev
          ? {
              ...prev,
              mentorHistory: [res.data, ...(prev.mentorHistory || []).slice(0, 9)],
            }
          : prev
      );
      return res.data;
    }
    throw new Error(res?.message || "Unable to get mentor response");
  }, []);

  // Build the 4 top stat cards from real backend data
  const summaryCards = insights?.summaryCards;
  const streakDays = summaryCards?.mocksAnalyzed?.streakDays ?? 0;

  const statsList = [
    {
      label: "READINESS INDEX",
      value: summaryCards?.readinessIndex?.displayValue || "N/A",
      change:
        summaryCards?.readinessIndex?.subtext ||
        "Complete a mock to measure readiness",
      type:
        summaryCards?.readinessIndex?.score >= 70
          ? "good"
          : summaryCards?.readinessIndex?.score !== null &&
            summaryCards?.readinessIndex?.score < 55
          ? "warning"
          : "gold",
      icon: "◎",
    },
    {
      label: "MOCKS ANALYZED",
      value: summaryCards?.mocksAnalyzed?.displayValue || "0",
      change:
        summaryCards?.mocksAnalyzed?.subtext || "0 evaluated questions",
      type: "gold",
      icon: "▣",
    },
    {
      label: "STRONGEST AREA",
      value: summaryCards?.strongestArea?.name || "Not enough data",
      change:
        summaryCards?.strongestArea?.subtext ||
        "Requires evaluated attempts",
      type:
        summaryCards?.strongestArea?.status === "measured" ? "good" : "gold",
      icon: "↗",
    },
    {
      label: "TOP PRIORITY",
      value: summaryCards?.topPriority?.topic || "Not enough data",
      change:
        summaryCards?.topPriority?.subtext ||
        "Awaiting evaluated answers",
      type:
        summaryCards?.topPriority?.status === "measured" ? "warning" : "gold",
      icon: "!",
    },
  ];

  const tabs = ["Overview", "Skill Breakdown", "Action Plan"];

  return (
    <div className="ai-insights-shell">

      <Sidebar
        activeItem="AI insights"
        variant="mock-history-sidebar"
      />

      <main className="ai-insights-main">

        {/* TOP BAR */}

        <header className="ai-insights-topbar">

          <div />

          <div className="ai-insights-topbar-right">

            <button
              type="button"
              className="ai-notification"
              aria-label="Notifications"
            >
              ♧
              <span />
            </button>

            <div className="ai-streak">
              <span>Current streak</span>
              <strong>
                {streakDays} {streakDays === 1 ? "day" : "days"} 🔥
              </strong>
            </div>

          </div>

        </header>


        {/* MAIN CONTENT */}

        <section className="ai-insights-content">

          {/* HEADER */}

          <div className="ai-insights-header">

            <div className="ai-title-block">

              <h1>AI Insights</h1>

              <p>
                Personalized feedback from your mock
                interviews and practice sessions.
              </p>

            </div>

            <div className="ai-updated">

              <span>AI ANALYSIS</span>

              <strong>
                {insights?.hasData
                  ? formatUpdatedLabel(insights.lastUpdatedAt)
                  : "Awaiting first mock"}
              </strong>

            </div>

          </div>

          {/* 4 SUMMARY STAT CARDS (Preserved across all tabs) */}
          <div className="ai-stats">
            {statsList.map((stat) => (
              <div className="ai-stat" key={stat.label}>
                <div className="ai-stat-icon">{stat.icon}</div>
                <div className="ai-stat-content">
                  <div className="ai-stat-label">{stat.label}</div>
                  <div className="ai-stat-value">{stat.value}</div>
                  <div className={`ai-stat-change ${stat.type}`}>
                    {stat.change}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* NAVIGATION TABS */}
          <div className="ai-insights-tabs">
            {tabs.map((tab) => (
              <button
                key={tab}
                type="button"
                className={activeSection === tab ? "active" : ""}
                onClick={() => setActiveSection(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* LOADING STATE */}
          {loading && (
            <div
              style={{
                padding: "36px 20px",
                textAlign: "center",
                border: "1px solid rgba(201, 162, 75, 0.12)",
                background: "#121213",
                color: "#c9a24b",
                fontSize: "11px",
                marginTop: "10px",
              }}
              role="status"
            >
              Analyzing your completed mock interviews, question rubrics, and skill history…
            </div>
          )}

          {/* ERROR STATE */}
          {!loading && error && (
            <div
              style={{
                padding: "28px 20px",
                textAlign: "center",
                border: "1px solid rgba(200, 117, 85, 0.28)",
                background: "#121213",
                color: "#c87555",
                fontSize: "11px",
                marginTop: "10px",
              }}
              role="alert"
            >
              <div style={{ color: "#f3f1ea", fontSize: "14px", marginBottom: "6px" }}>
                Unable to load AI Insights
              </div>
              <div style={{ color: "#8d8981", marginBottom: "12px" }}>{error}</div>
              <button
                type="button"
                className="ai-secondary-btn"
                onClick={() => fetchInsights()}
              >
                Retry Analysis
              </button>
            </div>
          )}

          {/* TAB CONTENT */}
          {!loading && !error && insights && (
            <>
              {activeSection === "Overview" && (
                <InsightOverview
                  insights={insights}
                  activeTab={activeSection}
                  setActiveTab={setActiveSection}
                  onOpenEvidence={handleOpenEvidence}
                  onSelectSkill={(skill) => setSelectedSkill(skill)}
                  trendLimit={trendLimit}
                  setTrendLimit={setTrendLimit}
                  trendTrack={trendTrack}
                  setTrendTrack={setTrendTrack}
                  onUpdateTargetRole={handleUpdateTargetRole}
                  onUpdateGoals={handleUpdateGoals}
                  onAskMentor={handleAskMentor}
                  onStartMock={(track, role) =>
                    navigate("/interview/setup", {
                      state: { track: track || "DSA", round: role || "Technical Round" },
                    })
                  }
                />
              )}

              {activeSection === "Skill Breakdown" && (
                <SkillBreakdown
                  insights={insights}
                  activeTab={activeSection}
                  setActiveTab={setActiveSection}
                  onSelectSkill={(skill) => setSelectedSkill(skill)}
                  onOpenEvidence={handleOpenEvidence}
                  onStartMock={(track, role) =>
                    navigate("/interview/setup", {
                      state: { track: track || "DSA", round: role || "Technical Round" },
                    })
                  }
                />
              )}

              {activeSection === "Action Plan" && (
                <ActionPlan
                  insights={insights}
                  activeTab={activeSection}
                  setActiveTab={setActiveSection}
                  onToggleTask={handleToggleTask}
                  onRegeneratePlan={handleRegenerateActionPlan}
                  onOpenEvidence={handleOpenEvidence}
                  onStartMock={(track, role) =>
                    navigate("/interview/setup", {
                      state: { track: track || "DSA", round: role || "Technical Round" },
                    })
                  }
                />
              )}
            </>
          )}

          {/* SKILL DETAIL MODAL (Phase 10 & Phase 15) */}
          {selectedSkill && (
            <div
              className="ai-modal-backdrop"
              onClick={() => setSelectedSkill(null)}
              role="dialog"
              aria-modal="true"
              aria-label={`${selectedSkill.name} Skill Detail`}
            >
              <div
                className="ai-modal-panel"
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    borderBottom: "1px solid rgba(201, 162, 75, 0.14)",
                    paddingBottom: "12px",
                    marginBottom: "14px",
                  }}
                >
                  <div>
                    <span
                      style={{
                        color: "#6b675f",
                        fontFamily: '"DM Mono", monospace',
                        fontSize: "8px",
                        letterSpacing: "0.8px",
                      }}
                    >
                      SKILL EVIDENCE & DIAGNOSTICS
                    </span>
                    <h2
                      style={{
                        margin: "4px 0 0",
                        fontFamily: '"Fraunces", serif',
                        fontSize: "22px",
                        color: "#f3f1ea",
                      }}
                    >
                      {selectedSkill.name} — {selectedSkill.score}% Avg
                    </h2>
                  </div>

                  <button
                    type="button"
                    className="ai-secondary-btn"
                    onClick={() => setSelectedSkill(null)}
                  >
                    ✕ Close
                  </button>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(4, 1fr)",
                    gap: "8px",
                    marginBottom: "14px",
                  }}
                >
                  <div
                    style={{
                      padding: "10px",
                      border: "1px solid rgba(201, 162, 75, 0.12)",
                      background: "#171718",
                    }}
                  >
                    <div style={{ fontSize: "7.5px", color: "#6d6962", fontFamily: '"DM Mono", monospace' }}>
                      AVERAGE SCORE
                    </div>
                    <div style={{ fontSize: "18px", color: "#c9a24b", fontFamily: '"Fraunces", serif', marginTop: "3px" }}>
                      {selectedSkill.score}%
                    </div>
                  </div>
                  <div
                    style={{
                      padding: "10px",
                      border: "1px solid rgba(201, 162, 75, 0.12)",
                      background: "#171718",
                    }}
                  >
                    <div style={{ fontSize: "7.5px", color: "#6d6962", fontFamily: '"DM Mono", monospace' }}>
                      ATTEMPTS
                    </div>
                    <div style={{ fontSize: "18px", color: "#f3f1ea", fontFamily: '"Fraunces", serif', marginTop: "3px" }}>
                      {selectedSkill.attempts} Q{selectedSkill.attempts === 1 ? "" : "s"} ({selectedSkill.interviewCount} mock{selectedSkill.interviewCount === 1 ? "" : "s"})
                    </div>
                  </div>
                  <div
                    style={{
                      padding: "10px",
                      border: "1px solid rgba(201, 162, 75, 0.12)",
                      background: "#171718",
                    }}
                  >
                    <div style={{ fontSize: "7.5px", color: "#6d6962", fontFamily: '"DM Mono", monospace' }}>
                      RECENT TREND
                    </div>
                    <div
                      style={{
                        fontSize: "14px",
                        color:
                          selectedSkill.trend === "improving"
                            ? "#8ca783"
                            : selectedSkill.trend === "declining"
                            ? "#c87555"
                            : "#c9a24b",
                        marginTop: "5px",
                        textTransform: "capitalize",
                      }}
                    >
                      {selectedSkill.trend} ({selectedSkill.trendDelta >= 0 ? `+${selectedSkill.trendDelta}` : selectedSkill.trendDelta}%)
                    </div>
                  </div>
                  <div
                    style={{
                      padding: "10px",
                      border: "1px solid rgba(201, 162, 75, 0.12)",
                      background: "#171718",
                    }}
                  >
                    <div style={{ fontSize: "7.5px", color: "#6d6962", fontFamily: '"DM Mono", monospace' }}>
                      CONFIDENCE
                    </div>
                    <div style={{ fontSize: "14px", color: "#e9e6df", marginTop: "5px", textTransform: "uppercase" }}>
                      {selectedSkill.confidence}
                    </div>
                  </div>
                </div>

                {selectedSkill.recommendedPractice && (
                  <div
                    style={{
                      padding: "10px 12px",
                      border: "1px solid rgba(201, 162, 75, 0.22)",
                      background: "rgba(201, 162, 75, 0.05)",
                      marginBottom: "14px",
                      fontSize: "10px",
                      color: "#e9e6df",
                      lineHeight: 1.5,
                    }}
                  >
                    <strong style={{ color: "#c9a24b" }}>Recommended Practice: </strong>
                    {selectedSkill.recommendedPractice}
                  </div>
                )}

                {selectedSkill.commonMistakes?.length > 0 && (
                  <div style={{ marginBottom: "14px" }}>
                    <div
                      style={{
                        fontSize: "8px",
                        color: "#c87555",
                        fontFamily: '"DM Mono", monospace',
                        marginBottom: "6px",
                      }}
                    >
                      RECURRING MISTAKES & MISSING CONCEPTS
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      {selectedSkill.commonMistakes.map((m, idx) => (
                        <span
                          key={idx}
                          style={{
                            padding: "4px 8px",
                            border: "1px solid rgba(200, 117, 85, 0.3)",
                            background: "rgba(200, 117, 85, 0.08)",
                            color: "#e9e6df",
                            fontSize: "9px",
                          }}
                        >
                          {m.text} {m.count > 1 ? `(×${m.count})` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div
                    style={{
                      fontSize: "8px",
                      color: "#6b675f",
                      fontFamily: '"DM Mono", monospace',
                      marginBottom: "8px",
                    }}
                  >
                    EVALUATED QUESTIONS IN YOUR HISTORY ({selectedSkill.relatedQuestions?.length || 0})
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {(selectedSkill.relatedQuestions || []).map((q) => (
                      <div
                        key={q.referenceId}
                        style={{
                          padding: "10px 12px",
                          border: "1px solid rgba(201, 162, 75, 0.12)",
                          background: "#161617",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "12px",
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: "10.5px", color: "#f3f1ea", fontWeight: 500 }}>
                            Q#{q.questionNumber}: {q.questionText}
                          </div>
                          <div style={{ fontSize: "8.5px", color: "#77746d", marginTop: "3px" }}>
                            {q.interviewTitle} · Difficulty: {q.difficulty || "Medium"}
                            {q.mistakes?.[0] ? ` · Issue: ${q.mistakes[0]}` : ""}
                          </div>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 }}>
                          <strong style={{ color: "#c9a24b", fontSize: "12px" }}>{q.score}%</strong>
                          <button
                            type="button"
                            className="ai-secondary-btn"
                            onClick={() => {
                              setSelectedSkill(null);
                              handleOpenEvidence(q.reportUrl || q.sessionId, q.questionNumber);
                            }}
                          >
                            View Report →
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

        </section>

      </main>

    </div>
  );
}
