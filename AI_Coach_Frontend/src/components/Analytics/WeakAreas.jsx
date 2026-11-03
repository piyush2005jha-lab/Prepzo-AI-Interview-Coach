import React, { useEffect, useState } from "react";
import { analyticsService } from "../../services/analyticsService";

export default function WeakAreas() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem("token");
        const data = await analyticsService.getRecentSessions(token);
        setSessions(data || []);
      } catch (e) {
        console.error("Failed to load recent sessions:", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const getScoreType = (score) => {
    if (score >= 80) return "good";
    if (score >= 60) return "average";
    return "bad";
  };

  const formatDate = (dateStr) => {
    try {
      return new Date(dateStr).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  if (loading) return <section className="analytics-panel recent-sessions">Loading…</section>;

  return (
    <section className="analytics-panel recent-sessions">
      <div className="panel-header">
        <h2>Recent Sessions</h2>
        <p>Your last 5 mock interviews</p>
      </div>

      <div className="sessions-table">
        <div className="sessions-head">
          <span>SESSION</span>
          <span>TRACK</span>
          <span>DATE</span>
          <span>DURATION</span>
          <span>SCORE</span>
        </div>

        {sessions.length === 0 ? (
          <div style={{ padding: "1.5rem", color: "#888", textAlign: "center" }}>
            No completed interviews yet. Start a mock interview to see your sessions here.
          </div>
        ) : (
          sessions.map((session) => (
            <div className="session-row" key={session.session + session.date}>
              <strong>{session.session}</strong>

              <span className="track-badge">
                {session.track}
              </span>

              <span>{formatDate(session.date)}</span>

              <span>{session.duration}</span>

              <span
                className={`session-score ${getScoreType(session.score)}`}
              >
                {session.score}%
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
