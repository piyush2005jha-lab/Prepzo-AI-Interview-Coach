import React, { useEffect, useState } from "react";
import { analyticsService } from "../../services/analyticsService";

export default function SkillRadar() {
  const [avgScore, setAvgScore] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem("token");
        const data = await analyticsService.getOverview(token);
        setAvgScore(data.avgScore);
      } catch (e) {
        console.error("Failed to load radar data:", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  return (
    <div className="skill-radar-placeholder">
      <div className="radar-ring ring-one" />
      <div className="radar-ring ring-two" />
      <div className="radar-ring ring-three" />

      <div className="radar-center">
        {loading ? "…" : avgScore != null ? `${avgScore}%` : "-"}
      </div>
    </div>
  );
}
