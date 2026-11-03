import { useEffect, useState } from "react";
import "../../styles/dashboard/stats.css";

function useCountUp(target, duration = 900) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    let raf;
    const targetNum = Number(target) || 0;
    if (targetNum === 0) {
      setValue(0);
      return;
    }

    const start = performance.now();
    function tick(now) {
      const p = Math.min((now - start) / duration, 1);
      setValue(Math.round(targetNum * p));
      if (p < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return value;
}

export default function Stats({ stats }) {
  const targetInterviews = stats?.interviewsDone ?? 0;
  const targetAvgScore = stats?.averageScore ?? 0;

  const interviewsDone = useCountUp(targetInterviews, 900);
  const avgScore = useCountUp(targetAvgScore, 900);

  const deltaWeek = stats?.completedThisWeekDelta || `+${stats?.completedThisWeek ?? 0} this week`;
  const deltaMonth = stats?.scoreDeltaMonth || "+0% this month";
  const strongestTrack = stats?.strongestTrack || "General";
  const deltaTrack = stats?.strongestTrackScore ? `${stats.strongestTrackScore}% avg` : "all-time best";
  const timePracticed = stats?.formattedTotalTime || "0m";
  const deltaWeeklyTime = stats?.formattedWeeklyTime || "+0h this week";

  return (
    <div className="stats">
      <div className="stat">
        <div className="lbl">
          <span className="ic">🎯</span>Interviews done
        </div>
        <div className="val">{interviewsDone}</div>
        <div className="delta">{deltaWeek}</div>
      </div>

      <div className="stat">
        <div className="lbl">
          <span className="ic">📈</span>Average score
        </div>
        <div className="val">{avgScore}%</div>
        <div className="delta">{deltaMonth}</div>
      </div>

      <div className="stat">
        <div className="lbl">
          <span className="ic">🏆</span>Strongest track
        </div>
        <div className="val" style={{ fontSize: "22px" }}>
          {strongestTrack}
        </div>
        <div className="delta">{deltaTrack}</div>
      </div>

      <div className="stat">
        <div className="lbl">
          <span className="ic">⏱</span>Time practiced
        </div>
        <div className="val">{timePracticed}</div>
        <div className="delta">{deltaWeeklyTime}</div>
      </div>
    </div>
  );
}
