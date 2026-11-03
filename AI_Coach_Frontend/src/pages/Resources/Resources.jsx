import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import Sidebar from "../../components/dashboard/Sidebar";
import ResourceCard from "./ResourceCard";
import ResourceCategories from "./ResourceCategories";
import { apiRequest } from "../../services/api";

import {
  resources as initialResources,
  resourceCategories as initialCategories,
  featuredResource as initialFeatured,
} from "../../data/resourcesData";

import "../../styles/Resources/Resources.css";

export default function Resources() {
  const navigate = useNavigate();

  const [activeCategory, setActiveCategory] = useState("All Resources");
  const [search, setSearch] = useState("");
  const [resourceList, setResourceList] = useState(initialResources);
  const [categories, setCategories] = useState(initialCategories);
  const [featured, setFeatured] = useState(initialFeatured);
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem("token");
    const tzOffset = new Date().getTimezoneOffset();

    apiRequest(`/resources?tzOffset=${tzOffset}`, {
      token,
      signal: controller.signal,
    })
      .then((data) => {
        if (!data?.success) return;
        if (Array.isArray(data.resources) && data.resources.length > 0) {
          setResourceList(data.resources);
        }
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          setCategories(data.categories);
        }
        if (data.featuredResource) {
          setFeatured(data.featuredResource);
        }
        if (typeof data.streak === "number") {
          setStreak(data.streak);
        }
      })
      .catch(() => {
        // Keep fallback resource catalog if request is aborted or offline
      });

    return () => controller.abort();
  }, []);

  const filteredResources = useMemo(() => {
    const query = search.toLowerCase().trim();
    const terms = query ? query.split(/\s+/).filter(Boolean) : [];

    return resourceList.filter((resource) => {
      const categoryMatch =
        activeCategory === "All Resources" ||
        resource.category === activeCategory;
      if (!categoryMatch) return false;

      if (terms.length === 0) return true;

      const chapterSearchText = Array.isArray(resource.chapterTitles)
        ? resource.chapterTitles
            .map(
              (ch) =>
                `${ch.title || ""} ${
                  Array.isArray(ch.topicTitles) ? ch.topicTitles.join(" ") : ""
                }`
            )
            .join(" ")
        : "";

      const tagSearchText = Array.isArray(resource.tags)
        ? resource.tags.join(" ")
        : "";

      const haystack = [
        resource.title,
        resource.description,
        resource.topics,
        resource.category,
        resource.type,
        resource.level,
        tagSearchText,
        chapterSearchText,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return terms.every((term) => haystack.includes(term));
    });
  }, [activeCategory, search, resourceList]);

  const handleOpenPathTarget = (target) => {
    if (!target || !target.resourceSlug) {
      navigate("/resources/data-structures-and-algorithms");
      return;
    }
    const queryParam = target.chapterId
      ? `?chapter=${encodeURIComponent(target.chapterId)}`
      : "";
    navigate(`/resources/${target.resourceSlug}${queryParam}`);
  };

  const progressPct = Math.min(
    100,
    Math.max(0, Number(featured?.progress) || 0)
  );
  const ringDashOffset = Math.round(251 - (251 * progressPct) / 100);

  return (
    <div className="resources-page">
      <Sidebar activeItem="Resources" variant="mock-history-sidebar" />

      <main className="resources-main">
        {/* TOP BAR */}
        <header className="resources-topbar">
          <div />

          <div className="resources-topbar-right">
            <button
              type="button"
              className="resources-bell"
              aria-label="Notifications"
            >
              ♧
            </button>

            <div className="resources-streak">
              <span>Current streak</span>
              <strong>
                {streak} {streak === 1 ? "day" : "days"} 🔥
              </strong>
            </div>
          </div>
        </header>

        <section className="resources-content">
          {/* HEADER */}
          <div className="resources-header">
            <div>
              <h1>Resources</h1>

              <p>
                Curated resources to help you prepare smarter for interviews.
              </p>
            </div>

            <div className="resources-search">
              <span>⌕</span>

              <input
                type="text"
                placeholder="Search resources, chapters, topics..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>

          {/* FEATURED PERSONALIZED PREPARATION PATH */}
          <section className="featured-resource">
            <div className="featured-content">
              <span className="featured-label">{featured.type}</span>

              <h2>{featured.title}</h2>

              <p>{featured.description}</p>

              <div className="featured-tags">
                <span
                  role="button"
                  tabIndex={0}
                  style={{ cursor: "pointer" }}
                  title="Open recommended Focus resource & chapter"
                  onClick={() => handleOpenPathTarget(featured.focusTarget)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleOpenPathTarget(featured.focusTarget);
                    }
                  }}
                >
                  Focus: {featured.current} →
                </span>

                <span
                  role="button"
                  tabIndex={0}
                  style={{ cursor: "pointer" }}
                  title="Open recommended Next resource & chapter"
                  onClick={() => handleOpenPathTarget(featured.nextTarget)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleOpenPathTarget(featured.nextTarget);
                    }
                  }}
                >
                  Next: {featured.next} →
                </span>
              </div>
            </div>

            <div className="featured-progress">
              <div className="progress-ring">
                <svg viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    className="ring-background"
                  />

                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    className="ring-progress"
                    strokeDasharray="251"
                    strokeDashoffset={String(ringDashOffset)}
                  />
                </svg>

                <strong>{progressPct}%</strong>
              </div>

              <span>PATH COMPLETE</span>
            </div>
          </section>

          {/* CATEGORY FILTER */}
          <ResourceCategories
            categories={categories}
            activeCategory={activeCategory}
            setActiveCategory={setActiveCategory}
          />

          {/* LIBRARY TITLE */}
          <div className="resources-library-header">
            <div>
              <span>PREPZO LIBRARY</span>

              <h2>
                {activeCategory === "All Resources"
                  ? "Recommended resources"
                  : activeCategory}
              </h2>
            </div>

            <span className="resource-total">
              {filteredResources.length}{" "}
              {filteredResources.length === 1 ? "resource" : "resources"}
            </span>
          </div>

          {/* RESOURCE GRID */}
          <div className="resources-grid">
            {filteredResources.map((resource) => (
              <ResourceCard key={resource.id} resource={resource} />
            ))}
          </div>

          {/* EMPTY STATE */}
          {filteredResources.length === 0 && (
            <div className="resources-empty">
              <span>◇</span>

              <h3>No resources found</h3>

              <p>Try another search or category.</p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
