import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  TrendingUp,
  Award,
  Target,
  Sparkles,
  CheckCircle,
  AlertCircle,
  Calendar,
} from "lucide-react";

const LandingTrajectoryChart = lazy(() => import("./LandingTrajectoryChart.jsx"));

const performanceTrendData = [
  { session: "Sess 1", score: 62 },
  { session: "Sess 2", score: 68 },
  { session: "Sess 3", score: 71 },
  { session: "Sess 4", score: 75 },
  { session: "Sess 5", score: 74 },
  { session: "Sess 6", score: 81 },
  { session: "Sess 7", score: 79 },
  { session: "Sess 8", score: 85 },
  { session: "Sess 9", score: 88 },
  { session: "Sess 10", score: 91 },
];

const skillScores = [
  { skill: "Data Structures & Algorithms", score: 89, color: "#C9A24B" },
  { skill: "Distributed System Design", score: 84, color: "#D4A84D" },
  { skill: "Concurrency & Low-Latency", score: 79, color: "#ECC876" },
  { skill: "STAR Behavioral / Leadership", score: 92, color: "#C9A24B" },
  { skill: "API Architecture & Security", score: 86, color: "#D4A84D" },
];

const mockHistorySample = [
  { title: "System Design: Distributed Cache", role: "Staff Engineer", score: 91, date: "Yesterday", status: "Strong Hire" },
  { title: "DSA: Dynamic Programming & Graphs", role: "Senior SWE", score: 88, date: "3 days ago", status: "Hire" },
  { title: "Behavioral: Conflict Resolution STAR", role: "Engineering Lead", score: 94, date: "Last week", status: "Exceptional" },
];

export default function AnalyticsSection() {
  const chartSlotRef = useRef(null);
  const [shouldLoadChart, setShouldLoadChart] = useState(false);

  useEffect(() => {
    const el = chartSlotRef.current;
    if (!el || shouldLoadChart) return;
    if (typeof IntersectionObserver === "undefined") {
      setShouldLoadChart(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoadChart(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoadChart]);

  return (
    <section id="analytics" className="prepzo-analytics-section">
      <div className="prepzo-analytics-container">
        {/* HEADER */}
        <div className="prepzo-analytics-header">
          <span className="prepzo-section-eyebrow">CONTINUOUS SKILL TELEMETRY</span>
          <h2 className="prepzo-section-title">
            Understand Your Performance. Improve With Evidence.
          </h2>
          <p className="prepzo-section-subtitle">
            Every practice session records micro-evaluations across speed, depth, correctness,
            and articulation. No guesswork—just precise indicators of where you excel and what needs polish.
          </p>
        </div>

        {/* DASHBOARD PREVIEW WRAPPER */}
        <div className="prepzo-analytics-board">
          <div className="prepzo-analytics-watermark">SAMPLE CANDIDATE DASHBOARD</div>

          {/* TOP ROW: READINESS KPI + PERFORMANCE TREND CHART */}
          <div className="prepzo-analytics-top-grid">
            {/* KPI CARD: OVERALL READINESS */}
            <div className="prepzo-analytics-kpi-card">
              <div className="prepzo-kpi-badge">
                <Target size={15} />
                <span>INTERVIEW READINESS</span>
              </div>

              <div className="prepzo-kpi-metric-wrap">
                <span className="prepzo-kpi-big-num">84%</span>
                <span className="prepzo-kpi-tier">Tier: Top 12% Candidate</span>
              </div>

              <p className="prepzo-kpi-description">
                Based on 10 completed mock interview sessions across DSA, System Design, and Behavioral rounds.
              </p>

              <div className="prepzo-kpi-velocity">
                <TrendingUp size={16} className="prepzo-icon-gold" />
                <span>+14% Readiness score increase over last 14 days</span>
              </div>
            </div>

            {/* PERFORMANCE TREND RECHARTS */}
            <div className="prepzo-analytics-chart-card">
              <div className="prepzo-chart-card-header">
                <div>
                  <h3 className="prepzo-chart-title">10-Session Performance Trajectory</h3>
                  <p className="prepzo-chart-subtitle">Rubric-evaluated score progression</p>
                </div>
                <span className="prepzo-chart-tag">Trend: +29 pts</span>
              </div>

              <div
                ref={chartSlotRef}
                className="prepzo-recharts-container"
                style={{ minHeight: 210 }}
              >
                {shouldLoadChart ? (
                  <Suspense fallback={<div style={{ height: 210 }} aria-hidden="true" />}>
                    <LandingTrajectoryChart data={performanceTrendData} />
                  </Suspense>
                ) : (
                  <div style={{ height: 210 }} aria-hidden="true" />
                )}
              </div>
            </div>
          </div>

          {/* MIDDLE ROW: SKILL BREAKDOWN + STRENGTHS & WEAKNESSES */}
          <div className="prepzo-analytics-mid-grid">
            {/* SKILL-WISE BARS */}
            <div className="prepzo-skill-bars-card">
              <h3 className="prepzo-mid-card-title">Skill-Wise Proficiency Index</h3>
              <p className="prepzo-mid-card-subtitle">Aggregated multi-topic competency benchmarks</p>

              <div className="prepzo-skill-list">
                {skillScores.map((item) => (
                  <div key={item.skill} className="prepzo-skill-row">
                    <div className="prepzo-skill-row-meta">
                      <span className="prepzo-skill-name">{item.skill}</span>
                      <span className="prepzo-skill-val">{item.score}%</span>
                    </div>
                    <div className="prepzo-skill-track">
                      <div
                        className="prepzo-skill-fill"
                        style={{ width: `${item.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* STRENGTHS & FOCUS AREAS */}
            <div className="prepzo-strengths-card">
              <h3 className="prepzo-mid-card-title">Strengths & High-Priority Focus</h3>
              <p className="prepzo-mid-card-subtitle">AI synthesis of recurring patterns</p>

              <div className="prepzo-feedback-blocks">
                <div className="prepzo-feedback-block prepzo-feedback-block--strong">
                  <div className="prepzo-block-badge">
                    <CheckCircle size={14} />
                    <span>VERIFIED STRENGTHS</span>
                  </div>
                  <ul className="prepzo-block-list">
                    <li>Dynamic Programming memoization & recurrence formulation</li>
                    <li>Distributed cache partition strategies & consistent hashing</li>
                    <li>Structured STAR behavioral storytelling under pressure</li>
                  </ul>
                </div>

                <div className="prepzo-feedback-block prepzo-feedback-block--focus">
                  <div className="prepzo-block-badge prepzo-block-badge--amber">
                    <AlertCircle size={14} />
                    <span>PRIORITY FOCUS AREAS</span>
                  </div>
                  <ul className="prepzo-block-list">
                    <li>Explicitly articulating space complexity for recursive stack frames</li>
                    <li>Specifying multi-region fallback degrade policies under split-brain</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM ROW: RECENT MOCK SESSIONS TABLE */}
          <div className="prepzo-history-preview-card">
            <div className="prepzo-history-header">
              <div className="prepzo-history-title-group">
                <Calendar size={16} className="prepzo-icon-gold" />
                <h3 className="prepzo-history-title">Recent Mock Interview Records</h3>
              </div>
              <span className="prepzo-history-badge">Sample Practice History</span>
            </div>

            <div className="prepzo-history-table">
              {mockHistorySample.map((session, i) => (
                <div key={i} className="prepzo-history-row">
                  <div className="prepzo-history-main">
                    <span className="prepzo-history-name">{session.title}</span>
                    <span className="prepzo-history-role">{session.role} · {session.date}</span>
                  </div>
                  <div className="prepzo-history-score-wrap">
                    <span className="prepzo-history-score">{session.score}/100</span>
                    <span className="prepzo-history-status">{session.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
