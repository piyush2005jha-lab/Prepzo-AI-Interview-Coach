import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import InterviewSetupModal from "../../components/interview/InterviewSetupModal";

export default function InterviewSetupPage() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    document.title = "Configure Interview — Prepzo";
  }, []);

  const initialCategory =
    location.state?.category || location.state?.track || "Software Engineering";

  const handleSessionStarted = (newSession) => {
    const sessionId = newSession?.id || newSession?.sessionId;
    if (sessionId) {
      navigate(`/interview?sessionId=${sessionId}`, {
        state: { activeSession: newSession },
      });
    } else {
      navigate("/interview");
    }
  };

  const handleClose = () => {
    navigate("/dashboard");
  };

  return (
    <div
      className="prepzo-setup-page"
      style={{
        minHeight: "100vh",
        background: "#0c0c0e",
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* Ambient background illumination */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          background:
            "radial-gradient(ellipse 65% 55% at 50% 35%, rgba(200, 155, 60, 0.08) 0%, transparent 75%)",
          zIndex: 0,
        }}
      />

      <InterviewSetupModal
        initialCategory={initialCategory}
        onSessionStarted={handleSessionStarted}
        onClose={handleClose}
      />
    </div>
  );
}
