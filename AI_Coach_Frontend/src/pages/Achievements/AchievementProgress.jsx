export default function AchievementProgress({ journeyProgress }) {
  const totalAchievements = journeyProgress?.totalAchievements ?? 0;
  const unlockedCount = journeyProgress?.unlockedCount ?? 0;
  const lockedCount = journeyProgress?.lockedCount ?? Math.max(0, totalAchievements - unlockedCount);
  const overallProgressPercent =
    typeof journeyProgress?.overallProgressPercent === "number"
      ? journeyProgress.overallProgressPercent
      : totalAchievements > 0
      ? Math.round((unlockedCount / totalAchievements) * 100)
      : 0;

  const nextMilestone = journeyProgress?.nextMilestone || null;
  const circumference = 264;
  const strokeDashoffset = Math.round(
    circumference - (circumference * overallProgressPercent) / 100
  );

  return (
    <section className="achievement-progress">

      <div className="progress-trophy">
        <div className="trophy-ring">
          <span>🏆</span>
        </div>

        <span className="spark spark-one">✦</span>
        <span className="spark spark-two">✦</span>
        <span className="spark spark-three">✦</span>
      </div>

      <div className="progress-content">

        <div className="eyebrow">
          YOUR PROGRESS
        </div>

        <h2>Interview journey</h2>

        <p className="progress-subtitle">
          {unlockedCount} of {totalAchievements} achievements unlocked
          {lockedCount > 0 ? ` · ${lockedCount} remaining` : " · All unlocked!"}
        </p>

        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${overallProgressPercent}%` }}
          />
        </div>

        {nextMilestone && (
          <p
            style={{
              marginTop: "9px",
              fontSize: "11px",
              color: "#b8b3a8",
            }}
          >
            <strong style={{ color: "#d6a52e" }}>Next milestone:</strong>{" "}
            {nextMilestone.title} ({nextMilestone.currentProgress}) —{" "}
            {nextMilestone.remainingRequirement}
          </p>
        )}

      </div>

      <div className="progress-divider" />

      <div className="overall-progress">

        <div className="progress-circle">
          <svg viewBox="0 0 100 100">
            <circle
              className="circle-bg"
              cx="50"
              cy="50"
              r="42"
            />

            <circle
              className="circle-value"
              cx="50"
              cy="50"
              r="42"
              style={{
                strokeDasharray: circumference,
                strokeDashoffset,
              }}
            />
          </svg>

          <div className="circle-text">
            <strong>{overallProgressPercent}%</strong>
          </div>
        </div>

        <span>Overall Progress</span>

      </div>

    </section>
  );
}
