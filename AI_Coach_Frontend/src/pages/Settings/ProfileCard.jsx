function getInitials(name) {
  if (!name || typeof name !== "string") return "PJ";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatMemberSince(dateStr) {
  if (!dateStr) return "Member since Jan 2024";
  try {
    const d = new Date(dateStr);
    const month = d.toLocaleString("default", { month: "short" });
    const year = d.getFullYear();
    return `Member since ${month} ${year}`;
  } catch {
    return "Member since Jan 2024";
  }
}

export default function ProfileCard({ profile, onEditClick }) {
  const name = profile?.name || "Piyush Jha";
  const email = profile?.email || "piyushj@gmail.com";
  const membershipTier = profile?.membershipTier || "PRO";
  const memberSinceText = formatMemberSince(profile?.memberSince);
  const initials = getInitials(name);

  return (
    <section id="section-profile" className="settings-card profile-card">
      <div className="profile-avatar">
        {initials}
      </div>

      <div className="profile-info">
        <span className="card-eyebrow">
          PROFILE INFORMATION
        </span>

        <h2>
          {name}
        </h2>

        <p>
          {email}
        </p>

        <div className="profile-meta">
          <span className="pro-badge">
            {membershipTier === "PRO" ? "PRO MEMBER" : "FREE MEMBER"}
          </span>

          <span>
            {memberSinceText}
          </span>

          {profile?.targetRole && (
            <span>
              · Track: {profile.targetRole}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        className="outline-button"
        onClick={onEditClick}
      >
        Edit Profile
      </button>
    </section>
  );
}
