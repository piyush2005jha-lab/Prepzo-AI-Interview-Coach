import "../../styles/MockHistory/HistoryStats.css";

export default function HistoryStats({ computedStats, loading }) {
  const hasStats = Boolean(computedStats);
  const total = computedStats?.total ?? 0;
  const hasScore =
    computedStats?.avgScore !== null &&
    computedStats?.avgScore !== undefined;
  const strongestTrack = computedStats?.strongestTrack || null;
  const strongestScore = computedStats?.strongestTrackScore;

  const stats = [
    {
      label: "INTERVIEWS DONE",
      value: loading && !hasStats ? "—" : String(total),
      change:
        loading && !hasStats
          ? "loading..."
          : total === 0
          ? "no completed mocks"
          : computedStats?.thisWeekCount > 0
          ? `+${computedStats.thisWeekCount} this week`
          : "all time",
      icon: "▣",
    },
    {
      label: "AVERAGE SCORE",
      value:
        loading && !hasStats
          ? "—"
          : hasScore
          ? `${computedStats.avgScore}%`
          : "—",
      change:
        loading && !hasStats
          ? "loading..."
          : hasScore
          ? computedStats?.scoreDeltaMonth || "overall average"
          : "no evaluated mocks",
      icon: "↗",
    },
    {
      label: "STRONGEST TRACK",
      value:
        loading && !hasStats
          ? "—"
          : strongestTrack || "—",
      change:
        loading && !hasStats
          ? "loading..."
          : strongestTrack
          ? typeof strongestScore === "number"
            ? `${strongestScore}% avg`
            : "highest avg score"
          : "insufficient data",
      icon: "♛",
    },
    {
      label: "TIME PRACTICED",
      value:
        loading && !hasStats
          ? "—"
          : computedStats?.totalTime || (total === 0 ? "0m" : "—"),
      change:
        loading && !hasStats
          ? "loading..."
          : computedStats?.formattedWeeklyTime ||
            (total === 0 ? "no sessions yet" : "total duration"),
      icon: "◷",
    },
  ];

  return (
    <div className="history-stats">
      {stats.map((stat) => (
        <div className="history-stat" key={stat.label}>
          <div className="history-stat-icon">
            {stat.icon}
          </div>

          <div className="history-stat-content">
            <div className="history-stat-label">
              {stat.label}
            </div>

            <div className="history-stat-value">
              {stat.value}
            </div>

            <div className="history-stat-change">
              {stat.change}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
