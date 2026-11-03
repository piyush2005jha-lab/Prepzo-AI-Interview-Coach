import { useState } from "react";
import { apiRequest } from "../../services/api";

export default function SessionsModal({ sessions = [], onClose, onSessionsChanged }) {
  const [sessionList, setSessionList] = useState(sessions);
  const [revoking, setRevoking] = useState(false);
  const [message, setMessage] = useState("");

  const handleRevokeSingle = async (sessionId) => {
    try {
      const token = localStorage.getItem("token");
      await apiRequest(`/settings/sessions/${sessionId}`, {
        method: "DELETE",
        token,
      });
      const updated = sessionList.filter((s) => s.sessionId !== sessionId);
      setSessionList(updated);
      setMessage("Session revoked.");
      if (onSessionsChanged) onSessionsChanged(updated);
    } catch {
      // ignore
    }
  };

  const handleRevokeOthers = async () => {
    setRevoking(true);
    try {
      const token = localStorage.getItem("token");
      await apiRequest("/settings/sessions/others", {
        method: "DELETE",
        token,
      });
      const currentOnly = sessionList.filter((s) => s.isCurrent);
      setSessionList(currentOnly);
      setMessage("All other sessions logged out.");
      if (onSessionsChanged) onSessionsChanged(currentOnly);
    } catch {
      // ignore
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="settings-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="sessions-title">
      <div className="settings-modal-card">
        <div className="settings-modal-header">
          <h3 id="sessions-title">Active Devices & Sessions</h3>
          <button type="button" className="settings-modal-close" onClick={onClose} aria-label="Close dialog">
            ✕
          </button>
        </div>

        <div className="settings-modal-form">
          <p style={{ color: "var(--text-secondary)", fontSize: "9.5px", lineHeight: 1.5, margin: "0 0 12px" }}>
            Below are the devices and browsers currently logged into your Prepzo account. You can revoke any unfamiliar session.
          </p>

          {message && <div className="settings-alert success">{message}</div>}

          <div className="sessions-list">
            {sessionList.map((s) => (
              <div key={s.sessionId} className="session-item">
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <strong style={{ fontSize: "10px", color: "var(--text-hi)" }}>
                      {s.browser || "Web Browser"} on {s.deviceType || "Desktop"}
                    </strong>
                    {s.isCurrent && (
                      <span className="pro-badge" style={{ padding: "2px 5px", fontSize: "6.5px" }}>
                        CURRENT DEVICE
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: "8px", color: "var(--text-muted)", display: "block", marginTop: 3 }}>
                    IP: {s.ipAddress || "127.0.0.1"} · Last active: {new Date(s.lastActive || s.createdAt).toLocaleTimeString()}
                  </span>
                </div>

                {!s.isCurrent && (
                  <button
                    type="button"
                    className="outline-button"
                    style={{ minHeight: "28px", padding: "4px 8px", fontSize: "8px" }}
                    onClick={() => handleRevokeSingle(s.sessionId)}
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="settings-modal-actions" style={{ marginTop: 14 }}>
            {sessionList.length > 1 && (
              <button
                type="button"
                className="outline-button"
                onClick={handleRevokeOthers}
                disabled={revoking}
              >
                {revoking ? "Revoking..." : "Log Out All Other Devices"}
              </button>
            )}
            <button type="button" className="gold-button" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
