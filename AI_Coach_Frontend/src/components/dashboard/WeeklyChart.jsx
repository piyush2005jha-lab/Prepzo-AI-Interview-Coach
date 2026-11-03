import "../../styles/dashboard/weeklyChart.css";

const DEFAULT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DEFAULT_POINTS = [
  { x: 10, y: 105, delay: "1.4s" },
  { x: 60, y: 105, delay: "1.45s" },
  { x: 110, y: 105, delay: "1.5s" },
  { x: 160, y: 105, delay: "1.55s" },
  { x: 210, y: 105, delay: "1.6s" },
  { x: 260, y: 105, delay: "1.65s" },
  { x: 310, y: 105, delay: "1.7s" },
];

export default function WeeklyChart({ weeklyChart }) {
  const points = weeklyChart?.points && weeklyChart.points.length === 7
    ? weeklyChart.points
    : DEFAULT_POINTS;

  const days = weeklyChart?.days && weeklyChart.days.length === 7
    ? weeklyChart.days
    : DEFAULT_DAYS;

  const miniStats = weeklyChart?.miniStats || {
    avgScore: 0,
    bestDay: 0,
    totalSessions: 0,
  };

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div className="panel">
      <div className="panel-title">
        <h3>Weekly progress</h3>
        <span>This week</span>
      </div>

      <svg className="linechart" viewBox="0 0 320 120" preserveAspectRatio="none">
        <polyline points={polylinePoints} fill="none" stroke="#c9a24b" strokeWidth="2" />
        {points.map((p, idx) => (
          <circle
            key={`${p.x}-${p.y}-${idx}`}
            cx={p.x}
            cy={p.y}
            r="3"
            fill="#c9a24b"
            style={{ animationDelay: p.delay }}
          />
        ))}
      </svg>

      <div className="chart-labels">
        {days.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>

      <div className="mini-stats">
        <div className="mini-stat">
          <div className="v">{miniStats.avgScore}%</div>
          <div className="l">Avg score</div>
        </div>
        <div className="mini-stat">
          <div className="v">{miniStats.bestDay}%</div>
          <div className="l">Best day</div>
        </div>
        <div className="mini-stat">
          <div className="v">{miniStats.totalSessions}</div>
          <div className="l">Sessions</div>
        </div>
      </div>
    </div>
  );
}
