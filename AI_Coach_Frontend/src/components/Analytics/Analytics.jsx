import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import AnalyticsHeader from "./AnalyticsHeader";
import AnalyticsCards from "./AnalyticsCards";
import PerformanceOverview from "./PerformanceOverview";
import CategoryBreakdown from "./CategoryBreakdown";
import ImprovementPlan from "./ImprovementPlan";
import WeakAreas from "./WeakAreas";
import InterviewStats from "./InterviewStats";
import { analyticsService } from "../../services/analyticsService";
import { apiRequest } from "../../services/api";

function getStoredUser() {
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function AnalyticsSidebar() {
  const [user, setUser] = useState(() => getStoredUser());

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;
    const controller = new AbortController();
    apiRequest("/users/profile", { token, signal: controller.signal })
      .then((res) => {
        if (res?.user) {
          setUser(res.user);
          try {
            localStorage.setItem("user", JSON.stringify(res.user));
          } catch {}
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          // Non-fatal sidebar profile refresh failure
        }
      });
    return () => controller.abort();
  }, []);

  const userName = user?.name || user?.username || "Candidate";
  const userSubtitle = user?.education || user?.targetRole || (user?.role ? `${user.role} Track` : "Engineering Track");

  const menu = [
    { label: "Dashboard", path: "/dashboard" },
    { label: "Interviews", path: "/interview" },
    { label: "Analytics", path: "/analytics" },
    { label: "Mock history", path: "/mock-history" },
    { label: "AI insights", path: "/ai-insights" },
    { label: "Achievements", path: "/achievements" },
    { label: "Resources", path: "/resources" },
    { label: "Settings", path: "/settings" },
  ];

  return (
    <aside className="analytics-sidebar">

      {/* BRAND */}
      <Link
        to="/dashboard"
        className="analytics-brand"
        style={{ textDecoration: "none", color: "inherit" }}
      >
        <div className="analytics-brand-logo">P</div>
        <span>Prepzo</span>
      </Link>


      {/* PROFILE */}
      <div className="analytics-profile">
        <h3>{userName}</h3>

        <p>{userSubtitle}</p>

        <div className="analytics-pro">
          PRO MEMBER
        </div>

        <div className="analytics-profile-line" />
      </div>


      {/* NAVIGATION */}
      <nav className="analytics-nav">

        {menu.map((item) => (
          <Link
            key={item.label}
            to={item.path}
            className={`analytics-nav-item ${
              item.label === "Analytics" ? "active" : ""
            }`}
            style={{ textDecoration: "none" }}
          >
            <span className="analytics-nav-icon">
              {item.label === "Analytics" ? "◆" : "◇"}
            </span>

            <span>{item.label}</span>
          </Link>
        ))}

      </nav>


      {/* SIDEBAR BOTTOM */}
      <div className="analytics-sidebar-bottom">
        <div className="analytics-sparkle">
          ✦
        </div>
      </div>

    </aside>
  );
}



function Copilot() {
  const navigate = useNavigate();
  const [insights, setInsights] = useState([]);
  const [questionTypes, setQuestionTypes] = useState([]);
  const [recommended, setRecommended] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [qtLoading, setQtLoading] = useState(true);
  const [recLoading, setRecLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("token");
    if (!token) {
      setInsightsLoading(false);
      setQtLoading(false);
      setRecLoading(false);
      return;
    }

    // Load AI insights, question types, and recommendation in parallel
    analyticsService.getInsights(token)
      .then((data) => { if (active) setInsights(Array.isArray(data) ? data : []); })
      .catch((e) => { if (active) { console.error("Insights error:", e); setInsights([]); } })
      .finally(() => { if (active) setInsightsLoading(false); });

    analyticsService.getQuestionTypes(token)
      .then((data) => { if (active) setQuestionTypes(Array.isArray(data) ? data : []); })
      .catch((e) => { if (active) { console.error("Question types error:", e); setQuestionTypes([]); } })
      .finally(() => { if (active) setQtLoading(false); });

    analyticsService.getRecommendedMock(token)
      .then((data) => { if (active) setRecommended(data); })
      .catch((e) => { if (active) console.error("Recommended mock error:", e); })
      .finally(() => { if (active) setRecLoading(false); });

    return () => { active = false; };
  }, []);

  const getInsightColor = (type) => {
    if (type === "green") return "green";
    if (type === "yellow") return "yellow";
    if (type === "red") return "red";
    return "green";
  };

  const handleStartRecommended = () => {
    if (recommended) {
      navigate("/interview/setup", {
        state: { track: recommended.track, difficulty: recommended.difficulty },
      });
    } else {
      navigate("/interview/setup");
    }
  };

  return (
    <aside className="analytics-copilot">

      {/* COPILOT USER */}
      <div className="copilot-user">

        <div className="copilot-avatar">
          P
        </div>

        <div>
          <h3>Prepzo Copilot</h3>

          <span>
            <i />
            {insightsLoading ? "Analyzing…" : "Insights ready"}
          </span>
        </div>

      </div>


      {/* AI INSIGHTS */}
      <div className="copilot-section">

        <div className="copilot-title">
          AI INSIGHTS
        </div>

        {insightsLoading ? (
          <p style={{ color: "#888", padding: "0.5rem" }}>Generating insights…</p>
        ) : insights.length === 0 ? (
          <p style={{ color: "#888", padding: "0.5rem" }}>Complete interviews to unlock AI insights.</p>
        ) : (
          insights.map((insight, idx) => (
            <div className={`copilot-card ${getInsightColor(insight.type)}`} key={idx}>

              <h4>
                <span>●</span>
                {insight.title}
              </h4>

              <p>
                {insight.description}
              </p>

            </div>
          ))
        )}

      </div>



      {/* TOP QUESTION TYPES */}
      <div className="copilot-section question-section">

        <div className="copilot-title">
          TOP QUESTION TYPES
        </div>

        {qtLoading ? (
          <p style={{ color: "#888", padding: "0.5rem" }}>Loading…</p>
        ) : questionTypes.length === 0 ? (
          <p style={{ color: "#888", padding: "0.5rem" }}>No question data yet.</p>
        ) : (
          questionTypes.slice(0, 3).map((qt) => (
            <div className="question-item" key={qt.number}>

              <div className="question-number">
                {qt.number}
              </div>

              <div>
                <strong>
                  {qt.title}
                </strong>

                <small>
                  {qt.meta}
                </small>
              </div>

            </div>
          ))
        )}

      </div>



      {/* RECOMMENDED NEXT */}
      <div className="copilot-section recommended-section">

        <div className="copilot-title">
          RECOMMENDED NEXT
        </div>


        <div className="recommendation">

          {recLoading ? (
            <p style={{ color: "#888" }}>Calculating recommendation…</p>
          ) : recommended ? (
            <>
              <p>
                Book a <b>{recommended.track} — {recommended.difficulty}</b> mock next.
              </p>

              <span>
                It targets your lowest-scoring pattern from recent sessions.
              </span>
            </>
          ) : (
            <>
              <p>
                Book a <b>General — Beginner</b> mock next.
              </p>
              <span>
                Start your first interview to get personalized recommendations.
              </span>
            </>
          )}

        </div>


        <button
          className="recommended-button"
          style={{ textDecoration: "none", cursor: "pointer" }}
          onClick={handleStartRecommended}
        >
          Start Recommended Mock
        </button>

      </div>

    </aside>
  );
}



export default function Analytics() {

  return (

    <div className="analytics-shell">

      {/* LEFT SIDEBAR */}
      <AnalyticsSidebar />


      {/* MAIN CONTENT */}
      <main className="analytics-content">


        {/* TOP HEADER + STAT CARDS */}
        <div className="analytics-top">

          <div className="analytics-top-header">
            <AnalyticsHeader />
          </div>


          <div className="analytics-top-cards">
            <AnalyticsCards />
          </div>

        </div>



        {/* MAIN ANALYTICS */}
        <div className="analytics-grid">

          <PerformanceOverview />

          <CategoryBreakdown />

          <ImprovementPlan />

          <InterviewStats />

          {/* WEAK AREAS / RECENT SESSIONS */}
          <WeakAreas />

        </div>

      </main>



      {/* RIGHT COPILOT */}
      <Copilot />

    </div>

  );
}
