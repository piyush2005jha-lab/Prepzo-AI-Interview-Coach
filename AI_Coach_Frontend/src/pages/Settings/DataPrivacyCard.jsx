import { useState } from "react";
import { apiRequest } from "../../services/api";

export default function DataPrivacyCard({ onDeleteAccountClick }) {
  const [exporting, setExporting] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [retainTranscripts, setRetainTranscripts] = useState(true);
  const [allowVision, setAllowVision] = useState(true);

  const handleExportData = async () => {
    setExporting(true);
    setExportSuccess(false);

    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/settings/data-export", {
        method: "POST",
        token,
      });

      if (!res?.success || !res?.archive) {
        throw new Error(res?.message || "Export failed");
      }

      const jsonBlob = new Blob([JSON.stringify(res.archive, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(jsonBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `prepzo-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 3000);
    } catch {
      // ignore
    } finally {
      setExporting(false);
    }
  };

  return (
    <section id="section-data-privacy" className="settings-card privacy-card">
      <div className="settings-card-heading">
        <div className="settings-card-icon">▤</div>

        <div>
          <h2>Data & Privacy</h2>
          <p>Download your data, control retention, or manage your account.</p>
        </div>
      </div>

      {/* EXPORT DATA */}
      <div className="notification-row">
        <div>
          <strong>Export My Data</strong>
          <p>
            Download a verified JSON archive of your interview sessions, evaluations, notes, and profile.
          </p>
        </div>

        <button
          type="button"
          className="outline-button"
          style={{ minHeight: 34, padding: "0 12px", fontSize: "8.5px" }}
          onClick={handleExportData}
          disabled={exporting}
        >
          {exporting ? "Exporting..." : exportSuccess ? "Downloaded ✓" : "Download Archive ↓"}
        </button>
      </div>

      {/* TRANSCRIPT RETENTION */}
      <div className="notification-row">
        <div>
          <strong>Retain interview transcripts & evaluations</strong>
          <p>Keep question evaluations and AI reports in your Mock History.</p>
        </div>

        <button
          type="button"
          className={`toggle ${retainTranscripts ? "on" : ""}`}
          onClick={() => setRetainTranscripts((prev) => !prev)}
          aria-label="Toggle transcript retention"
        >
          <span />
        </button>
      </div>

      {/* VISION RETENTION */}
      <div className="notification-row">
        <div>
          <strong>Face framing & posture telemetry</strong>
          <p>Video frames are processed in real-time in your browser and never streamed to third parties.</p>
        </div>

        <button
          type="button"
          className={`toggle ${allowVision ? "on" : ""}`}
          onClick={() => setAllowVision((prev) => !prev)}
          aria-label="Toggle vision telemetry"
        >
          <span />
        </button>
      </div>

      {/* DANGER ZONE: DELETE ACCOUNT */}
      <div className="security-row" style={{ borderBottom: "none" }}>
        <div>
          <strong style={{ color: "#e45a52" }}>Delete Account</strong>
          <p>Permanently remove your profile and all associated interview records.</p>
        </div>

        <button
          type="button"
          className="arrow-button"
          style={{ color: "#e45a52", borderColor: "rgba(228, 90, 82, 0.4)" }}
          onClick={onDeleteAccountClick}
          aria-label="Delete account"
        >
          →
        </button>
      </div>
    </section>
  );
}
