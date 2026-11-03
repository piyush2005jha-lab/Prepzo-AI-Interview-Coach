import { useState } from "react";
import { apiRequest } from "../../services/api";

export default function ChangePasswordModal({ onClose }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!currentPassword) {
      setError("Current password is required.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/settings/security/password", {
        method: "PUT",
        token,
        body: {
          currentPassword,
          newPassword,
          confirmPassword,
        },
      });

      if (!res?.success) {
        throw new Error(res?.message || "Failed to update password.");
      }

      setSuccess("Password updated successfully!");
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err) {
      setError(err.message || "Failed to update password.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="change-pw-title">
      <div className="settings-modal-card">
        <div className="settings-modal-header">
          <h3 id="change-pw-title">Change Account Password</h3>
          <button type="button" className="settings-modal-close" onClick={onClose} aria-label="Close dialog">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="settings-modal-form">
          {error && <div className="settings-alert error">{error}</div>}
          {success && <div className="settings-alert success">{success}</div>}

          <div className="modal-field">
            <label htmlFor="cp-current">Current Password *</label>
            <input
              id="cp-current"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
            />
          </div>

          <div className="modal-field">
            <label htmlFor="cp-new">New Password * (Min 8 characters)</label>
            <input
              id="cp-new"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new strong password"
            />
          </div>

          <div className="modal-field">
            <label htmlFor="cp-confirm">Confirm New Password *</label>
            <input
              id="cp-confirm"
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </div>

          <div className="settings-modal-actions">
            <button type="button" className="outline-button" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="gold-button" disabled={saving}>
              {saving ? "Updating..." : "Update Password"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
