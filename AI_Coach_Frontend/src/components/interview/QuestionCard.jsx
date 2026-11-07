import { Maximize2, Bookmark, Copy, Volume2, VolumeX } from "lucide-react";

export default function QuestionCard({
  questionNumber = 1,
  questionText = "Design a scalable system architecture.",
  category,
  topic,
  difficulty = "Medium",
  sourceLabel = "QUESTION BANK",
  hint = "Think about scalability, caching and database design.",
  expectedConcepts = [],
  companies = [],
  isSpeaking = false,
  onSpeakQuestion,
  onExpand,
  onBookmark,
  onCopy,
}) {
  const normSource = String(sourceLabel || "QUESTION BANK").toUpperCase();
  const badgeClass =
    normSource.includes("CURATED")
      ? "iv-badge-curated"
      : normSource.includes("AI")
      ? "iv-badge-ai"
      : "iv-badge-qb";

  const diffClass =
    difficulty?.toLowerCase() === "easy"
      ? "iv-diff-easy"
      : difficulty?.toLowerCase() === "hard"
      ? "iv-diff-hard"
      : "iv-diff-medium";

  return (
    <div className="iv-card">
      {/* Top Section */}
      <div className="iv-q-card-top">
        <div className="iv-q-left">
          <span className="iv-q-number">
            Question {String(questionNumber).padStart(2, "0")}
          </span>

          {/* Accurate Source Badge */}
          <span className={`iv-source-badge ${badgeClass}`}>
            {normSource}
          </span>

          {/* Difficulty Badge */}
          {difficulty && (
            <span className={`iv-diff-badge ${diffClass}`}>
              {difficulty}
            </span>
          )}

          {/* Category Pill */}
          {category && (
            <span className="iv-meta-pill iv-cat-pill">
              {category}
            </span>
          )}

          {/* Topic Pill */}
          {topic && topic !== "General" && (
            <span className="iv-meta-pill iv-topic-pill">
              {topic}
            </span>
          )}
        </div>

        <div className="iv-q-actions">
          {onSpeakQuestion && (
            <button
              type="button"
              className="iv-icon-btn"
              title={isSpeaking ? "Stop speech" : "Read question aloud"}
              onClick={onSpeakQuestion}
              style={{ color: isSpeaking ? "var(--iv-gold, #C89B3C)" : undefined }}
            >
              {isSpeaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          )}

          <button
            type="button"
            className="iv-icon-btn"
            title="Expand"
            onClick={onExpand}
          >
            <Maximize2 size={15} />
          </button>

          <button
            type="button"
            className="iv-icon-btn"
            title="Bookmark"
            onClick={onBookmark}
          >
            <Bookmark size={15} />
          </button>

          <button
            type="button"
            className="iv-icon-btn"
            title="Copy"
            onClick={onCopy}
          >
            <Copy size={15} />
          </button>
        </div>
      </div>

      {/* Question */}
      <div className="iv-q-text">{questionText}</div>

      {/* Companies if available */}
      {Array.isArray(companies) && companies.length > 0 && (
        <div className="iv-companies-row">
          <span className="iv-companies-label">Asked at:</span>
          {companies.slice(0, 5).map((comp) => (
            <span key={comp} className="iv-company-pill">
              {comp}
            </span>
          ))}
          {companies.length > 5 && (
            <span className="iv-company-more">+{companies.length - 5} more</span>
          )}
        </div>
      )}

      {/* Hint + Concepts */}
      <div className="iv-q-sub">
        <div className="iv-q-sub-block">
          <div className="iv-label">Hint & Evaluation Focus</div>
          <div className="iv-q-content">{hint}</div>
        </div>

        <div className="iv-q-sub-block">
          <div className="iv-label">Expected Concepts</div>
          <div className="iv-tag-row">
            {expectedConcepts.length > 0 ? (
              expectedConcepts.map((tag) => (
                <span key={tag} className="iv-tag">
                  {tag}
                </span>
              ))
            ) : (
              <span className="iv-tag">Architectural Reasoning</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
