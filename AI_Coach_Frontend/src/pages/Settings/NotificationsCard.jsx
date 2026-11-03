import { useState, useEffect } from "react";
import { apiRequest } from "../../services/api";

const FREQUENCIES = ["Daily", "Weekly", "Real-time", "Never"];

export default function NotificationsCard({ initialData, onUpdated }) {
  const [notifications, setNotifications] = useState({
    mocks: true,
    performance: true,
    features: false,
    frequency: "Daily",
  });
  const [showFreqDropdown, setShowFreqDropdown] = useState(false);
  const [savingKey, setSavingKey] = useState(null);

  useEffect(() => {
    if (initialData) {
      setNotifications({
        mocks: initialData.mocks ?? true,
        performance: initialData.performance ?? true,
        features: initialData.features ?? false,
        frequency:
          initialData.frequency
            ? initialData.frequency.charAt(0).toUpperCase() + initialData.frequency.slice(1)
            : "Daily",
      });
    }
  }, [initialData]);

  const savePreferences = async (updated) => {
    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/settings/notifications", {
        method: "PUT",
        token,
        body: {
          mocks: updated.mocks,
          performance: updated.performance,
          features: updated.features,
          frequency: updated.frequency.toLowerCase(),
        },
      });
      if (res?.notifications && onUpdated) {
        onUpdated(res.notifications);
      }
    } catch {
      // Revert or show transient note
    } finally {
      setSavingKey(null);
    }
  };

  const toggle = (key) => {
    setSavingKey(key);
    const updated = {
      ...notifications,
      [key]: !notifications[key],
    };
    setNotifications(updated);
    savePreferences(updated);
  };

  const selectFrequency = (freq) => {
    setShowFreqDropdown(false);
    const updated = {
      ...notifications,
      frequency: freq,
    };
    setNotifications(updated);
    savePreferences(updated);
  };

  return (
    <section id="section-notifications" className="settings-card notifications-card">
      <div className="settings-card-heading">
        <div className="settings-card-icon">♧</div>

        <div>
          <h2>Notifications</h2>
          <p>Manage how you receive updates.</p>
        </div>
      </div>

      <div className="notification-list">
        <NotificationRow
          title="Mock reminders"
          description="Get reminded about your upcoming mocks"
          enabled={notifications.mocks}
          saving={savingKey === "mocks"}
          onClick={() => toggle("mocks")}
        />

        <NotificationRow
          title="Performance updates"
          description="Receive alerts about your performance insights"
          enabled={notifications.performance}
          saving={savingKey === "performance"}
          onClick={() => toggle("performance")}
        />

        <NotificationRow
          title="New features & tips"
          description="Updates about new features and preparation tips"
          enabled={notifications.features}
          saving={savingKey === "features"}
          onClick={() => toggle("features")}
        />
      </div>

      <div className="frequency-row" style={{ position: "relative" }}>
        <span>Notification frequency</span>

        <button
          type="button"
          className="select-button"
          onClick={() => setShowFreqDropdown((prev) => !prev)}
        >
          {notifications.frequency}
          <span>⌄</span>
        </button>

        {showFreqDropdown && (
          <div className="settings-dropdown-menu">
            {FREQUENCIES.map((freq) => (
              <button
                key={freq}
                type="button"
                className={`settings-dropdown-item ${
                  notifications.frequency === freq ? "active" : ""
                }`}
                onClick={() => selectFrequency(freq)}
              >
                {freq}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function NotificationRow({ title, description, enabled, onClick, saving }) {
  return (
    <div className="notification-row">
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>

      <button
        type="button"
        className={`toggle ${enabled ? "on" : ""}`}
        onClick={onClick}
        aria-label={`Toggle ${title}`}
        disabled={saving}
      >
        <span />
      </button>
    </div>
  );
}
