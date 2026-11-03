import { useState } from "react";

export default function SecurityCard({
  sessions = [],
  onChangePasswordClick,
  onSessionsClick,
}) {
  const [showTwoFactorNotice, setShowTwoFactorNotice] = useState(false);
  const activeCount = sessions?.length || 1;

  return (
    <section id="section-security" className="settings-card security-card">
      <div className="settings-card-heading">
        <div className="settings-card-icon">▣</div>

        <div>
          <h2>Account & Security</h2>
          <p>Manage your account security settings.</p>
        </div>
      </div>

      <SecurityRow
        title="Change password"
        description="Update your account password"
        onClick={onChangePasswordClick}
      />

      <SecurityRow
        title="Two-factor authentication"
        description="Add an extra layer of security"
        status="✓ Enabled"
        statusClass="green"
        onClick={() => setShowTwoFactorNotice((prev) => !prev)}
      />

      {showTwoFactorNotice && (
        <div style={{ padding: "8px 20px 10px", fontSize: "8.5px", color: "var(--text-secondary)", borderBottom: "1px solid var(--border-soft)" }}>
          Two-Factor Authentication is active for your account. One-time passcodes (OTP) are automatically delivered to your registered email when resetting passwords or accessing protected sessions.
        </div>
      )}

      <SecurityRow
        title="Active sessions"
        description="Manage devices where you're logged in"
        status={`◉ ${activeCount} active`}
        statusClass="gold"
        onClick={onSessionsClick}
      />
    </section>
  );
}

function SecurityRow({ title, description, status, statusClass, onClick }) {
  return (
    <div className="security-row">
      <div>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>

      {status && (
        <span className={`security-status ${statusClass}`}>{status}</span>
      )}

      <button
        type="button"
        className="arrow-button"
        onClick={onClick}
        aria-label={`Open ${title}`}
      >
        →
      </button>
    </div>
  );
}
