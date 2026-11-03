export default function RecentMilestones({
  milestones = [],
  nextMilestone = null,
  onSelectAchievement,
  onViewAll,
}) {
  return (
    <aside className="recent-milestones">

      <div className="section-label">
        RECENT MILESTONES
      </div>

      <div className="milestone-list">

        {milestones.length === 0 ? (
          <div
            style={{
              padding: "18px 0",
              color: "#8b8780",
              fontSize: "12px",
              lineHeight: 1.5,
            }}
          >
            No milestones unlocked yet. Complete your first mock interview to start building your achievement timeline.
          </div>
        ) : (
          milestones.slice(0, 4).map((item, index) => (
            <div
              className="milestone-item"
              key={item.achievementId || item.number || index}
              style={{ cursor: onSelectAchievement ? "pointer" : "default" }}
              onClick={() =>
                onSelectAchievement && onSelectAchievement(item.achievementId)
              }
            >

              <div className="milestone-number">
                {item.number || String(index + 1).padStart(2, "0")}
              </div>

              <div className="milestone-icon">
                {item.icon}
              </div>

              <div className="milestone-content">
                <h4>{item.title}</h4>
                <p>{item.date}</p>
              </div>

              {index < milestones.slice(0, 4).length - 1 && (
                <div className="milestone-line" />
              )}

            </div>
          ))
        )}

      </div>

      {/* PHASE 14 — NEXT MILESTONE RECOMMENDATION */}
      <div className="next-milestone-box">
        {nextMilestone ? (
          <>
            <div className="next-milestone-header">
              <span>🔒 NEXT MILESTONE</span>
              <strong>{nextMilestone.rarity}</strong>
            </div>
            <h4>
              {nextMilestone.icon} {nextMilestone.title}
            </h4>
            <p>
              {nextMilestone.currentProgress} · {nextMilestone.remainingRequirement}
            </p>
          </>
        ) : (
          <>
            <div className="next-milestone-header">
              <span>🏆 ALL MILESTONES COMPLETED</span>
            </div>
            <h4>Every active achievement unlocked!</h4>
            <p>You have mastered all Prepzo interview milestones.</p>
          </>
        )}
      </div>

      <button
        type="button"
        className="view-achievements"
        onClick={() => onViewAll && onViewAll()}
      >
        View all achievements
        <span>↗</span>
      </button>

    </aside>
  );
}
