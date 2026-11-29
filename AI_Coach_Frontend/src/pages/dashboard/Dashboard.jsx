import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../../services/api";

import "../../styles/global.css";
import "../../styles/animations.css";
import "../../styles/dashboard/dashboard.css";

import Sidebar from "../../components/dashboard/Sidebar";
import Topbar from "../../components/dashboard/Topbar";
import Stats from "../../components/dashboard/Stats";
import ProgressRing from "../../components/dashboard/ProgressRing";
import HeatMap from "../../components/dashboard/HeatMap";
import ResumeCard from "../../components/dashboard/ResumeCard";
import WeeklyChart from "../../components/dashboard/WeeklyChart";
import InterviewCards from "../../components/dashboard/InterviewCards";

const ChatWidget = lazy(() => import("../../components/AI/ChatWidget"));

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchSummary = useCallback(async (isBackground = false) => {
    const token = localStorage.getItem("token");
    if (!token) return;

    if (isBackground) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const tzOffset = new Date().getTimezoneOffset();
      const data = await apiRequest(`/dashboard/summary?tzOffset=${tzOffset}`, { token });
      if (data?.success) {
        setSummary(data);
        setLastUpdated(new Date());
      } else {
        throw new Error(data?.message || "Failed to load dashboard summary");
      }
    } catch (err) {
      console.error("Dashboard fetch error:", err);
      setError(err.message || "Failed to sync dashboard data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchSummary(false);

    // Revalidate on tab focus
    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        fetchSummary(true);
      }
    }

    // Refresh listener for mutations
    function handleRefreshEvent() {
      fetchSummary(true);
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("dashboard:refresh", handleRefreshEvent);

    // Periodic lightweight polling every 60 seconds
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchSummary(true);
      }
    }, 60000);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("dashboard:refresh", handleRefreshEvent);
      clearInterval(interval);
    };
  }, [fetchSummary]);

  const user = summary?.user;
  const stats = summary?.stats;
  const heatmap = summary?.heatmap;
  const weeklyChart = summary?.weeklyChart;
  const trackMastery = summary?.trackMastery;
  const xpProgress = summary?.xpProgress;
  const starCount = summary?.starCount;
  const recentInterviews = summary?.recentInterviews || [];

  return (
    <>
      <Sidebar user={user} />

      <main className="dashboard-layout">
        <div className="dashboard-content">
          {error && (
            <div className="dashboard-error">
              <strong>Unable to sync live data:</strong>
              <span>{error}</span>
              <button type="button" onClick={() => fetchSummary(false)}>
                Try again
              </button>
            </div>
          )}

          <Topbar user={user} stats={stats} />

          <Stats stats={stats} />

          <section className="signature-row">
            <ProgressRing stats={stats} />
            <HeatMap heatmapData={heatmap} stats={stats} />
          </section>

          <section className="grid-main">
            <ResumeCard
              xpProgress={xpProgress}
              starCount={starCount}
              user={user}
            />
            <WeeklyChart weeklyChart={weeklyChart} />
          </section>

          <InterviewCards trackMastery={trackMastery} />

          {/* Recent Activity List when interviews exist */}
          {recentInterviews.length > 0 && (
            <div className="dashboard-recent">
              <div className="panel-title">
                <h3>Recent Completed Mocks</h3>
                <Link to="/mock-history">All records →</Link>
              </div>
              <div className="dashboard-recent-list">
                {recentInterviews.map((item) => (
                  <div className="dashboard-recent-row" key={item.id}>
                    <div>
                      <strong>{item.title}</strong>
                      <span>
                        {item.role} ·{" "}
                        {new Date(item.completedAt).toLocaleDateString(
                          "en-US",
                          { month: "short", day: "numeric", year: "numeric" }
                        )}{" "}
                        · {item.durationMinutes}m
                      </span>
                    </div>
                    <b>
                      {item.hasScore && typeof item.score === "number"
                        ? `${item.score}%`
                        : item.rating || "Not Evaluated"}
                    </b>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Floating AI Copilot */}
      <Suspense fallback={null}>
        <ChatWidget userName={user?.name || "Candidate"} />
      </Suspense>
    </>
  );
}
