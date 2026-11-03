import React, { useEffect, useState } from "react";
import { analyticsService } from "../../services/analyticsService";

export default function AnalyticsHeader() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem("token");
        const data = await analyticsService.getOverview(token);
        setOverview(data);
      } catch (e) {
        console.error("Failed to load header overview:", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const totalInterviews = overview?.totalInterviews ?? 0;
  const sessionsText = `${totalInterviews} sessions logged`;

  return (
    <header className="analytics-header">
      <div className="analytics-heading">
        <div className="analytics-breadcrumb">
          Analytics <span>/</span>{" "}
          <b>Performance Overview</b>
        </div>

        <h1>
          Your Interview
          <br />
          Analytics
        </h1>

        <div className="analytics-filters">
          <button>Last 30 Days</button>

          <span className="month-growth">
            {loading ? "—" : totalInterviews > 0 ? `▲ ${totalInterviews} total` : "No data yet"}
          </span>

          <span className="sessions-badge">
            {loading ? "Loading…" : sessionsText}
          </span>
        </div>
      </div>
    </header>
  );
}
