import "../../styles/AIInsights/SkillBreakdown.css";

export default function SkillBreakdown({
  insights,
  onSelectSkill,
  onOpenEvidence,
  onStartMock,
}) {
  const skills = insights?.skills || [];
  const interviewsCount = insights?.readiness?.interviewsAnalyzed || 0;
  const questionsCount = insights?.readiness?.questionsAnalyzed || 0;

  const strongestSkill = skills.length > 0 ? skills[0] : null;
  const weakestSkill =
    skills.length > 0 ? [...skills].sort((a, b) => a.score - b.score)[0] : null;

  return (
    <div className="skill-breakdown">

      <div className="skill-heading">

        <div>

          <span>PERFORMANCE ANALYSIS</span>

          <h2>Skill Breakdown</h2>

        </div>

        <p>
          {interviewsCount > 0
            ? `Based on ${questionsCount} evaluated question${
                questionsCount === 1 ? "" : "s"
              } across ${interviewsCount} completed mock interview${
                interviewsCount === 1 ? "" : "s"
              } · Click any skill to inspect questions & mistakes`
            : "Only evaluated skills are displayed — never shows unattempted topics as scored"}
        </p>

      </div>

      {skills.length === 0 ? (
        <div
          style={{
            padding: "28px 20px",
            border: "1px solid rgba(201, 162, 75, 0.12)",
            background: "#121213",
            textAlign: "center",
          }}
        >
          <div
            style={{
              fontFamily: '"Fraunces", serif',
              fontSize: "17px",
              color: "#f3f1ea",
              marginBottom: "6px",
            }}
          >
            No Evaluated Skills Recorded Yet
          </div>
          <p style={{ color: "#77746d", fontSize: "10px", marginBottom: "14px" }}>
            Complete a mock interview so Prepzo can evaluate your question-level performance across DSA, System Design, OOP, DBMS, and Behavioral dimensions.
          </p>
          <button
            type="button"
            className="ai-secondary-btn"
            onClick={() => onStartMock && onStartMock("DSA", "Software")}
          >
            + Start a Mock Interview
          </button>
        </div>
      ) : (
        <>
          <div className="skill-grid">

            {skills.map((skill) => (

              <div
                className="skill-card"
                key={skill.name}
                style={{ cursor: "pointer" }}
                onClick={() => onSelectSkill && onSelectSkill(skill)}
              >

                <div className="skill-card-top">

                  <div>

                    <h3>{skill.name}</h3>

                    <span>
                      {skill.level} · {skill.attempts} Q{skill.attempts === 1 ? "" : "s"} in {skill.interviewCount} mock{skill.interviewCount === 1 ? "" : "s"} · Confidence: {String(skill.confidence || "low").toUpperCase()}
                    </span>

                  </div>

                  <strong>
                    {skill.score}%
                  </strong>

                </div>


                <div className="skill-bar">

                  <div
                    className={`skill-bar-fill ${skill.type}`}
                    style={{
                      width: `${skill.score}%`,
                    }}
                  />

                </div>


                <div className="skill-card-bottom">

                  <span>
                    Recent: {skill.recentScore}% ({skill.trend === "improving" ? `+${skill.trendDelta}% improving` : skill.trend === "declining" ? `${skill.trendDelta}% declining` : "stable"})
                  </span>

                  <span style={{ color: "#c9a24b" }}>
                    Inspect {skill.attempts} Q{skill.attempts === 1 ? "" : "s"} →
                  </span>

                </div>

                {skill.commonMistakes?.[0] && (
                  <div
                    style={{
                      marginTop: "6px",
                      fontSize: "8px",
                      color: "#8d8981",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    Common gap: {skill.commonMistakes[0].text}
                  </div>
                )}

              </div>

            ))}

          </div>


          <div className="skill-summary">

            <div>

              <span>STRONGEST</span>

              <strong>
                {strongestSkill
                  ? `${strongestSkill.name} · ${strongestSkill.score}% (${strongestSkill.attempts} Q${strongestSkill.attempts === 1 ? "" : "s"})`
                  : "Not enough data"}
              </strong>

              {strongestSkill?.relatedQuestions?.[0] && (
                <div>
                  <button
                    type="button"
                    className="ai-evidence-link"
                    onClick={() =>
                      onOpenEvidence &&
                      onOpenEvidence(
                        strongestSkill.relatedQuestions[0].reportUrl ||
                          strongestSkill.relatedQuestions[0].sessionId,
                        strongestSkill.relatedQuestions[0].questionNumber
                      )
                    }
                  >
                    ↗ View highest-scoring report ({strongestSkill.relatedQuestions[0].interviewTitle})
                  </button>
                </div>
              )}

            </div>

            <div>

              <span>NEEDS ATTENTION</span>

              <strong>
                {weakestSkill
                  ? `${weakestSkill.name} · ${weakestSkill.score}% (${weakestSkill.attempts} Q${weakestSkill.attempts === 1 ? "" : "s"})`
                  : "Not enough data"}
              </strong>

              {weakestSkill?.relatedQuestions?.[0] && (
                <div>
                  <button
                    type="button"
                    className="ai-evidence-link"
                    onClick={() =>
                      onOpenEvidence &&
                      onOpenEvidence(
                        weakestSkill.relatedQuestions[0].reportUrl ||
                          weakestSkill.relatedQuestions[0].sessionId,
                        weakestSkill.relatedQuestions[0].questionNumber
                      )
                    }
                  >
                    ↗ Review question evaluation ({weakestSkill.relatedQuestions[0].interviewTitle})
                  </button>
                </div>
              )}

            </div>

          </div>
        </>
      )}

    </div>
  );
}
