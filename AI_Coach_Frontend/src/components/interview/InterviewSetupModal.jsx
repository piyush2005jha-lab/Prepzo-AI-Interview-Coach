import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Code,
  Binary,
  Cpu,
  Users,
  CheckCircle,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Database,
  Layers,
  HelpCircle,
  X,
  AlertTriangle,
} from "lucide-react";
import { apiRequest } from "../../services/api";
import "../../styles/interview/interviewSetup.css";

const CATEGORIES = [
  {
    id: "Software Engineering",
    label: "Software Engineering",
    icon: Code,
    desc: "Full-stack development, frameworks, APIs, databases & low-level systems.",
    questionCount: "2,935 Questions",
    badge: "Technical Q&A",
  },
  {
    id: "DSA / Coding",
    label: "DSA / Coding",
    icon: Binary,
    desc: "Data structures, algorithms, LeetCode patterns & company interview problems.",
    questionCount: "1,446 LeetCode Problems",
    badge: "Coding / Algorithms",
  },
  {
    id: "System Design",
    label: "System Design",
    icon: Cpu,
    desc: "Distributed systems, FAANG interview patterns, scalability & latency architectures.",
    questionCount: "20 FAANG Patterns",
    badge: "Architecture & Scale",
  },
  {
    id: "HR / Behavioral",
    label: "HR / Behavioral",
    icon: Users,
    desc: "Leadership principles, conflict resolution, ownership & STAR methodology.",
    questionCount: "18 STAR Scenarios",
    badge: "STAR Framework",
  },
];

const QUESTION_COUNTS = [5, 10, 15, 20];
const DIFFICULTIES = ["Mixed", "Easy", "Medium", "Hard"];

function normalizeCategory(raw) {
  if (!raw) return "System Design";
  const norm = raw.toLowerCase();
  if (norm.includes("system") || norm.includes("design")) {
    return "System Design";
  } else if (norm.includes("hr") || norm.includes("culture") || norm.includes("behavioral")) {
    return "HR / Behavioral";
  } else if (norm.includes("dsa") || norm.includes("coding")) {
    return "DSA / Coding";
  }
  return "Software Engineering";
}

export default function InterviewSetupModal({
  initialCategory,
  onSessionStarted,
  onClose,
}) {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [category, setCategory] = useState(() => normalizeCategory(initialCategory));
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState("Mixed");
  const [selectedTopic, setSelectedTopic] = useState("All Topics");
  const [availableTopics, setAvailableTopics] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  // Reference for initial default category to evaluate if user configured anything
  const initialCategoryRef = useRef(normalizeCategory(initialCategory));

  // Sync if initialCategory prop changes externally
  useEffect(() => {
    if (initialCategory) {
      const norm = normalizeCategory(initialCategory);
      initialCategoryRef.current = norm;
      setCategory(norm);
    }
  }, [initialCategory]);

  // Load distinct topics for the selected category
  useEffect(() => {
    let isMounted = true;
    const token = localStorage.getItem("token");
    if (!token) return;

    apiRequest(`/interviews/topics?category=${encodeURIComponent(category)}`, { token })
      .then((res) => {
        if (isMounted && res?.topics) {
          setAvailableTopics(res.topics);
          setSelectedTopic("All Topics");
        }
      })
      .catch(() => {
        if (isMounted) {
          setAvailableTopics([]);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [category]);

  // Determine if the user has altered configuration or progressed past step 1
  const isConfigured = Boolean(
    step > 1 ||
    category !== initialCategoryRef.current ||
    count !== 5 ||
    difficulty !== "Mixed" ||
    selectedTopic !== "All Topics"
  );

  // Synchronize browser history with setup steps (popstate support)
  const stepRef = useRef(step);
  stepRef.current = step;

  const goToStep = useCallback((targetStep) => {
    if (targetStep === stepRef.current || targetStep < 1 || targetStep > 3) return;

    if (targetStep > stepRef.current) {
      try {
        window.history.pushState({ prepzoModalStep: targetStep }, "");
      } catch (_e) {}
      setStep(targetStep);
    } else {
      if (window.history?.state?.prepzoModalStep === stepRef.current) {
        window.history.go(-(stepRef.current - targetStep));
      } else {
        setStep(targetStep);
      }
    }
  }, []);

  const handleBack = useCallback(() => {
    if (stepRef.current > 1) {
      goToStep(stepRef.current - 1);
    }
  }, [goToStep]);

  useEffect(() => {
    try {
      window.history.replaceState({ prepzoModalStep: 1 }, "");
    } catch (_e) {}

    const handlePopState = (e) => {
      const targetStep = e.state?.prepzoModalStep;
      if (typeof targetStep === "number" && targetStep >= 1 && targetStep <= 3) {
        setStep(targetStep);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  // Exit handlers
  const executeExit = useCallback(() => {
    setShowExitConfirm(false);
    if (onClose) {
      onClose();
    }
    navigate("/dashboard");
  }, [onClose, navigate]);

  const handleCloseAttempt = useCallback(() => {
    if (isConfigured) {
      setShowExitConfirm(true);
    } else {
      executeExit();
    }
  }, [isConfigured, executeExit]);

  // Keyboard navigation support: Esc, Enter, ArrowLeft/Backspace
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (showExitConfirm) {
          setShowExitConfirm(false);
        } else {
          handleCloseAttempt();
        }
        return;
      }

      // Do not intercept keystrokes when editing inputs or dropdowns
      const activeTag = document.activeElement?.tagName?.toLowerCase();
      if (activeTag === "input" || activeTag === "select" || activeTag === "textarea") {
        return;
      }

      if (e.key === "Enter") {
        if (showExitConfirm) {
          e.preventDefault();
          executeExit();
        } else if (step === 1) {
          e.preventDefault();
          goToStep(2);
        } else if (step === 2) {
          e.preventDefault();
          goToStep(3);
        } else if (step === 3 && !loading) {
          e.preventDefault();
          handleStartInterview();
        }
        return;
      }

      if ((e.key === "ArrowLeft" || e.key === "Backspace") && !showExitConfirm) {
        if (step > 1) {
          e.preventDefault();
          handleBack();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [step, showExitConfirm, loading, handleCloseAttempt, executeExit, goToStep, handleBack]);

  const handleStartInterview = async () => {
    setLoading(true);
    setError(null);
    const token = localStorage.getItem("token");

    try {
      const payload = {
        category,
        difficulty,
        count,
        topics: selectedTopic !== "All Topics" ? selectedTopic : undefined,
        title: `${category} Mock Session`,
      };

      const res = await apiRequest("/interviews/session", {
        method: "POST",
        token,
        body: payload,
      });

      if (!res?.success || !res?.interview) {
        throw new Error(res?.message || "Failed to create interview session");
      }

      onSessionStarted(res.interview);
    } catch (err) {
      setError(err.message || "Could not start interview session. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="iv-setup-overlay">
      <div className="iv-setup-modal" role="dialog" aria-modal="true" aria-labelledby="iv-setup-title">
        {/* Card Header with Top Navigation Controls */}
        <div className="iv-setup-header">
          <div className="iv-setup-header-top">
            {step > 1 ? (
              <button
                type="button"
                className="iv-header-btn iv-header-back"
                onClick={handleBack}
                title="Go back to previous step (Left Arrow or Backspace)"
                aria-label="Go back to previous step"
              >
                <ArrowLeft size={16} />
                <span className="iv-header-btn-text">Back</span>
              </button>
            ) : (
              <div className="iv-header-spacer" aria-hidden="true" />
            )}

            <button
              type="button"
              className="iv-header-btn iv-header-close"
              onClick={handleCloseAttempt}
              title="Close interview configuration (Escape)"
              aria-label="Close interview configuration"
            >
              <X size={18} />
            </button>
          </div>

          <div className="iv-setup-title-group">
            <h2 id="iv-setup-title">Configure Your Interview</h2>
            <p>Select question bank category, difficulty, and problem scope</p>
          </div>
        </div>

        {/* Stepper Progress */}
        <div className="iv-setup-stepper">
          <div
            className={`iv-step-node ${step === 1 ? "active" : step > 1 ? "completed" : ""}`}
            onClick={() => goToStep(1)}
            title="Step 1: Category selection"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                goToStep(1);
              }
            }}
          >
            <div className="iv-step-circle">{step > 1 ? "✓" : "1"}</div>
            <span>Category</span>
          </div>

          <div className="iv-step-divider" />

          <div
            className={`iv-step-node ${step === 2 ? "active" : step > 2 ? "completed" : ""}`}
            onClick={() => category && goToStep(2)}
            title="Step 2: Configuration"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (category) goToStep(2);
              }
            }}
          >
            <div className="iv-step-circle">{step > 2 ? "✓" : "2"}</div>
            <span>Configure</span>
          </div>

          <div className="iv-step-divider" />

          <div
            className={`iv-step-node ${step === 3 ? "active" : step > 3 ? "completed" : ""}`}
            onClick={() => category && goToStep(3)}
            title="Step 3: Preview & Launch"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (category) goToStep(3);
              }
            }}
          >
            <div className="iv-step-circle">3</div>
            <span>Preview & Launch</span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="iv-setup-body">
          {error && (
            <div
              style={{
                padding: "12px 16px",
                borderRadius: "10px",
                background: "rgba(239, 68, 68, 0.15)",
                border: "1px solid rgba(239, 68, 68, 0.35)",
                color: "#FCA5A5",
                fontSize: "13px",
                marginBottom: "20px",
              }}
            >
              {error}
            </div>
          )}

          {/* STEP 1: CATEGORY SELECTION */}
          {step === 1 && (
            <div>
              <div style={{ marginBottom: "16px", fontSize: "14px", color: "rgba(255,255,255,0.7)" }}>
                Step 1 of 3: Select an interview track from your MongoDB Question Bank
              </div>
              <div className="iv-category-grid">
                {CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  const isSelected = category === cat.id;
                  return (
                    <div
                      key={cat.id}
                      className={`iv-cat-card ${isSelected ? "selected" : ""}`}
                      onClick={() => setCategory(cat.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setCategory(cat.id);
                        }
                      }}
                      aria-pressed={isSelected}
                    >
                      <div className="iv-cat-card-top">
                        <div className="iv-cat-icon">
                          <Icon size={20} />
                        </div>
                        <span className="iv-cat-badge">{cat.questionCount}</span>
                      </div>
                      <div className="iv-cat-title">{cat.label}</div>
                      <p className="iv-cat-desc">{cat.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 2: CONFIGURATION */}
          {step === 2 && (
            <div className="iv-config-section">
              {/* Question Count */}
              <div className="iv-config-group">
                <div className="iv-config-label">
                  <Database size={15} /> Number of Questions
                </div>
                {category === "DSA / Coding" ? (
                  <div className="iv-config-pills">
                    <button
                      type="button"
                      className="iv-pill-btn active"
                      style={{ cursor: "default", borderColor: "var(--iv-gold, #C89B3C)" }}
                    >
                      1 Coding Problem (~30-45m)
                    </button>
                    <span style={{ fontSize: "12px", color: "var(--iv-gold, #C89B3C)", marginLeft: "8px", alignSelf: "center" }}>
                      * Automatically assigned at random from 1,446 DSA Question Bank
                    </span>
                  </div>
                ) : (
                  <div className="iv-config-pills">
                    {QUESTION_COUNTS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`iv-pill-btn ${count === n ? "active" : ""}`}
                        onClick={() => setCount(n)}
                        aria-pressed={count === n}
                      >
                        {n} Questions (~{n * 5}m)
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Difficulty */}
              <div className="iv-config-group">
                <div className="iv-config-label">
                  <Sparkles size={15} /> Difficulty Level
                </div>
                <div className="iv-config-pills">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`iv-pill-btn ${difficulty === d ? "active" : ""}`}
                      onClick={() => setDifficulty(d)}
                      aria-pressed={difficulty === d}
                    >
                      {d === "Mixed" ? "Mixed (Balanced)" : d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Specific Topics */}
              <div className="iv-config-group">
                <div className="iv-config-label">
                  <Layers size={15} /> Specific Topic (Optional)
                </div>
                <select
                  className="iv-topic-select"
                  value={selectedTopic}
                  onChange={(e) => setSelectedTopic(e.target.value)}
                  aria-label="Select specific question topic"
                >
                  <option value="All Topics">All Topics across {category}</option>
                  {availableTopics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* STEP 3: PREVIEW */}
          {step === 3 && (
            <div>
              <div style={{ marginBottom: "16px", fontSize: "14px", color: "rgba(255,255,255,0.7)" }}>
                Step 3 of 3: Review session parameters before launching
              </div>
              <div className="iv-preview-card">
                <div className="iv-preview-row">
                  <span className="iv-preview-key">Track & Category</span>
                  <span className="iv-preview-val">
                    <CheckCircle size={16} color="#4ADE80" /> {category}
                  </span>
                </div>

                <div className="iv-preview-row">
                  <span className="iv-preview-key">Topic Scope</span>
                  <span className="iv-preview-val">{selectedTopic}</span>
                </div>

                <div className="iv-preview-row">
                  <span className="iv-preview-key">Difficulty</span>
                  <span className="iv-preview-val">
                    {difficulty === "Mixed" ? "Mixed (Balanced Distribution)" : difficulty}
                  </span>
                </div>

                <div className="iv-preview-row">
                  <span className="iv-preview-key">Questions Count</span>
                  <span className="iv-preview-val">{count} Questions (~{count * 5} mins)</span>
                </div>

                <div className="iv-preview-row">
                  <span className="iv-preview-key">Data Source Provenance</span>
                  <span className="iv-preview-val" style={{ color: "var(--iv-gold, #C89B3C)" }}>
                    MongoDB Question Bank (Verified 7,216 Records)
                  </span>
                </div>

                <div className="iv-preview-row">
                  <span className="iv-preview-key">Live Features</span>
                  <span className="iv-preview-val" style={{ fontSize: "13px", fontWeight: "normal", color: "rgba(255,255,255,0.7)" }}>
                    Voice Speech Recognition · Camera Posture Vision · Contextual Copilot · AI Rubrics
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="iv-setup-footer">
          <div>
            {step > 1 ? (
              <button
                type="button"
                className="iv-btn-secondary"
                onClick={handleBack}
                disabled={loading}
                title="Go back to previous step"
              >
                <ArrowLeft size={14} style={{ display: "inline", marginRight: "6px" }} />
                Back
              </button>
            ) : null}
          </div>

          <div>
            {step < 3 ? (
              <button
                type="button"
                className="iv-btn-primary"
                onClick={() => goToStep(step + 1)}
                title="Proceed to next step (Enter)"
              >
                Next Step <ArrowRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="iv-btn-primary"
                onClick={handleStartInterview}
                disabled={loading}
                title="Start interview with selected questions (Enter)"
              >
                {loading ? "Selecting Questions..." : "Start Interview"}
                {!loading && <ArrowRight size={16} />}
              </button>
            )}
          </div>
        </div>

        {/* Exit Confirmation Dialog */}
        {showExitConfirm && (
          <div
            className="iv-confirm-overlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="iv-confirm-title"
            aria-describedby="iv-confirm-desc"
          >
            <div className="iv-confirm-card">
              <div className="iv-confirm-icon-wrap">
                <AlertTriangle size={24} color="#C89B3C" />
              </div>
              <h3 id="iv-confirm-title" className="iv-confirm-title">
                Exit Interview Setup?
              </h3>
              <p id="iv-confirm-desc" className="iv-confirm-desc">
                You have configured interview settings. If you exit now, your current setup will not be saved.
              </p>
              <div className="iv-confirm-actions">
                <button
                  type="button"
                  className="iv-confirm-btn iv-confirm-btn-cancel"
                  onClick={() => setShowExitConfirm(false)}
                  aria-label="Keep configuring and return to setup"
                >
                  Keep Configuring
                </button>
                <button
                  type="button"
                  className="iv-confirm-btn iv-confirm-btn-exit"
                  onClick={executeExit}
                  aria-label="Confirm exit to interviews dashboard"
                >
                  Exit to Interviews
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
