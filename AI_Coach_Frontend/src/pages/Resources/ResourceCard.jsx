import { useNavigate } from "react-router-dom";
import "../../styles/Resources/ResourceCard.css";

export default function ResourceCard({ resource }) {
  const navigate = useNavigate();

  const handleOpenResource = () => {
    const slug = resource.slug || resource.id;
    const chapterParam =
      resource.started && resource.lastVisitedChapterId
        ? `?chapter=${encodeURIComponent(resource.lastVisitedChapterId)}`
        : "";
    navigate(`/resources/${slug}${chapterParam}`);
  };

  const hasProgress =
    typeof resource.progressPercent === "number" &&
    (resource.progressPercent > 0 || resource.started);

  return (
    <article className="resource-card">
      <div className="resource-card-top">
        <div className="resource-icon">{resource.icon}</div>

        <span className="resource-type">
          {resource.type}
          {hasProgress ? ` · ${resource.progressPercent}%` : ""}
        </span>
      </div>

      <div className="resource-card-content">
        <h3>{resource.title}</h3>

        <p>{resource.description}</p>

        <span className="resource-topics">{resource.topics}</span>
      </div>

      <div className="resource-card-footer">
        <div className="resource-meta">
          <span>{resource.level}</span>

          <span>◷ {resource.time}</span>

          {resource.totalChaptersCount || resource.totalChapters ? (
            <span>
              {resource.completedChaptersCount || 0}/
              {resource.totalChaptersCount || resource.totalChapters} ch
            </span>
          ) : null}
        </div>

        <button type="button" onClick={handleOpenResource}>
          {resource.completed
            ? "Review resource"
            : resource.started && resource.progressPercent > 0
            ? "Continue"
            : "Open resource"}
          <span>→</span>
        </button>
      </div>
    </article>
  );
}
