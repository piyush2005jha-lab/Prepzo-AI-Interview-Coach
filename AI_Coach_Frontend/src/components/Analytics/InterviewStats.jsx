import React, { useEffect, useState } from "react";
import { analyticsService } from "../../services/analyticsService";

export default function InterviewStats() {
  const [practiceStreak, setPracticeStreak] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem("token");
        // Build a 14-day streak from recent sessions
        const data = await analyticsService.getRecentSessions(token);
        const sessions = data || [];

        // Build a set of dates that have sessions
        const sessionDates = new Set();
        sessions.forEach((s) => {
          try {
            const d = new Date(s.date).toISOString().split("T")[0];
            sessionDates.add(d);
          } catch {}
        });

        // Build last 14 days streak
        const streak = [];
        for (let i = 13; i >= 0; i--) {
          const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000)
            .toISOString()
            .split("T")[0];
          if (sessionDates.has(d)) {
            // Check if it was a long session (>= 30 min) — approximate with score
            const matchSession = sessions.find((s) => {
              try {
                return new Date(s.date).toISOString().split("T")[0] === d;
              } catch {
                return false;
              }
            });
            const duration = parseInt(matchSession?.duration) || 0;
            streak.push(duration >= 30 ? "deep" : "light");
          } else {
            streak.push("none");
          }
        }
        setPracticeStreak(streak);
      } catch (e) {
        console.error("Failed to load practice streak:", e);
        // Fallback to empty streak
        setPracticeStreak(Array(14).fill("none"));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <section className="analytics-panel streak-panel">Loading…</section>;

  return (
    <section className="analytics-panel streak-panel">
      <div className="panel-header">
        <h2>Practice Streak</h2>
        <p>Last 14 days</p>
      </div>

      <div className="streak-container">
        <div className="streak-days">
          {practiceStreak.map((level, index) => (
            <div
              key={index}
              className={`streak-day ${level}`}
            />
          ))}
        </div>

        <div className="streak-legend">
          <span>
            <i className="none" />
            None
          </span>

          <span>
            <i className="light" />
            Light
          </span>

          <span>
            <i className="deep" />
            Deep session
          </span>
        </div>
      </div>
    </section>
  );
}
