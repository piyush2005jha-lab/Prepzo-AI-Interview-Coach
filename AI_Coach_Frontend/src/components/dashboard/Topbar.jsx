import "../../styles/dashboard/topbar.css";

function getTimeOfDayGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function Topbar({ user, stats }) {
  const greeting = getTimeOfDayGreeting();
  const firstName = user?.name ? user.name.trim().split(/\s+/)[0] : "Candidate";
  const streak = stats?.currentStreak ?? 0;
  const streakText = `${streak} ${streak === 1 ? "day" : "days"}`;
  const trackName = stats?.strongestTrack ? stats.strongestTrack.toLowerCase() : "software";
  const questionsCount = stats?.suggestedQuestionsCount ?? 14;
  const readinessIndex = stats?.readinessIndex ?? 0;

  return (
    <>
      <div className="topbar">
        <div>
          <div className="eyebrow">Today's session</div>
          <h1>{greeting}, {firstName}.</h1>
        </div>
        <div className="streak">
          Current streak
          <b>{streakText}</b>
        </div>
      </div>

      <div className="hero-sub">
        <p>
          Continue your <b>{trackName} interview</b> journey — AI generated{" "}
          <b>{questionsCount} new questions</b> based on your last mock.
        </p>
        <div className="ready-badge">
          <div className="n">{readinessIndex}%</div>
          <div className="t">ready for {stats?.strongestTrack || "SDE"} interviews</div>
        </div>
      </div>
    </>
  );
}
