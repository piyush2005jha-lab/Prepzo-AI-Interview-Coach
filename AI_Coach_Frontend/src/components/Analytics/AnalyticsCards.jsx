import React, { useEffect, useState } from "react";
import { analyticsService } from "../../services/analyticsService";

export default function AnalyticsCards() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem("token");
        const data = await analyticsService.getOverview(token);
        const transformed = [
          {
            value: String(data.totalInterviews ?? "0"),
            label: "TOTAL\nINTERVIEWS",
            change: "",
            type: "default",
          },
          {
            value: data.avgScore != null ? `${data.avgScore}%` : "-",
            label: "AVG SCORE",
            change: "",
            type: "gold",
          },
          {
            value: data.bestScore != null ? `${data.bestScore}%` : "-",
            label: "BEST SCORE",
            change: "",
            type: "track",
          },
          {
            value: data.totalDuration != null ? `${data.totalDuration} min` : "-",
            label: "TOTAL DURATION",
            change: "",
            type: "gold",
          },
        ];
        setStats(transformed);
      } catch (e) {
        console.error(e);
        setError("Failed to load analytics.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <div className="analytics-cards loading">Loading…</div>;
  if (error) return <div className="analytics-cards error">{error}</div>;

  return (
    <div className="analytics-cards">
      {stats.map((stat) => (
        <div className={`analytics-stat-card ${stat.type}`} key={stat.label}>
          <strong>
            {stat.value.split("\n").map((line, index) => (
              <span key={index}>
                {line}
                {index !== stat.value.split("\n").length - 1 && <br />}
              </span>
            ))}
          </strong>

          <label>
            {stat.label.split("\n").map((line, index) => (
              <span key={index}>
                {line}
                {index !== stat.label.split("\n").length - 1 && <br />}
              </span>
            ))}
          </label>

          {stat.change && <small>{stat.change}</small>}
        </div>
      ))}
    </div>
  );
}
