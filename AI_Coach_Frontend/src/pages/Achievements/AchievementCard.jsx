export default function AchievementCard({ achievement, onSelect }) {
  const isUnlocked = Boolean(achievement.unlocked);
  const progressPercent = achievement.progress?.percent ?? (isUnlocked ? 100 : 0);
  const rarity = achievement.rarity || "Common";
  const rarityClass = `rarity-${String(rarity).toLowerCase()}`;

  return (
    <div
      className={`achievement-card ${
        isUnlocked ? "unlocked" : "locked"
      } ${rarityClass}`}
      onClick={() => onSelect && onSelect(achievement)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect && onSelect(achievement);
        }
      }}
    >

      <div className={`achievement-rarity-tag ${rarityClass}`}>
        {rarity}
      </div>

      <div className="achievement-icon">
        {achievement.icon}
      </div>

      <h3>{achievement.title}</h3>

      <p>{achievement.description}</p>

      {!isUnlocked && achievement.progress && (
        <div className="achievement-card-progress-wrap">
          <div className="achievement-card-progress-bar">
            <div
              className="achievement-card-progress-fill"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      <div
        className={`achievement-status ${
          isUnlocked ? "status-unlocked" : "status-locked"
        }`}
      >
        {isUnlocked
          ? "✓ Unlocked"
          : `🔒 ${achievement.progress?.progressText || "Locked"}`}
      </div>

      <span className="achievement-date">
        {isUnlocked
          ? achievement.earnedDate || achievement.date
          : achievement.progress?.remainingText || achievement.date}
      </span>

    </div>
  );
}
