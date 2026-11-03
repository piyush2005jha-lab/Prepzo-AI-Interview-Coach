import React, { useEffect, useState } from "react";
import { analyticsService } from "../../services/analyticsService";

export default function ImprovementPlan() {
  const [strengths, setStrengths] = useState([]);
  const [focusAreas, setFocusAreas] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const token = localStorage.getItem("token");
        const data = await analyticsService.getStrengthsWeaknesses(token);
        setStrengths(data.strengths || []);
        setFocusAreas(data.focusAreas || []);
      } catch (e) {
        console.error("Failed to load strengths/weaknesses:", e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <section className="analytics-panel improvement-panel">Loading…</section>;

  return (
    <section className="analytics-panel improvement-panel">
      <div className="panel-header">
        <h2>Strengths & Focus Areas</h2>
        <p>Based on AI review of your last 10 answers</p>
      </div>

      <div className="improvement-columns">
        <div>
          <h4 className="strength-heading">STRENGTHS</h4>

          {strengths.length === 0 ? (
            <p style={{ color: "#888", fontSize: "0.85rem" }}>Complete more interviews to identify strengths.</p>
          ) : (
            strengths.slice(0, 5).map((item) => (
              <div className="improvement-item" key={item}>
                <span className="green-dot" />
                <p>{item}</p>
              </div>
            ))
          )}
        </div>

        <div>
          <h4 className="focus-heading">FOCUS AREAS</h4>

          {focusAreas.length === 0 ? (
            <p style={{ color: "#888", fontSize: "0.85rem" }}>Complete more interviews to identify focus areas.</p>
          ) : (
            focusAreas.slice(0, 5).map((item) => (
              <div className="improvement-item" key={item}>
                <span className="red-dot" />
                <p>{item}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
