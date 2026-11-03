import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../../services/api";

export default function DeleteAccountModal({ onClose }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const handleDelete = async (e) => {
    e.preventDefault();
    if (!confirmed) {
      setError("Please check the confirmation box to proceed.");
      return;
    }

    setDeleting(true);
    setError("");

    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/settings/account-deletion", {
        method: "POST",
        token,
        body: { password },
      });

      if (!res?.success) {
        throw new Error(res?.message || "Failed to delete account.");
      }

      localStorage.clear();
      window.location.href = "/login";
    } catch (err) {
      setError(err.message || "Failed to delete account. Please verify your password.");
      setDeleting(false);
    }
  };

  return (
    <div className="settings-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
      <div className="settings-modal-card" style={{ borderColor: "rgba(228, 90, 82, 0.4)" }}>
        <div className="settings-modal-header">
          <h3 id="delete-account-title" style={{ color: "#e45a52" }}>
            Delete Prepzo Account
          </h3>
          <button type="button" className="settings-modal-close" onClick={onClose} aria-label="Close dialog">
            ✕
          </button>
        </div>

        <form onSubmit={handleDelete} className="settings-modal-form">
          <div className="settings-alert error">
            Warning: This action is permanent. All your mock interview history, video analysis heatmaps, AI reports, achievements, and notes will be permanently wiped.
          </div>

          {error && <div className="settings-alert error">{error}</div>}

          <div className="modal-field">
            <label htmlFor="del-password">Confirm Password *</label>
            <input
              id="del-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your account password"
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "10px 0" }}>
            <input
              id="confirm-wipe"
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              style={{ width: 14, height: 14, accentColor: "#e45a52" }}
            />
            <label htmlFor="confirm-wipe" style={{ fontSize: "9px", color: "var(--text-secondary)", cursor: "pointer" }}>
              I understand that this action cannot be undone and my data will be permanently deleted.
            </label>
          </div>

          <div className="settings-modal-actions">
            <button type="button" className="outline-button" onClick={onClose} disabled={deleting}>
              Cancel
            </button>
            <button
              type="submit"
              className="gold-button"
              style={{ background: "#e45a52", borderColor: "#e45a52", color: "#fff" }}
              disabled={deleting || !confirmed}
            >
              {deleting ? "Deleting..." : "Permanently Delete Account"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
