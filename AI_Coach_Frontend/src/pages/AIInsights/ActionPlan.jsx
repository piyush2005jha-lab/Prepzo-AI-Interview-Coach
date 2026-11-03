import { useState } from "react";

import "../../styles/AIInsights/ActionPlan.css";

export default function ActionPlan({
  insights,
  onToggleTask,
  onRegeneratePlan,
  onOpenEvidence,
  onStartMock,
}) {
  const [filterStatus, setFilterStatus] = useState("all");
  const [regenerating, setRegenerating] = useState(false);

  const actionPlan = insights?.actionPlan || {};
  const allTasks = actionPlan.tasks || [];
  const completedCount = actionPlan.completedCount ?? allTasks.filter((t) => t.completed).length;
  const totalCount = actionPlan.totalCount ?? allTasks.length;

  const filteredTasks = allTasks.filter((t) => {
    if (filterStatus === "pending") return !t.completed;
    if (filterStatus === "completed") return Boolean(t.completed);
    return true;
  });

  const handleRegenerate = async () => {
    if (regenerating || !onRegeneratePlan) return;
    setRegenerating(true);
    try {
      await onRegeneratePlan();
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="action-plan">

      <div className="action-plan-heading">

        <div>

          <span>AI RECOMMENDATIONS</span>

          <h2>
            Your next best moves
          </h2>

        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: "8px",
          }}
        >
          <p>
            Focus on these persisted preparation tasks to improve your
            interview readiness ({completedCount}/{totalCount} completed).
          </p>

          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
            {["all", "pending", "completed"].map((st) => (
              <button
                key={st}
                type="button"
                className="ai-secondary-btn"
                style={{
                  borderColor:
                    filterStatus === st ? "#c9a24b" : "rgba(201, 162, 75, 0.2)",
                  background:
                    filterStatus === st ? "rgba(201, 162, 75, 0.16)" : "transparent",
                  textTransform: "uppercase",
                }}
                onClick={() => setFilterStatus(st)}
              >
                {st}
              </button>
            ))}

            <button
              type="button"
              className="ai-secondary-btn"
              disabled={regenerating}
              onClick={handleRegenerate}
            >
              {regenerating
                ? "Regenerating…"
                : actionPlan.hasNewDataSinceGenerated
                ? "↻ Refresh Plan (New Mock Data)"
                : "↻ Regenerate Plan"}
            </button>
          </div>
        </div>

      </div>


      {filteredTasks.length === 0 ? (
        <div
          style={{
            padding: "28px 20px",
            border: "1px solid rgba(201, 162, 75, 0.12)",
            background: "#121213",
            textAlign: "center",
          }}
        >
          <div
            style={{
              fontFamily: '"Fraunces", serif',
              fontSize: "17px",
              color: "#f3f1ea",
              marginBottom: "6px",
            }}
          >
            {allTasks.length === 0
              ? "No Action Plan Generated Yet"
              : `No ${filterStatus} tasks found`}
          </div>
          <p style={{ color: "#77746d", fontSize: "10px", marginBottom: "14px" }}>
            {allTasks.length === 0
              ? "Complete your first mock interview or select a Target Role in the Overview tab so Prepzo can generate your personalized preparation roadmap."
              : "Switch filters above to view all tasks in your roadmap."}
          </p>
          {allTasks.length === 0 && (
            <button
              type="button"
              className="ai-secondary-btn"
              onClick={() => onStartMock && onStartMock("DSA", "Software")}
            >
              + Start a Mock Interview
            </button>
          )}
        </div>
      ) : (
        <div className="recommendations">

          {filteredTasks.map((item, index) => {
            const priorityClass = String(item.priority || "MEDIUM").toLowerCase();
            return (
              <div
                className="recommendation"
                key={item.taskId || item.title || index}
                style={{
                  opacity: item.completed ? 0.72 : 1,
                }}
              >

                <div className="recommendation-number">
                  {String(index + 1).padStart(2, "0")}
                </div>


                <div className="recommendation-content">

                  <div className="recommendation-top">

                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span className={`priority ${priorityClass}`}>
                        {item.priority || "MEDIUM"}
                      </span>
                      <span className="ai-gold-pill">{item.topic}</span>
                      {item.source === "ai" && (
                        <span className="ai-gold-pill">AI GENERATED</span>
                      )}
                    </div>

                    <span className="recommendation-time">
                      {item.estimatedEffort}
                    </span>

                  </div>


                  <h3
                    style={{
                      textDecoration: item.completed ? "line-through" : "none",
                    }}
                  >
                    {item.title}
                  </h3>

                  <p>
                    {item.reason}
                  </p>

                  {item.suggestedResource && (
                    <p style={{ color: "#9c988f", marginTop: "4px" }}>
                      Suggested Activity: {item.suggestedResource}
                    </p>
                  )}

                  {item.evidenceRef?.sessionId && (
                    <div style={{ marginTop: "4px" }}>
                      <button
                        type="button"
                        className="ai-evidence-link"
                        style={{ marginTop: 0, border: "none", padding: 0 }}
                        onClick={() =>
                          onOpenEvidence &&
                          onOpenEvidence(
                            item.evidenceRef.reportUrl || item.evidenceRef.sessionId,
                            item.evidenceRef.questionNumber
                          )
                        }
                      >
                        ↗ Evidence: {item.evidenceRef.interviewTitle} (Q#{item.evidenceRef.questionNumber} · {item.evidenceRef.score}%)
                      </button>
                    </div>
                  )}

                  <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleTask && onToggleTask(item.taskId, !item.completed)
                      }
                    >
                      {item.completed ? "✓ Completed (Mark Pending)" : "Mark as Completed"}
                      <span>{item.completed ? "↺" : "✓"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onStartMock &&
                        onStartMock(item.practiceTrack || "DSA", item.practiceRole || "Software")
                      }
                    >
                      Practice {item.topic} Now
                      <span>→</span>
                    </button>
                  </div>

                </div>

              </div>
            );
          })}

        </div>
      )}

    </div>
  );
}
