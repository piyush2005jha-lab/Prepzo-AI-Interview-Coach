import {
  Sparkles,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Video,
  BarChart3,
  History,
  Lightbulb,
  Award,
  BookOpen,
  Settings,
} from "lucide-react";
import { Link } from "react-router-dom";

const NAV_ITEMS = [
  { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
  { label: "Interviews", path: "/interview", icon: Video },
  { label: "Analytics", path: "/analytics", icon: BarChart3 },
  { label: "Mock history", path: "/mock-history", icon: History },
  { label: "AI insights", path: "/ai-insights", icon: Lightbulb },
  { label: "Achievements", path: "/achievements", icon: Award },
  { label: "Resources", path: "/resources", icon: BookOpen },
  { label: "Settings", path: "/settings", icon: Settings },
];

export default function InterviewSidebar({
  userName = "Piyush Jha",
  userSub = "B.Tech · AI/ML specialisation",
  activeItem = "Interviews",
  isCollapsed = false,
  onToggleCollapse,
}) {
  return (
    <aside
      className={`iv-sidebar ${isCollapsed ? "iv-sidebar-collapsed" : ""}`}
      aria-label="Interview Navigation Sidebar"
    >
      {/* Brand & Collapse Toggle */}
      <div className="iv-brand-row">
        <div className="iv-brand">
          <div className="iv-brand-mark" title="Prepzo">
            P
          </div>
          {!isCollapsed && <div className="iv-brand-name">Prepzo</div>}
        </div>

        {typeof onToggleCollapse === "function" && (
          <button
            type="button"
            className="iv-sidebar-toggle-btn"
            onClick={onToggleCollapse}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
          </button>
        )}
      </div>

      {/* Profile */}
      <div className="iv-profile">
        {isCollapsed ? (
          <div className="iv-profile-avatar-compact" title={`${userName} (${userSub})`}>
            {userName
              .split(" ")
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </div>
        ) : (
          <>
            <div className="iv-profile-name">{userName}</div>
            <div className="iv-profile-sub">{userSub}</div>
            <div className="iv-pro-badge">PRO MEMBER</div>
          </>
        )}
      </div>

      {/* Navigation */}
      <nav className="iv-nav" aria-label="Main Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.label === activeItem;
          return (
            <Link
              key={item.label}
              to={item.path}
              className={`iv-nav-item ${isActive ? "active" : ""}`}
              title={isCollapsed ? item.label : undefined}
            >
              {isCollapsed ? (
                <Icon size={18} className="iv-nav-icon" />
              ) : (
                <>
                  <span className="iv-dot" />
                  <span className="iv-nav-label">{item.label}</span>
                </>
              )}
            </Link>
          );
        })}
      </nav>

      {/* AI Orb Footer */}
      <div className="iv-sidebar-footer">
        <div
          className={`iv-ai-orb ${isCollapsed ? "iv-ai-orb-compact" : ""}`}
          title="Prepzo AI Coach Active"
        >
          <Sparkles
            size={isCollapsed ? 15 : 20}
            color="#C89B3C"
            fill="#C89B3C"
          />
        </div>
      </div>
    </aside>
  );
}
