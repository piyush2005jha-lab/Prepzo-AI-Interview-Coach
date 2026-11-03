export default function BillingCard({ billingInfo }) {
  const planName = billingInfo?.planName || "Pro Member";
  const status = billingInfo?.status || "Active";
  const features = billingInfo?.features || [
    "Unlimited AI Mock Interviews",
    "Full Video & Audio Analysis Heatmaps",
    "Full Question Bank & Coding Evaluator",
    "Real-Time Copilot Recommendations",
    "Personalized Preparation Paths & AI Mentoring",
  ];

  return (
    <section id="section-billing" className="settings-card billing-card">
      <div className="settings-card-heading">
        <div className="settings-card-icon">□</div>

        <div>
          <h2>Billing & Subscription</h2>
          <p>Review your active membership and feature access.</p>
        </div>
      </div>

      <div className="notification-row">
        <div>
          <strong>Current Plan: {planName}</strong>
          <p>Status: <span style={{ color: "#72b95b", fontWeight: 600 }}>{status}</span> · Unlimited technical & behavioral sessions</p>
        </div>

        <span className="pro-badge" style={{ padding: "5px 9px", fontSize: "7px" }}>
          PRO TIER ACTIVE
        </span>
      </div>

      <div style={{ padding: "12px 20px" }}>
        <span style={{ fontSize: "7.5px", color: "var(--accent-color)", fontFamily: "DM Mono", letterSpacing: "0.8px", textTransform: "uppercase" }}>
          Included with your membership
        </span>

        <ul style={{ margin: "8px 0 0", paddingLeft: "16px", color: "var(--text-secondary)", fontSize: "9px", lineHeight: "1.7" }}>
          {features.map((feat, i) => (
            <li key={i}>{feat}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
