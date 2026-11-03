import "../../styles/MockHistory/MockHistoryTable.css";

function getScoreClass(score, hasScore = true) {
  if (!hasScore || score === null || score === undefined) return "average";
  if (score >= 80) return "excellent";
  if (score >= 70) return "good";
  if (score >= 60) return "average";
  return "low";
}

export default function MockHistoryTable({
  mocks = [],
  onViewReport,
  emptyState,
}) {
  return (
    <div className="history-table-wrapper">

      <div className="history-table-head">
        <div>MOCK INTERVIEW</div>
        <div>ROLE</div>
        <div>SCORE</div>
        <div>DURATION</div>
        <div>DATE</div>
        <div>ACTION</div>
      </div>

      {mocks.length === 0 && emptyState && (
        <div className="history-empty-state">
          <div className="history-empty-title">{emptyState.title}</div>
          <p className="history-empty-desc">{emptyState.description}</p>
          {emptyState.actionLabel && emptyState.onAction && (
            <button
              type="button"
              className="history-empty-action"
              onClick={emptyState.onAction}
            >
              {emptyState.actionLabel}
            </button>
          )}
        </div>
      )}

      {mocks.map((mock) => {
        const hasScore =
          mock.hasScore !== false &&
          typeof mock.score === "number" &&
          !Number.isNaN(mock.score);
        const scoreClass = getScoreClass(mock.score, hasScore);
        const ringOffset = hasScore ? 113 - (113 * mock.score) / 100 : 113;

        return (
          <div className="history-row" key={mock.id}>

            <div className="mock-info">
              <div className={`mock-icon ${scoreClass}`}>
                {mock.icon}
              </div>

              <div className="mock-text-group">
                <div className="mock-title" title={mock.title}>
                  {mock.title}
                </div>

                <div className="mock-topics" title={mock.topics}>
                  {mock.topics}
                </div>
              </div>
            </div>

            <div className="role-cell">
              <span
                className={`role-badge ${String(mock.role || "software")
                  .toLowerCase()
                  .replace(/\s+/g, "-")}`}
                title={mock.role}
              >
                {mock.role}
              </span>
            </div>

            <div className="score-wrapper">

              <div className={`score-ring ${scoreClass}`}>
                <svg viewBox="0 0 44 44">
                  <circle
                    className="score-ring-bg"
                    cx="22"
                    cy="22"
                    r="18"
                  />

                  <circle
                    className="score-ring-progress"
                    cx="22"
                    cy="22"
                    r="18"
                    style={{
                      strokeDashoffset: ringOffset,
                    }}
                  />
                </svg>

                <span>{hasScore ? `${mock.score}%` : "—"}</span>
              </div>

              <span className={`score-text ${scoreClass}`}>
                {mock.rating}
              </span>

            </div>

            <div className="duration">
              <span>◷</span>
              {mock.duration}
            </div>

            <div className="date">
              <strong>{mock.date}</strong>
              <span>{mock.time}</span>
            </div>

            <div className="history-action">
              <button
                type="button"
                onClick={() => onViewReport && onViewReport(mock.id)}
              >
                View Report
              </button>

              <button
                type="button"
                className="more-button"
                aria-label="Open report"
                title="View full session report"
                onClick={() => onViewReport && onViewReport(mock.id)}
              >
                ⋮
              </button>
            </div>

          </div>
        );
      })}

    </div>
  );
}
