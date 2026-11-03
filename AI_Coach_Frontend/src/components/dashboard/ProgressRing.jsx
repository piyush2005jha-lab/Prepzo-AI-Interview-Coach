import { useEffect, useState } from "react";
import "../../styles/dashboard/progressRing.css";

export default function ProgressRing({ stats }) {
  const [ringVal, setRingVal] = useState(0);
  const target = Math.max(0, Math.min(100, Math.round(stats?.readinessIndex ?? 0)));

  useEffect(() => {
    let raf;
    const start = performance.now();
    const duration = 1200;

    if (target === 0) {
      setRingVal(0);
      return;
    }

    function tick(now) {
      const p = Math.min((now - start) / duration, 1);
      setRingVal(Math.round(target * p));
      if (p < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  const deg = ringVal * 3.6;
  const ringStyle = {
    background: `conic-gradient(var(--brass) 0deg ${deg}deg, var(--line-strong) ${deg}deg 360deg)`,
  };

  const copyText = !stats || stats.interviewsDone === 0
    ? "Complete your first mock interview to compute your live readiness index across technical and behavioural competencies."
    : `Blended from accuracy, structure and confidence across your recent mocks — ${
        target >= 75
          ? "solid readiness for technical rounds."
          : target >= 50
          ? "steady progress across technical rounds."
          : "focus on key weak areas to improve score."
      }`;

  return (
    <div className="panel">
      <div className="panel-title">
        <h3>Readiness index</h3>
        <span>live</span>
      </div>
      <div className="ring-wrap">
        <div className="ring" style={ringStyle}>
          <div className="ring-inner">
            <span>{ringVal}</span>%
          </div>
        </div>
        <div className="ring-copy">
          <p>{copyText}</p>
        </div>
      </div>
    </div>
  );
}
