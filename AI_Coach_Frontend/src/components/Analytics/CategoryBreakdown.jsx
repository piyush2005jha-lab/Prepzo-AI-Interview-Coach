import React, { useEffect, useState } from "react";
import { analyticsService } from "../../services/analyticsService";

export default function CategoryBreakdown() {
  const [skillBreakdown, setSkillBreakdown] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem("token");
        const data = await analyticsService.getTrackPerformance(token);
        setSkillBreakdown(data || []);
      } catch (e) {
        console.error("Failed to load track performance:", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <section className="analytics-panel category-panel">Loading…</section>;

  return (
    <section className="analytics-panel category-panel">
      <div className="panel-header">
        <h2>Skill Breakdown</h2>
        <p>By interview category</p>
      </div>

      <div className="category-list">
        {skillBreakdown.length === 0 ? (
          <p style={{ color: "#888", padding: "1rem" }}>No track data yet. Complete an interview to see your skill breakdown.</p>
        ) : (
          skillBreakdown.map((skill) => (
            <div className="category-item" key={skill.name}>
              <div className="category-info">
                <span>{skill.name}</span>
                <strong>{skill.score}%</strong>
              </div>

              <div className="category-bar">
                <div
                  className="category-fill"
                  style={{ width: `${skill.score}%` }}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
