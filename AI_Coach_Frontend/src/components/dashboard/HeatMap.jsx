import { useRef, useState } from "react";
import "../../styles/dashboard/heatmap.css";

function generateFallback14Days() {
  const cells = [];
  const now = new Date();
  const startDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  startDay.setUTCDate(startDay.getUTCDate() - 13);

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  for (let i = 0; i < 14; i++) {
    const date = new Date(startDay.getTime() + i * 24 * 60 * 60 * 1000);
    const displayDate = `${dayLabels[date.getUTCDay()]}, ${monthNames[date.getUTCMonth()]} ${date.getUTCDate()}`;

    cells.push({
      date: date.toISOString().slice(0, 10),
      displayDate,
      skill: "No activity",
      acc: 0,
      count: 0,
      time: "0m",
      diff: "None",
      bg: "#1e1e20",
    });
  }
  return cells;
}

export default function Heatmap({ heatmapData, stats }) {
  const gridRef = useRef(null);
  const [tooltip, setTooltip] = useState(null);

  const cells = Array.isArray(heatmapData) && heatmapData.length === 14
    ? heatmapData
    : generateFallback14Days();

  const trackLabel = stats?.strongestTrack ? `${stats.strongestTrack} track` : "Software track";

  function handleEnter(e, cell) {
    if (!gridRef.current) return;
    const gridRect = gridRef.current.getBoundingClientRect();
    const cellRect = e.currentTarget.getBoundingClientRect();

    const tooltipWidth = 190;
    const tooltipHeight = 100;

    let left =
      cellRect.left -
      gridRect.left +
      cellRect.width / 2 -
      tooltipWidth / 2;

    let top =
      cellRect.top -
      gridRect.top -
      tooltipHeight -
      10;

    // Prevent left overflow
    if (left < 8) left = 8;

    // Prevent right overflow
    if (left + tooltipWidth > gridRect.width) {
      left = gridRect.width - tooltipWidth - 8;
    }

    // If no space above, show below
    if (top < 8) {
      top = cellRect.bottom - gridRect.top + 10;
    }

    setTooltip({
      ...cell,
      left,
      top,
    });
  }

  function handleLeave() {
    setTooltip(null);
  }

  return (
    <div className="panel">
      <div className="panel-title">
        <h3>Weakness heatmap</h3>
        <span>{trackLabel}</span>
      </div>

      <div className="heatgrid" ref={gridRef}>
        {cells.map((cell, idx) => (
          <div
            key={cell.date || idx}
            className="heat-cell"
            style={{ background: cell.bg }}
            onMouseEnter={(e) => handleEnter(e, cell)}
            onMouseLeave={handleLeave}
            aria-label={`${cell.displayDate || cell.date}: ${cell.count} sessions, ${cell.acc}% accuracy`}
          />
        ))}

        {tooltip && (
          <div
            className="tooltip show"
            style={{
              left: tooltip.left,
              top: tooltip.top,
            }}
          >
            <div className="tt-title">{tooltip.displayDate || tooltip.skill}</div>

            <div className="tt-row">
              <span>Accuracy</span>
              <b>{tooltip.acc}%</b>
            </div>

            <div className="tt-row">
              <span>Avg answer time</span>
              <b>{tooltip.time}</b>
            </div>

            <div className="tt-row">
              <span>Difficulty</span>
              <b>{tooltip.count > 0 ? `${tooltip.diff} (${tooltip.count})` : "No sessions"}</b>
            </div>
          </div>
        )}
      </div>

      <div className="heat-legend">
        {(stats?.topTopics && stats.topTopics.length > 0
          ? stats.topTopics
          : ["System Design", "Algorithms", "Architecture"]
        ).map((topicName) => (
          <span key={topicName}>{topicName}</span>
        ))}
      </div>
    </div>
  );
}
