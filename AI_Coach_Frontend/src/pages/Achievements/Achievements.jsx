import { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";

import AchievementCard from "./AchievementCard";
import AchievementProgress from "./AchievementProgress";
import RecentMilestones from "./RecentMilestones";

import { apiRequest } from "../../services/api";

import "../../styles/Achievements/Achievements.css";

function getInitials(name) {
  if (!name || typeof name !== "string") return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getStoredUser() {
  try {
    const raw = localStorage.getItem("user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function Achievements() {
  const [activeTab, setActiveTab] = useState("All");
  const [category, setCategory] = useState("All Categories");

  const [achievementData, setAchievementData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Selected achievement for detail modal (Phase 9)
  const [selectedAchievement, setSelectedAchievement] = useState(null);

  // Share status feedback (Phase 13)
  const [shareStatus, setShareStatus] = useState(null);
  const [sharingLoading, setSharingLoading] = useState(false);

  // Newly unlocked celebration toast queue (Phase 12)
  const [unlockToastQueue, setUnlockToastQueue] = useState([]);

  const gridSectionRef = useRef(null);

  const storedUser = getStoredUser();
  const displayName =
    achievementData?.user?.name || storedUser?.name || "Candidate";
  const displayEmail = storedUser?.email || "Authenticated Member";
  const displayRole =
    achievementData?.user?.targetRole ||
    storedUser?.headline ||
    "Software Engineering Track";
  const initials = getInitials(displayName);

  const fetchAchievements = useCallback(async (opts = {}) => {
    const token = localStorage.getItem("token");
    if (!token) {
      setError("Authentication required. Please sign in to view your achievements.");
      setLoading(false);
      return;
    }

    if (!opts.silent) {
      setLoading(true);
    }
    setError(null);

    try {
      const tzOffset = new Date().getTimezoneOffset();
      const params = new URLSearchParams({
        tzOffset: String(tzOffset),
      });

      const res = await apiRequest(`/achievements?${params.toString()}`, {
        token,
      });

      if (res?.success && res?.data) {
        setAchievementData(res.data);

        // If there are newly unlocked achievements that haven't been notified yet,
        // show the celebratory toast once and acknowledge them on the backend!
        const unnotified = res.data.unnotifiedUnlocks || [];
        if (unnotified.length > 0) {
          setUnlockToastQueue((prev) => {
            const existingIds = new Set(prev.map((p) => p.achievementId));
            const additions = unnotified.filter(
              (u) => !existingIds.has(u.achievementId)
            );
            return [...prev, ...additions];
          });

          // Persist notification acknowledgment so it never repeats on reload
          apiRequest("/achievements/notifications/ack", {
            method: "POST",
            token,
            body: {
              achievementIds: unnotified.map((u) => u.achievementId),
            },
          }).catch(() => {});
        }
      } else {
        throw new Error(res?.message || "Failed to load achievements.");
      }
    } catch (err) {
      setError(err.message || "Unable to load achievements.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAchievements();
  }, [fetchAchievements]);

  // Listen for interview completion, action plan updates, or tab focus
  useEffect(() => {
    function handleRefresh() {
      fetchAchievements({ silent: true });
    }
    window.addEventListener("dashboard:refresh", handleRefresh);
    window.addEventListener("focus", handleRefresh);
    return () => {
      window.removeEventListener("dashboard:refresh", handleRefresh);
      window.removeEventListener("focus", handleRefresh);
    };
  }, [fetchAchievements]);

  const allAchievements = achievementData?.achievements || [];

  const filteredAchievements = allAchievements.filter((achievement) => {
    const tabMatch =
      activeTab === "All" ||
      (activeTab === "Unlocked" && achievement.unlocked) ||
      (activeTab === "Locked" && !achievement.unlocked);

    if (!tabMatch) return false;

    if (category === "All Categories") return true;

    const normCat = category.toLowerCase();
    const itemCat = String(achievement.category || "").toLowerCase();
    const aliases = Array.isArray(achievement.categoryAliases)
      ? achievement.categoryAliases.map((a) => String(a).toLowerCase())
      : [];

    return itemCat === normCat || aliases.includes(normCat);
  });

  const handleOpenById = useCallback(
    (achievementId) => {
      const found = allAchievements.find(
        (a) => a.achievementId === achievementId || String(a.id) === String(achievementId)
      );
      if (found) {
        setShareStatus(null);
        setSelectedAchievement(found);
      }
    },
    [allAchievements]
  );

  const handleViewAllAchievements = useCallback(() => {
    setActiveTab("All");
    setCategory("All Categories");
    if (gridSectionRef.current) {
      gridSectionRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  // PHASE 13 — Share unlocked achievement (Native Web Share API + Clipboard / Card Download fallback)
  const handleShareAchievement = useCallback(async (achievement) => {
    if (!achievement?.unlocked) return;
    const token = localStorage.getItem("token");
    if (!token) return;

    setSharingLoading(true);
    setShareStatus(null);

    try {
      const res = await apiRequest(
        `/achievements/${encodeURIComponent(achievement.achievementId)}/share`,
        {
          method: "POST",
          token,
          body: {},
        }
      );

      const shareData = res?.data;
      const shareText =
        shareData?.shareText ||
        `🏆 Unlocked "${achievement.title}" (${achievement.rarity}) on Prepzo AI Interview Coach!`;

      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({
            title: `Prepzo Achievement: ${achievement.title}`,
            text: shareText,
          });
          setShareStatus("Shared successfully!");
          return;
        } catch (_shareIgnore) {
          // Fallback to clipboard if user cancels native share sheet
        }
      }

      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        setShareStatus("Achievement summary copied to clipboard!");
      } else {
        setShareStatus(shareText);
      }
    } catch (err) {
      setShareStatus(err.message || "Could not generate share card.");
    } finally {
      setSharingLoading(false);
    }
  }, []);

  // Download SVG/Canvas Achievement Card Image (Phase 13)
  const handleDownloadShareCard = useCallback((achievement) => {
    if (!achievement?.unlocked) return;
    const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="320" viewBox="0 0 600 320">
      <rect width="600" height="320" fill="#101010" stroke="#c29425" stroke-width="3"/>
      <rect x="16" y="16" width="568" height="288" fill="none" stroke="rgba(214,165,46,0.28)" stroke-width="1"/>
      <text x="40" y="54" fill="#d6a52e" font-family="Georgia, serif" font-size="18" font-weight="bold">PREPZO · AI INTERVIEW COACH</text>
      <text x="560" y="54" text-anchor="end" fill="#c29425" font-family="monospace" font-size="13">${achievement.rarity.toUpperCase()} ACHIEVEMENT</text>
      <text x="40" y="135" fill="#f4f1ea" font-family="Georgia, serif" font-size="34">${achievement.title}</text>
      <text x="40" y="175" fill="#aaa59d" font-family="sans-serif" font-size="16">${achievement.description}</text>
      <text x="40" y="235" fill="#d6a52e" font-family="sans-serif" font-size="15">✓ Unlocked on ${achievement.earnedDate || "Prepzo"}</text>
      <text x="40" y="270" fill="#77736d" font-family="sans-serif" font-size="13">Earned by ${displayName}</text>
    </svg>`;

    const blob = new Blob([svgContent], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `prepzo-achievement-${achievement.achievementId}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setShareStatus("Shareable achievement card downloaded!");
  }, [displayName]);

  const navItems = [
    { label: "Dashboard", path: "/dashboard", icon: "◇" },
    { label: "Interviews", path: "/interview", icon: "◇" },
    { label: "Analytics", path: "/analytics", icon: "◇" },
    { label: "Mock history", path: "/mock-history", icon: "◇" },
    { label: "AI insights", path: "/ai-insights", icon: "◇" },
    { label: "Achievements", path: "/achievements", icon: "◆" },
    { label: "Resources", path: "/resources", icon: "◇" },
    { label: "Settings", path: "/settings", icon: "◇" },
  ];

  const streakDays = achievementData?.streak?.currentStreak ?? 0;
  const activeToast = unlockToastQueue[0] || null;

  return (
    <div className="achievements-page">

      {/* ================= SIDEBAR ================= */}

      <aside className="achievements-sidebar">

        <div className="sidebar-logo">
          <div className="logo-box">P</div>
          <span>Prepzo</span>
        </div>


        <div className="sidebar-profile">

          <h3>{displayName}</h3>

          <p>
            {displayRole}
          </p>

          <span className="pro-member">
            PRO MEMBER
          </span>

        </div>


        <nav className="sidebar-nav">

          {navItems.map((item) => (

            <Link
              key={item.label}
              to={item.path}
              className={`sidebar-link ${
                item.label === "Achievements"
                  ? "active"
                  : ""
              }`}
            >

              <span className="nav-icon">
                {item.icon}
              </span>

              <span>{item.label}</span>

            </Link>

          ))}

        </nav>


        <div className="sidebar-bottom">

          <div className="upgrade-text">
            Unlock unlimited mocks, full heatmaps and
            unlimited sessions.
          </div>

          <button type="button" className="upgrade-button">
            UPGRADE MEMBERSHIP
          </button>


          <div className="sidebar-user">

            <div className="user-avatar">
              {initials}
            </div>

            <div>
              <strong>{displayName}</strong>
              <span>{displayEmail}</span>
            </div>

            <span className="user-arrow">⌄</span>

          </div>

        </div>

      </aside>


      {/* ================= MAIN ================= */}

      <main className="achievements-main">

        {/* TOP BAR */}

        <header className="achievements-topbar">

          <div />

          <div className="top-right">

            <span className="notification">
              ♧
            </span>

            <span className="streak-label">
              Current streak
            </span>

            <strong>
              {streakDays} {streakDays === 1 ? "day" : "days"} 🔥
            </strong>

          </div>

        </header>


        <div className="achievements-content">

          {/* CELEBRATORY UNLOCK NOTIFICATION BANNER / TOAST (PHASE 12) */}
          {activeToast && (
            <div className="achievement-unlock-toast" role="status" aria-live="polite">
              <div className="toast-icon">{activeToast.icon}</div>
              <div className="toast-body">
                <div className="toast-eyebrow">
                  🎉 ACHIEVEMENT UNLOCKED · {activeToast.rarity.toUpperCase()}
                </div>
                <h4>{activeToast.title}</h4>
                <p>{activeToast.unlockReason || activeToast.description}</p>
              </div>
              <div className="toast-actions">
                <button
                  type="button"
                  className="toast-btn-primary"
                  onClick={() => {
                    setSelectedAchievement(activeToast);
                    setUnlockToastQueue((prev) => prev.slice(1));
                  }}
                >
                  View Details
                </button>
                <button
                  type="button"
                  className="toast-btn-dismiss"
                  onClick={() => setUnlockToastQueue((prev) => prev.slice(1))}
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          {/* PAGE HEADER */}

          <section className="page-header">

            <div>
              <h1>Achievements</h1>

              <p>
                Track your interview journey and celebrate
                your milestones.
              </p>
            </div>

          </section>


          {/* PROGRESS HERO */}

          <AchievementProgress
            journeyProgress={achievementData?.journeyProgress}
          />


          {/* ACHIEVEMENTS SECTION */}

          <section className="achievements-section" ref={gridSectionRef}>

            <div className="section-title">
              ACHIEVEMENTS
            </div>


            <div className="achievement-toolbar">

              <div className="achievement-tabs">

                {["All", "Unlocked", "Locked"].map(
                  (tab) => (

                    <button
                      key={tab}
                      type="button"
                      className={
                        activeTab === tab
                          ? "tab active"
                          : "tab"
                      }
                      onClick={() => setActiveTab(tab)}
                    >
                      {tab}
                    </button>

                  )
                )}

              </div>


              <select
                aria-label="Filter achievements by category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value)
                }
              >

                <option value="All Categories">
                  All Categories
                </option>

                <option value="Interview">
                  Interview
                </option>

                <option value="Performance">
                  Performance
                </option>

                <option value="Streak">
                  Streak
                </option>

                <option value="Skills">
                  Skills
                </option>

                <option value="Learning">
                  Learning
                </option>

              </select>

            </div>


            {/* LOADING / ERROR STATES */}

            {loading && (
              <div className="achievements-empty-state" role="status">
                Evaluating your interview milestones, streaks, and skill achievements…
              </div>
            )}

            {!loading && error && (
              <div className="achievements-empty-state error" role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  className="view-achievements"
                  style={{ maxWidth: "180px", margin: "12px auto 0" }}
                  onClick={() => fetchAchievements()}
                >
                  Retry
                </button>
              </div>
            )}


            {/* ================= GRID + MILESTONES ================= */}

            {!loading && !error && (
              <div className="achievement-layout">

                {filteredAchievements.length === 0 ? (
                  <div className="achievements-empty-state">
                    <h3>No Matching Achievements</h3>
                    <p>
                      {activeTab === "Unlocked"
                        ? "You haven't unlocked any achievements in this category yet. Complete mock interviews to earn your first badge!"
                        : "No achievements match the selected filters."}
                    </p>
                    <button
                      type="button"
                      className="view-achievements"
                      style={{ maxWidth: "220px", margin: "14px auto 0" }}
                      onClick={handleViewAllAchievements}
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="achievement-grid">

                    {filteredAchievements.map(
                      (achievement) => (

                        <AchievementCard
                          key={achievement.achievementId || achievement.id}
                          achievement={achievement}
                          onSelect={(ach) => {
                            setShareStatus(null);
                            setSelectedAchievement(ach);
                          }}
                        />

                      )
                    )}

                  </div>
                )}


                {/* RECENT MILESTONES */}

                <RecentMilestones
                  milestones={achievementData?.recentMilestones || []}
                  nextMilestone={achievementData?.nextMilestone || null}
                  onSelectAchievement={handleOpenById}
                  onViewAll={handleViewAllAchievements}
                />

              </div>
            )}

          </section>

        </div>

        {/* ACHIEVEMENT DETAIL & SHARE MODAL (PHASES 9 & 13) */}
        {selectedAchievement && (
          <div
            className="achievement-modal-backdrop"
            onClick={() => setSelectedAchievement(null)}
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedAchievement.title} Details`}
          >
            <div
              className="achievement-modal-panel"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="achievement-modal-top">
                <span
                  className={`achievement-rarity-tag rarity-${String(
                    selectedAchievement.rarity || "Common"
                  ).toLowerCase()}`}
                >
                  {selectedAchievement.rarity} · {selectedAchievement.category}
                </span>
                <button
                  type="button"
                  className="achievement-modal-close"
                  onClick={() => setSelectedAchievement(null)}
                >
                  ✕
                </button>
              </div>

              <div className="achievement-modal-hero">
                <div
                  className={`achievement-icon ${
                    selectedAchievement.unlocked ? "" : "locked-icon"
                  }`}
                  style={{ marginBottom: 0 }}
                >
                  {selectedAchievement.icon}
                </div>
                <div>
                  <h2>{selectedAchievement.title}</h2>
                  <p>{selectedAchievement.description}</p>
                </div>
              </div>

              <div className="achievement-modal-meta-grid">
                <div className="achievement-modal-meta-box">
                  <span>STATUS</span>
                  <strong
                    style={{
                      color: selectedAchievement.unlocked
                        ? "#d6a52e"
                        : "#9d9991",
                    }}
                  >
                    {selectedAchievement.unlocked ? "✓ Unlocked" : "🔒 Locked"}
                  </strong>
                </div>

                <div className="achievement-modal-meta-box">
                  <span>
                    {selectedAchievement.unlocked ? "EARNED DATE" : "CURRENT PROGRESS"}
                  </span>
                  <strong>
                    {selectedAchievement.unlocked
                      ? selectedAchievement.earnedDateTime ||
                        selectedAchievement.earnedDate
                      : selectedAchievement.progress?.progressText}
                  </strong>
                </div>

                <div className="achievement-modal-meta-box">
                  <span>UNLOCK CONDITION</span>
                  <strong>{selectedAchievement.unlockCriteria}</strong>
                </div>

                <div className="achievement-modal-meta-box">
                  <span>
                    {selectedAchievement.unlocked
                      ? "ACCOMPLISHMENT"
                      : "NEXT STEP TO UNLOCK"}
                  </span>
                  <strong>
                    {selectedAchievement.unlocked
                      ? selectedAchievement.unlockReason ||
                        selectedAchievement.description
                      : selectedAchievement.progress?.remainingText}
                  </strong>
                </div>
              </div>

              {!selectedAchievement.unlocked && selectedAchievement.progress && (
                <div style={{ marginTop: "14px" }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "11px",
                      color: "#aaa59d",
                      marginBottom: "6px",
                    }}
                  >
                    <span>Progress toward unlock</span>
                    <strong>{selectedAchievement.progress.percent}%</strong>
                  </div>
                  <div className="progress-track" style={{ marginTop: 0 }}>
                    <div
                      className="progress-fill"
                      style={{
                        width: `${selectedAchievement.progress.percent}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* PHASE 13 — SHARE UNLOCKED ACHIEVEMENT */}
              {selectedAchievement.unlocked && (
                <div className="achievement-modal-share-bar">
                  <button
                    type="button"
                    className="view-achievements"
                    style={{ marginTop: 0, flex: 1 }}
                    disabled={sharingLoading}
                    onClick={() => handleShareAchievement(selectedAchievement)}
                  >
                    {sharingLoading ? "Preparing Share…" : "Share Achievement ↗"}
                  </button>
                  <button
                    type="button"
                    className="view-achievements"
                    style={{ marginTop: 0, flex: 1 }}
                    onClick={() => handleDownloadShareCard(selectedAchievement)}
                  >
                    Download Badge Card ↓
                  </button>
                </div>
              )}

              {shareStatus && (
                <div
                  style={{
                    marginTop: "10px",
                    fontSize: "11px",
                    color: "#d6a52e",
                    textAlign: "center",
                  }}
                >
                  {shareStatus}
                </div>
              )}
            </div>
          </div>
        )}

      </main>

    </div>
  );
}
