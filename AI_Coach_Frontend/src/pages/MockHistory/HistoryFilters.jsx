import "../../styles/MockHistory/HistoryFilters.css";

export default function HistoryFilters({
  activeTab,
  setActiveTab,
  selectedRole = "All Roles",
  setSelectedRole,
}) {
  const tabs = [
    "All Mocks",
    "Recent",
    "High Score",
    "Low Score",
  ];

  return (
    <div className="history-filter-area">

      <div className="history-tabs">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            className={`history-tab ${
              activeTab === tab ? "active" : ""
            }`}
            onClick={() => setActiveTab(tab)}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="history-filter-right">

        <div className="history-select">
          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole && setSelectedRole(e.target.value)}
            aria-label="Filter by role"
          >
            <option value="All Roles">All Roles</option>
            <option value="Software">Software</option>
            <option value="Frontend">Frontend</option>
            <option value="Backend">Backend</option>
            <option value="Full Stack">Full Stack</option>
            <option value="DSA">DSA</option>
            <option value="System Design">System Design</option>
            <option value="HR">HR</option>
          </select>
        </div>

        <button
          type="button"
          className="history-filter-button"
          aria-label="Reset filters"
          title="Reset filters"
          onClick={() => {
            setActiveTab("All Mocks");
            if (setSelectedRole) setSelectedRole("All Roles");
          }}
        >
          ◇
        </button>

      </div>
    </div>
  );
}
