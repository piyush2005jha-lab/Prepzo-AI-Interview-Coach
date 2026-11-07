import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";

import Sidebar from "../../components/dashboard/Sidebar";

import HistoryStats from "./HistoryStats";
import HistoryFilters from "./HistoryFilters";
import MockHistoryTable from "./MockHistoryTable";

import { apiRequest } from "../../services/api";

import "../../styles/MockHistory/MockHistory.css";

const PAGE_SIZE = 7;

// ---------------------------------------------------------------------------
// Shape a raw API interview record into the flat shape the table expects
// ---------------------------------------------------------------------------
export function shapeInterview(item) {
  const rawDate = item.completedAt || item.createdAt;
  const dateObj = rawDate ? new Date(rawDate) : null;
  const isValidDate = dateObj && !Number.isNaN(dateObj.getTime());

  const topics =
    item.topicSummary ||
    (Array.isArray(item.topics) && item.topics.length > 0
      ? item.topics.join(", ")
      : String(item.topics || "General Technical Practice"));

  const role = String(item.role || item.track || "Software");
  let icon = "</>";
  const lowerRole = role.toLowerCase();
  if (lowerRole.includes("system")) icon = "SD";
  else if (lowerRole.includes("backend")) icon = "DB";
  else if (lowerRole.includes("dsa") || lowerRole.includes("algorithm")) icon = ">_";
  else if (lowerRole.includes("java")) icon = "JV";
  else if (lowerRole.includes("hr") || lowerRole.includes("behavior")) icon = "HR";

  const hasValidDuration =
    typeof item.durationMinutes === "number" &&
    !Number.isNaN(item.durationMinutes) &&
    item.durationMinutes > 0;
  const mins = hasValidDuration ? Math.round(item.durationMinutes) : null;
  const duration =
    mins !== null
      ? mins >= 60
        ? `${Math.floor(mins / 60)}h ${mins % 60 > 0 ? `${mins % 60}m` : ""}`.trim()
        : `${mins}m`
      : "—";

  const hasScore =
    item.hasScore !== false &&
    typeof item.score === "number" &&
    !Number.isNaN(item.score);

  return {
    id: item.id || item.sessionId || String(item._id),
    title: item.title || "Mock Interview",
    topics,
    role,
    track: item.track || role,
    score: hasScore ? Math.round(item.score) : null,
    hasScore,
    rating: hasScore ? item.rating || "Average" : "Unevaluated",
    duration,
    date: isValidDate
      ? dateObj.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "—",
    time: isValidDate
      ? dateObj.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "",
    icon,
    reportAvailable: item.reportAvailable !== false,
  };
}

export default function MockHistory() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeTab, setActiveTab] = useState("All Mocks");
  const [selectedRole, setSelectedRole] = useState("All Roles");

  // Real data state
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [computedStats, setComputedStats] = useState(null);

  // Pagination
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef(null);

  // Debounce search input and reset page to 1 on change
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(timer);
  }, [search]);

  const handleTabChange = useCallback((newTab) => {
    setActiveTab(newTab);
    setPage(1);
  }, []);

  const handleRoleChange = useCallback((newRole) => {
    setSelectedRole(newRole);
    setPage(1);
  }, []);

  const fetchInterviews = useCallback(
    async (pageNum = 1) => {
      const token = localStorage.getItem("token");
      if (!token) {
        setInterviews([]);
        setComputedStats(null);
        setError("Authentication required. Please sign in to view your mock history.");
        setLoading(false);
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqId = ++requestSeqRef.current;

      setLoading(true);
      setError(null);

      try {
        const tzOffset = new Date().getTimezoneOffset();
        const params = new URLSearchParams({
          page: String(pageNum),
          limit: String(PAGE_SIZE),
          tab: activeTab,
          search: debouncedSearch,
          role: selectedRole === "All Roles" ? "" : selectedRole,
          tzOffset: String(tzOffset),
        });

        const data = await apiRequest(`/mock-history?${params.toString()}`, {
          token,
          signal: controller.signal,
        });

        if (reqId !== requestSeqRef.current) return;

        const shaped = (data.interviews || []).map(shapeInterview);
        setInterviews(shaped);

        if (data.stats) {
          setComputedStats(data.stats);
        }

        const pagination = data.pagination || {};
        setTotalPages(Math.max(1, pagination.totalPages || 1));
        setPage(pagination.page || pageNum);
      } catch (err) {
        if (err.name === "AbortError" || reqId !== requestSeqRef.current) {
          return;
        }
        console.warn("MockHistory: could not fetch interviews from API:", err.message);
        setError(err.message || "Unable to load mock interview history.");
        setInterviews([]);
      } finally {
        if (reqId === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [activeTab, debouncedSearch, selectedRole]
  );

  useEffect(() => {
    fetchInterviews(page);
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchInterviews, page]);

  // Refresh when a new interview is completed
  useEffect(() => {
    function handleRefresh() {
      fetchInterviews(1);
    }
    window.addEventListener("dashboard:refresh", handleRefresh);
    return () => window.removeEventListener("dashboard:refresh", handleRefresh);
  }, [fetchInterviews]);

  const handleViewReport = useCallback(
    (sessionId) => {
      if (!sessionId) return;
      navigate(`/mock-history/${sessionId}/report`);
    },
    [navigate]
  );

  const hasAnyCompletedInterviews = (computedStats?.total ?? 0) > 0;
  const isFiltered =
    Boolean(debouncedSearch) ||
    activeTab !== "All Mocks" ||
    selectedRole !== "All Roles";

  const emptyState = !hasAnyCompletedInterviews
    ? {
        title: "No Completed Mock Interviews Yet",
        description:
          "Complete your first AI-powered mock interview to track your scores, duration, and detailed session evaluations here.",
        actionLabel: "+ Start Your First Mock",
        onAction: () => navigate("/interview/setup"),
      }
    : isFiltered
    ? {
        title: "No Matching Mock Interviews",
        description: `No completed interviews matched "${
          debouncedSearch || activeTab
        }"${selectedRole !== "All Roles" ? ` in ${selectedRole}` : ""}.`,
        actionLabel: "Reset Search & Filters",
        onAction: () => {
          setSearch("");
          setDebouncedSearch("");
          setActiveTab("All Mocks");
          setSelectedRole("All Roles");
          setPage(1);
        },
      }
    : {
        title: "No Interviews Found",
        description: "No completed interview sessions are available on this page.",
      };

  const streakDays = computedStats?.currentStreak ?? 0;

  return (
    <div className="mock-history-shell">

      {/* =========================
          SIDEBAR
      ========================= */}

      <Sidebar
        activeItem="Mock history"
        variant="mock-history-sidebar"
      />


      {/* =========================
          MAIN
      ========================= */}

      <main className="mock-history-main">

        {/* TOP BAR */}

        <header className="mock-history-topbar">

          <div />

          <div className="mock-history-topbar-right">

            <button
              type="button"
              className="notification-button"
              aria-label="Notifications"
            >
              ♧
              <span />
            </button>

            <div className="streak-small">
              <span>Current streak</span>
              <strong>
                {streakDays} {streakDays === 1 ? "day" : "days"} 🔥
              </strong>
            </div>

          </div>

        </header>


        {/* CONTENT */}

        <section className="mock-history-content">

          {/* PAGE HEADER */}

          <div className="history-page-header">

            <div className="history-title-block">
              <h1>Mock History</h1>

              <p>
                Review your past mock interviews and
                track your progress over time.
              </p>
            </div>


            <div className="history-header-actions">

              <div className="history-search">

                <span>⌕</span>

                <input
                  type="text"
                  placeholder="Search mocks..."
                  aria-label="Search mocks"
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                />

              </div>


              <button
                type="button"
                className="new-mock-button"
                onClick={() => navigate("/interview/setup")}
              >
                <span>+</span>
                New Mock
              </button>

            </div>

          </div>


          {/* STATS */}

          <HistoryStats
            computedStats={computedStats}
            loading={loading}
          />


          {/* FILTERS */}

          <HistoryFilters
            activeTab={activeTab}
            setActiveTab={handleTabChange}
            selectedRole={selectedRole}
            setSelectedRole={handleRoleChange}
          />

          {/* LOADING / ERROR STATES */}

          {loading && (
            <div
              style={{
                color: "#c9a24b",
                padding: "32px 0",
                textAlign: "center",
                fontSize: "10px",
                border: "1px solid rgba(201, 162, 75, 0.10)",
                background: "#121213",
              }}
              role="status"
            >
              Loading your interview history…
            </div>
          )}

          {!loading && error && (
            <div
              style={{
                color: "#c87555",
                padding: "24px",
                textAlign: "center",
                border: "1px solid rgba(200, 117, 85, 0.25)",
                background: "#121213",
                fontSize: "10px",
              }}
              role="alert"
            >
              <div style={{ marginBottom: "8px", color: "#f3f1ea", fontSize: "12px" }}>
                Unable to load interview history
              </div>
              <div style={{ marginBottom: "12px", color: "#8d8981" }}>
                {error}
              </div>
              <button
                type="button"
                onClick={() => fetchInterviews(page)}
                style={{
                  height: "26px",
                  padding: "0 12px",
                  border: "1px solid #c9a24b",
                  background: "transparent",
                  color: "#c9a24b",
                  fontSize: "8.5px",
                  cursor: "pointer",
                }}
              >
                Retry
              </button>
            </div>
          )}

          {/* TABLE */}

          {!loading && !error && (
            <MockHistoryTable
              mocks={interviews}
              onViewReport={handleViewReport}
              emptyState={emptyState}
            />
          )}


          {/* PAGINATION */}

          {!loading && !error && (
            <div className="history-pagination">

              <button
                type="button"
                aria-label="Previous page"
                onClick={() => page > 1 && setPage(page - 1)}
                disabled={page <= 1}
              >
                ‹
              </button>

              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={p === page ? "active" : ""}
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              ))}

              <button
                type="button"
                aria-label="Next page"
                onClick={() => page < totalPages && setPage(page + 1)}
                disabled={page >= totalPages}
              >
                ›
              </button>

            </div>
          )}

        </section>

      </main>

    </div>
  );
}
