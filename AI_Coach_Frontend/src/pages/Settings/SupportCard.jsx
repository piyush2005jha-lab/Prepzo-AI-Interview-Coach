import { useState } from "react";
import { apiRequest } from "../../services/api";

const FAQS = [
  {
    q: "How are Readiness Scores and Skill Breakdowns computed?",
    a: "Prepzo evaluates your answers on technical depth, problem-solving structure, communication clarity, and syntax accuracy across your verified completed mock interviews.",
  },
  {
    q: "Are video camera frames recorded or saved on a remote server?",
    a: "No. Video telemetry (head framing, posture, and facial orientation) is processed client-side in real-time in your browser using TensorFlow Lite/MediaPipe and never uploaded.",
  },
  {
    q: "How do I practice targeted interview patterns?",
    a: "Navigate to the Resources page to review our 6 comprehensive libraries (including Top 50 Interview Patterns and System Design) or start a focused session from Mock Studio.",
  },
];

export default function SupportCard() {
  const [openFaqIndex, setOpenFaqIndex] = useState(null);
  const [category, setCategory] = useState("general");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      setErrorMessage("Please enter both a subject and your message.");
      return;
    }

    setSending(true);
    setErrorMessage("");
    setFeedbackStatus("");

    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/settings/feedback", {
        method: "POST",
        token,
        body: {
          category,
          subject: subject.trim(),
          message: message.trim(),
        },
      });

      if (!res?.success) {
        throw new Error(res?.message || "Failed to submit feedback.");
      }

      setFeedbackStatus(res.message || "Thank you! Your feedback has been received.");
      setSubject("");
      setMessage("");
    } catch (err) {
      setErrorMessage(err.message || "Failed to submit message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section id="section-support" className="settings-card support-card">
      <div className="settings-card-heading">
        <div className="settings-card-icon">?</div>

        <div>
          <h2>Support & Feedback</h2>
          <p>Get help, view FAQs, or report issues directly to our engineering team.</p>
        </div>
      </div>

      {/* FAQS ACCORDION */}
      <div style={{ padding: "8px 20px 14px", borderBottom: "1px solid var(--border-soft)" }}>
        <span style={{ fontSize: "7.5px", color: "var(--accent-color)", fontFamily: "DM Mono", letterSpacing: "0.8px", textTransform: "uppercase" }}>
          Frequently Asked Questions
        </span>

        <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
          {FAQS.map((faq, i) => (
            <div key={i} style={{ border: "1px solid var(--border-soft)", background: "var(--surface-2)", padding: "8px 12px" }}>
              <button
                type="button"
                style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", textAlign: "left", fontSize: "9px", color: "var(--text-hi)", fontWeight: 500 }}
                onClick={() => setOpenFaqIndex(openFaqIndex === i ? null : i)}
              >
                <span>{faq.q}</span>
                <span style={{ color: "var(--accent-color)", marginLeft: 8 }}>{openFaqIndex === i ? "▲" : "▼"}</span>
              </button>

              {openFaqIndex === i && (
                <p style={{ marginTop: 6, fontSize: "8.5px", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                  {faq.a}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* CONTACT / FEEDBACK FORM */}
      <form onSubmit={handleFeedbackSubmit} style={{ padding: "14px 20px" }}>
        <span style={{ fontSize: "7.5px", color: "var(--accent-color)", fontFamily: "DM Mono", letterSpacing: "0.8px", textTransform: "uppercase", display: "block", marginBottom: 8 }}>
          Send Feedback or Report a Bug
        </span>

        {errorMessage && <div className="settings-alert error">{errorMessage}</div>}
        {feedbackStatus && <div className="settings-alert success">{feedbackStatus}</div>}

        <div className="modal-field" style={{ marginBottom: 10 }}>
          <label htmlFor="fb-cat" style={{ display: "block", color: "var(--text-secondary)", fontSize: "8.5px", marginBottom: 4 }}>
            Category
          </label>
          <select
            id="fb-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            style={{ width: "100%", padding: "7px 10px", border: "1px solid var(--border)", background: "var(--input-bg)", color: "var(--text-hi)", fontSize: "9px" }}
          >
            <option value="general">General Inquiry</option>
            <option value="bug">Bug Report</option>
            <option value="feature">Feature Request</option>
            <option value="interview_feedback">Interview Question Feedback</option>
            <option value="support">Account Support</option>
          </select>
        </div>

        <div className="modal-field" style={{ marginBottom: 10 }}>
          <label htmlFor="fb-subject" style={{ display: "block", color: "var(--text-secondary)", fontSize: "8.5px", marginBottom: 4 }}>
            Subject *
          </label>
          <input
            id="fb-subject"
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Brief description of your issue or feedback..."
            style={{ width: "100%", padding: "7px 10px", border: "1px solid var(--border)", background: "var(--input-bg)", color: "var(--text-hi)", fontSize: "9px" }}
          />
        </div>

        <div className="modal-field" style={{ marginBottom: 12 }}>
          <label htmlFor="fb-msg" style={{ display: "block", color: "var(--text-secondary)", fontSize: "8.5px", marginBottom: 4 }}>
            Message *
          </label>
          <textarea
            id="fb-msg"
            rows={3}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Provide any details, reproduction steps, or suggestions..."
            style={{ width: "100%", padding: "7px 10px", border: "1px solid var(--border)", background: "var(--input-bg)", color: "var(--text-hi)", fontSize: "9px", resize: "vertical" }}
          />
        </div>

        <button type="submit" className="gold-button" style={{ minHeight: 34, fontSize: "9px" }} disabled={sending}>
          {sending ? "Sending Feedback..." : "Submit to Support Team"}
        </button>
      </form>
    </section>
  );
}
