import { useState } from "react";
import { apiRequest } from "../../services/api";

const ROLES = [
  "Software Engineer",
  "Backend Developer",
  "Frontend Developer",
  "Full Stack Developer",
  "AI/ML Engineer",
  "SDE Intern",
];

export default function EditProfileModal({ user, onClose, onProfileUpdated }) {
  const [name, setName] = useState(user?.name || "");
  const [headline, setHeadline] = useState(user?.headline || "");
  const [targetRole, setTargetRole] = useState(user?.targetRole || "Software Engineer");
  const [university, setUniversity] = useState(user?.university || "");
  const [education, setEducation] = useState(user?.education || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Name cannot be empty.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/settings/profile", {
        method: "PUT",
        token,
        body: {
          name: name.trim(),
          headline: headline.trim(),
          targetRole: targetRole.trim(),
          university: university.trim(),
          education: education.trim(),
          bio: bio.trim(),
        },
      });

      if (!res?.success || !res?.profile) {
        throw new Error(res?.message || "Failed to update profile.");
      }

      // Update stored user in localStorage
      const existingUserRaw = localStorage.getItem("user");
      const existingUser = existingUserRaw ? JSON.parse(existingUserRaw) : {};
      const updatedUser = {
        ...existingUser,
        ...res.profile,
      };
      localStorage.setItem("user", JSON.stringify(updatedUser));

      // Trigger global event so Sidebar and Settings update immediately
      window.dispatchEvent(new Event("prepzo_user_updated"));

      setSuccess("Profile updated successfully!");
      if (onProfileUpdated) onProfileUpdated(res.profile);

      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      setError(err.message || "An error occurred while saving your profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="edit-profile-title">
      <div className="settings-modal-card">
        <div className="settings-modal-header">
          <h3 id="edit-profile-title">Edit Profile Information</h3>
          <button type="button" className="settings-modal-close" onClick={onClose} aria-label="Close dialog">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="settings-modal-form">
          {error && <div className="settings-alert error">{error}</div>}
          {success && <div className="settings-alert success">{success}</div>}

          <div className="modal-field">
            <label htmlFor="pf-name">Full Name *</label>
            <input
              id="pf-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Piyush Jha"
            />
          </div>

          <div className="modal-field">
            <label htmlFor="pf-headline">Profile Headline</label>
            <input
              id="pf-headline"
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g. Software Engineering Track"
            />
          </div>

          <div className="modal-field">
            <label htmlFor="pf-role">Target Job Role</label>
            <select
              id="pf-role"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div className="modal-grid-2">
            <div className="modal-field">
              <label htmlFor="pf-university">University / College</label>
              <input
                id="pf-university"
                type="text"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder="e.g. Stanford University"
              />
            </div>

            <div className="modal-field">
              <label htmlFor="pf-education">Degree / Major</label>
              <input
                id="pf-education"
                type="text"
                value={education}
                onChange={(e) => setEducation(e.target.value)}
                placeholder="e.g. B.S. Computer Science"
              />
            </div>
          </div>

          <div className="modal-field">
            <label htmlFor="pf-bio">Short Bio</label>
            <textarea
              id="pf-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell interviewers about your key technical interests and background..."
            />
          </div>

          <div className="settings-modal-actions">
            <button type="button" className="outline-button" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="gold-button" disabled={saving}>
              {saving ? "Saving Changes..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
