import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import "../../styles/dashboard/sidebar.css";

const NAV_ITEMS = [
  { label: "Dashboard", path: "/dashboard" },
  { label: "Interviews", path: "/interview" },
  { label: "Analytics", path: "/analytics" },
  { label: "Mock history", path: "/mock-history" },
  { label: "AI insights", path: "/ai-insights" },
  { label: "Achievements", path: "/achievements" },
  { label: "Resources", path: "/resources" },
  { label: "Settings", path: "/settings" },
];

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

export default function Sidebar({
  activeItem = "Dashboard",
  variant = "",
  user: propUser,
}) {
  const [user, setUser] = useState(() => propUser || getStoredUser());

  useEffect(() => {
    if (propUser) {
      setUser(propUser);
      return;
    }
    const syncHandler = () => {
      setUser(getStoredUser());
    };
    window.addEventListener("prepzo_user_updated", syncHandler);
    window.addEventListener("storage", syncHandler);
    return () => {
      window.removeEventListener("prepzo_user_updated", syncHandler);
      window.removeEventListener("storage", syncHandler);
    };
  }, [propUser]);

  const displayName = user?.name || "Candidate";
  const displayEmail = user?.email || "candidate@prepzo.io";
  const initials = getInitials(displayName);

  return (
    <aside className={`sidebar ${variant}`}>

      {/* BRAND */}
      <Link to="/dashboard" className="brand">
        <div className="mark">P</div>
        <h1>Prepzo</h1>
      </Link>

      {/* PROFILE */}
      <div className="profile">
        <div className="name">{displayName}</div>

        <div className="role">
          {user?.headline || "Software Engineering Track"}
        </div>

        <div className="plan">
          PRO MEMBER
        </div>
      </div>

      {/* NAVIGATION */}
      <nav>
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.label}
            to={item.path}
            className={`nav-item ${
              item.label === activeItem ? "active" : ""
            }`}
          >
            <span className="ic">
              {item.label === activeItem ? "◆" : "◇"}
            </span>

            {item.label}
          </Link>
        ))}
      </nav>

      {/* UPGRADE */}
      <div className="sidebar-foot">
        <p>
          Unlock video mocks, full heatmaps and unlimited sessions.
        </p>

        <button type="button">
          UPGRADE MEMBERSHIP
        </button>
      </div>

      {/* PROFILE FOOTER */}
      <div className="sidebar-user">
        <div className="sidebar-user-avatar">
          {initials}
        </div>

        <div className="sidebar-user-info">
          <strong>{displayName}</strong>
          <span>{displayEmail}</span>
        </div>

        <span className="sidebar-user-arrow">
          ⌄
        </span>
      </div>

    </aside>
  );
}
