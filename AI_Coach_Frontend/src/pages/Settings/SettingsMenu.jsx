const menuItems = [
  {
    label: "Profile",
    icon: "♙",
    sectionId: "section-profile",
  },
  {
    label: "Appearance",
    icon: "☼",
    sectionId: "section-appearance",
  },
  {
    label: "Notifications",
    icon: "♧",
    sectionId: "section-notifications",
  },
  {
    label: "Interview Preferences",
    icon: "◉",
    sectionId: "section-interview-preferences",
  },
  {
    label: "Account & Security",
    icon: "▣",
    sectionId: "section-security",
  },
  {
    label: "Data & Privacy",
    icon: "▤",
    sectionId: "section-data-privacy",
  },
  {
    label: "Billing & Subscription",
    icon: "□",
    sectionId: "section-billing",
  },
  {
    label: "Support",
    icon: "?",
    sectionId: "section-support",
  },
];

export default function SettingsMenu({
  activeSetting,
  setActiveSetting,
  onSectionClick,
}) {
  const handleClick = (item) => {
    setActiveSetting(item.label);
    if (onSectionClick) {
      onSectionClick(item.sectionId);
    } else {
      const el = document.getElementById(item.sectionId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  return (
    <aside className="settings-menu">
      <span className="settings-menu-label">
        SETTINGS
      </span>

      <div className="settings-menu-items">
        {menuItems.map((item) => (
          <button
            key={item.label}
            type="button"
            className={activeSetting === item.label ? "active" : ""}
            onClick={() => handleClick(item)}
          >
            <span className="settings-menu-icon">
              {item.icon}
            </span>

            <span>
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </aside>
  );
}
