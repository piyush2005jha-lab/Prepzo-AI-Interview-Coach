import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { apiRequest } from "../../services/api";

import { Clock, LogOut, Code2, AlertTriangle, X } from "lucide-react";
import CodingWorkspace from "../../components/interview/CodingWorkspace";
import WorkspaceErrorBoundary from "../../components/interview/WorkspaceErrorBoundary";
import InterviewSidebar from "../../components/interview/InterviewSidebar";
import InterviewHeader from "../../components/interview/InterviewHeader";
import InterviewWidgets from "../../components/interview/InterviewWidgets";
import QuestionCard from "../../components/interview/QuestionCard";
import AnswerPanel from "../../components/interview/AnswerPanel";
import ProgressTimeline from "../../components/interview/ProgressTimeline";
import CopilotPanel from "../../components/interview/CopilotPanel";
import EvaluationModal from "../../components/interview/EvaluationModal";
import InterviewSetupModal from "../../components/interview/InterviewSetupModal";

import { useCameraVision } from "../../hooks/useCameraVision";
import { useVoiceInterview } from "../../hooks/useVoiceInterview";
import {
  evaluateInterviewSession,
  evaluateAnswerViaAI,
  submitFollowUpAnswerViaAI,
  finalizeInterviewViaAI,
  getContextualCopilot,
} from "../../services/interviewService";

import "../../styles/interview/interviewLayout.css";
import "../../styles/interview/question.css";
import "../../styles/interview/answer.css";
import "../../styles/interview/camera.css";
import "../../styles/interview/copilot.css";
import "../../styles/interview/timeline.css";

export default function Interview() {
  const navigate = useNavigate();
  const location = useLocation();

  // Active Session and Question Bank State
  const [activeSession, setActiveSession] = useState(null);
  const [sessionQuestions, setSessionQuestions] = useState([]);
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [loadingSession, setLoadingSession] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [currentTextAnswer, setCurrentTextAnswer] = useState("");
  const [activeInputMode, setActiveInputMode] = useState("voice");

  const [saving, setSaving] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationResult, setEvaluationResult] = useState(null);
  const [showEvaluationModal, setShowEvaluationModal] = useState(false);
  const [copilotDialog, setCopilotDialog] = useState(null);
  const [questionAudioMetrics, setQuestionAudioMetrics] = useState({});

  // Track the MongoDB interview record ID
  const interviewIdRef = useRef(null);

  const startTimeRef = useRef(Date.now());
  const [secondsRemaining, setSecondsRemaining] = useState(25 * 60);

  // Initialize hooks
  const cameraVision = useCameraVision();
  const voiceInterview = useVoiceInterview();

  // ---------------------------------------------------------------------------
  // Load session from URL (?sessionId=...) or redirect to setup
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let isMounted = true;
    const token = localStorage.getItem("token");
    const searchParams = new URLSearchParams(location.search);
    const sessionIdParam = searchParams.get("sessionId");

    // If an active session was passed directly from setup
    if (
      location.state?.activeSession &&
      Array.isArray(location.state.activeSession.questions) &&
      location.state.activeSession.questions.length > 0
    ) {
      setActiveSession(location.state.activeSession);
      setSessionQuestions(location.state.activeSession.questions);
      interviewIdRef.current =
        location.state.activeSession.id || location.state.activeSession.sessionId;
      setShowSetupModal(false);
      setLoadingSession(false);
      return () => {
        isMounted = false;
      };
    }

    if (sessionIdParam && token) {
      setLoadingSession(true);
      apiRequest(`/interviews/${sessionIdParam}`, { token })
        .then((res) => {
          if (!isMounted) return;
          if (
            res?.success &&
            res?.interview &&
            Array.isArray(res.interview.questions) &&
            res.interview.questions.length > 0
          ) {
            setActiveSession(res.interview);
            setSessionQuestions(res.interview.questions);
            interviewIdRef.current =
              res.interview.id || res.interview.sessionId || sessionIdParam;
            setShowSetupModal(false);
          } else {
            navigate("/interview/setup", { replace: true, state: location.state });
          }
        })
        .catch(() => {
          if (isMounted) {
            navigate("/interview/setup", { replace: true, state: location.state });
          }
        })
        .finally(() => {
          if (isMounted) setLoadingSession(false);
        });
    } else {
      // An active interview requires a valid session; redirect to setup otherwise
      setLoadingSession(false);
      navigate("/interview/setup", { replace: true, state: location.state });
    }

    return () => {
      isMounted = false;
    };
  }, [location.search, location.state, navigate]);

  const totalQuestions = sessionQuestions.length;
  const currentQuestion = sessionQuestions[currentIndex] || {};

  const answersRef = useRef({});
  const initialRecordingStartedRef = useRef(false);

  // Synchronize current answer text with voice transcript
  useEffect(() => {
    if (activeInputMode !== "voice") return;
    const active = voiceInterview.getCompleteTranscript();
    if (active) {
      setCurrentTextAnswer(active);
      answersRef.current[currentIndex] = active;
      setAnswers((prev) => ({
        ...prev,
        [currentIndex]: active,
      }));
    }
  }, [
    voiceInterview.finalTranscript,
    voiceInterview.interimTranscript,
    currentIndex,
    activeInputMode,
    voiceInterview,
  ]);

  // Track session timer countdown
  useEffect(() => {
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      const remaining = Math.max(0, 25 * 60 - elapsed);
      setSecondsRemaining(remaining);
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Auto-start voice recording on initial session load if in Voice Mode
  useEffect(() => {
    if (
      !loadingSession &&
      activeSession &&
      sessionQuestions.length > 0 &&
      !initialRecordingStartedRef.current &&
      activeInputMode === "voice" &&
      voiceInterview.isSpeechRecognitionSupported &&
      !voiceInterview.isRecording
    ) {
      initialRecordingStartedRef.current = true;
      voiceInterview.startRecording();
    }
  }, [
    loadingSession,
    activeSession,
    sessionQuestions.length,
    activeInputMode,
    voiceInterview,
  ]);

  const formatTimer = (totalSec) => {
    const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const secs = String(totalSec % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  };

  // Called when 4-step setup flow finishes and session is created in MongoDB
  const handleSessionStarted = (newSession) => {
    setActiveSession(newSession);
    setSessionQuestions(newSession.questions || []);
    interviewIdRef.current = newSession.id || newSession.sessionId;
    setCurrentIndex(0);
    answersRef.current = {};
    setAnswers({});
    setCurrentTextAnswer("");
    startTimeRef.current = Date.now();
    setShowSetupModal(false);
    initialRecordingStartedRef.current = false;

    // Auto-start recording for Question 1 in Voice Mode
    if (
      activeInputMode === "voice" &&
      voiceInterview.isSpeechRecognitionSupported
    ) {
      setTimeout(() => {
        initialRecordingStartedRef.current = true;
        voiceInterview.startRecording();
      }, 350);
    }

    // Update URL so refreshing preserves the exact same question bank questions
    navigate(`/interview?sessionId=${newSession.id || newSession.sessionId}`, {
      replace: true,
    });
  };

  // Handle switching between Voice Mode and Text Mode
  const handleModeChange = useCallback(
    (newMode) => {
      setActiveInputMode(newMode);
      if (newMode === "voice") {
        if (
          !voiceInterview.isRecording &&
          voiceInterview.isSpeechRecognitionSupported
        ) {
          voiceInterview.startRecording();
        }
      } else {
        voiceInterview.stopRecording();
      }
    },
    [voiceInterview]
  );

  // Switch questions safely, preserving text
  const navigateToQuestion = useCallback(
    (newIndex) => {
      // Flush any lingering interim speech into final before capturing
      voiceInterview.flushTranscript();
      const completeSpoken = voiceInterview.getCompleteTranscript();
      const activeAnswer = (
        currentTextAnswer ||
        completeSpoken ||
        voiceInterview.finalTranscript ||
        ""
      ).trim();
      answersRef.current[currentIndex] = activeAnswer;
      setAnswers((prev) => ({
        ...prev,
        [currentIndex]: activeAnswer,
      }));

      const wasInVoiceMode = activeInputMode === "voice";

      // Capture audio metrics before navigating away
      const currentAudio = voiceInterview.getAudioMetrics();
      if (currentAudio?.isMeasured) {
        setQuestionAudioMetrics((prev) => ({
          ...prev,
          [currentIndex]: currentAudio,
        }));
      }

      // Stop speech & voice for smooth transition
      voiceInterview.stopSpeaking();
      voiceInterview.stopRecording();

      const nextAnswer =
        answersRef.current[newIndex] || answers[newIndex] || "";
      // Reset voice hook with next question's answer BEFORE switching index to prevent leakage
      voiceInterview.resetTranscript(nextAnswer);
      setCurrentTextAnswer(nextAnswer);
      setCurrentIndex(newIndex);
      setCopilotDialog(null);

      // If user is in Voice Mode, auto-restart recording on the new question
      if (wasInVoiceMode && voiceInterview.isSpeechRecognitionSupported) {
        setTimeout(() => {
          voiceInterview.startRecording();
        }, 300);
      }
    },
    [currentIndex, currentTextAnswer, voiceInterview, answers, activeInputMode]
  );

  const handlePrevious = () => {
    if (currentIndex > 0) {
      navigateToQuestion(currentIndex - 1);
    }
  };

  const handleNext = () => {
    if (currentIndex < totalQuestions - 1) {
      navigateToQuestion(currentIndex + 1);
    } else {
      handleEndInterview();
    }
  };

  const handleTextChange = (text) => {
    setCurrentTextAnswer(text);
    voiceInterview.setTranscript(text);
    answersRef.current[currentIndex] = text;
    setAnswers((prev) => ({
      ...prev,
      [currentIndex]: text,
    }));
  };

  // Copilot Action Handlers
  const handleExplainConcept = () => {
    const qData = {
      concepts: currentQuestion.expectedConcepts || [currentQuestion.topic || "Architecture"],
      text: currentQuestion.questionText,
    };
    const info = getContextualCopilot({
      action: "explain",
      question: qData,
      answer: currentTextAnswer || voiceInterview.finalTranscript,
    });
    setCopilotDialog(info);
  };

  const handleImproveAnswer = () => {
    const qData = {
      concepts: currentQuestion.expectedConcepts || [currentQuestion.topic || "Architecture"],
      text: currentQuestion.questionText,
    };
    const info = getContextualCopilot({
      action: "improve",
      question: qData,
      answer: currentTextAnswer || voiceInterview.finalTranscript,
    });
    setCopilotDialog(info);
  };

  const handleGenerateResponse = () => {
    const qData = {
      concepts: currentQuestion.expectedConcepts || [currentQuestion.topic || "Architecture"],
      text: currentQuestion.questionText,
    };
    const info = getContextualCopilot({
      action: "generate",
      question: qData,
      answer: currentTextAnswer || voiceInterview.finalTranscript,
    });
    setCopilotDialog(info);
  };

  const [followUpByIndex, setFollowUpByIndex] = useState({});

  const currentFollowUpState = followUpByIndex[currentIndex] || null;

  const handleFollowupClick = (questionText) => {
    setFollowUpByIndex((prev) => {
      const existing = prev[currentIndex];
      if (existing?.submitted) return prev;
      return {
        ...prev,
        [currentIndex]: {
          selectedQuestion: questionText,
          draftAnswer: existing?.draftAnswer || "",
          submitting: false,
          submitted: false,
          error: null,
          retryable: false,
          evaluation: null,
        },
      };
    });
  };

  const handleFollowUpDraftChange = (value) => {
    setFollowUpByIndex((prev) => {
      const existing = prev[currentIndex];
      if (!existing || existing.submitted) return prev;
      return {
        ...prev,
        [currentIndex]: {
          ...existing,
          draftAnswer: value,
          error: null,
        },
      };
    });
  };

  const handleCancelFollowUp = () => {
    setFollowUpByIndex((prev) => {
      const next = { ...prev };
      delete next[currentIndex];
      return next;
    });
  };

  const handleSubmitFollowUp = async () => {
    const state = followUpByIndex[currentIndex];
    if (!state || state.submitting || state.submitted) return;
    const answer = String(state.draftAnswer || "").trim();
    if (!answer) return;

    const sessionId = interviewIdRef.current;
    const token = localStorage.getItem("token");
    if (!sessionId || !token) {
      setFollowUpByIndex((prev) => ({
        ...prev,
        [currentIndex]: {
          ...prev[currentIndex],
          error: "Active interview session is required before submitting a follow-up.",
          retryable: false,
        },
      }));
      return;
    }

    setFollowUpByIndex((prev) => ({
      ...prev,
      [currentIndex]: {
        ...prev[currentIndex],
        submitting: true,
        error: null,
      },
    }));

    const result = await submitFollowUpAnswerViaAI({
      interviewId: sessionId,
      questionIndex: currentIndex,
      followUpQuestion: state.selectedQuestion,
      followUpAnswer: answer,
      token,
    });

    if (result.ok) {
      setFollowUpByIndex((prev) => ({
        ...prev,
        [currentIndex]: {
          ...prev[currentIndex],
          submitting: false,
          submitted: true,
          error: null,
          retryable: false,
          evaluation: result.data?.followUpEvaluation || null,
        },
      }));
    } else if (result.alreadySubmitted) {
      setFollowUpByIndex((prev) => ({
        ...prev,
        [currentIndex]: {
          ...prev[currentIndex],
          submitting: false,
          submitted: true,
          error: null,
          retryable: false,
          evaluation: result.data?.followUpEvaluation || {
            feedback: "A follow-up answer was already submitted for this question.",
          },
        },
      }));
    } else {
      setFollowUpByIndex((prev) => ({
        ...prev,
        [currentIndex]: {
          ...prev[currentIndex],
          submitting: false,
          submitted: false,
          error: result.error || "Could not evaluate follow-up answer. Please retry.",
          retryable: Boolean(result.retryable),
        },
      }));
    }
  };

  // ---------------------------------------------------------------------------
  // End Interview — persist record, then attempt real AI evaluation
  // ---------------------------------------------------------------------------
  const handleEndInterview = async () => {
    if (saving || evaluating) return;
    setEvaluating(true);
    setSaving(true);

    // Consolidate all answers - flush and capture full active spoken/interim transcript before stopping
    voiceInterview.flushTranscript();
    const completeSpoken = voiceInterview.getCompleteTranscript();
    const activeAnswer = (
      currentTextAnswer ||
      completeSpoken ||
      voiceInterview.finalTranscript ||
      ""
    ).trim();
    answersRef.current[currentIndex] = activeAnswer;
    const finalAnswers = {
      ...answers,
      ...answersRef.current,
      [currentIndex]: activeAnswer,
    };

    // Capture audio metrics for the final question before stopping
    const finalAudio = voiceInterview.getAudioMetrics();
    const updatedAudioMap = { ...questionAudioMetrics };
    if (finalAudio?.isMeasured) {
      updatedAudioMap[currentIndex] = finalAudio;
    }

    // Stop camera and microphone tracks immediately
    cameraVision.stopCamera();
    voiceInterview.stopRecording();
    voiceInterview.stopSpeaking();

    const trackName = activeSession?.category || activeSession?.track || "Technical Mock";
    const roleName = activeSession?.role || "Software";

    const visionData = cameraVision.getSessionAverages();
    const token = localStorage.getItem("token");
    const durationMinutes = Math.max(
      1,
      Math.round((Date.now() - startTimeRef.current) / 60000)
    );

    // -----------------------------------------------------------------------
    // Step 1: Update session with candidate submitted answers (preserve raw inputs safely)
    // -----------------------------------------------------------------------
    let savedInterviewId = interviewIdRef.current;
    const submittedQuestions = sessionQuestions.map((q, idx) => {
      const ans = String(finalAnswers[idx] || "").trim();
      return {
        ...q,
        answerText: ans || "No response submitted",
        score: null,
        feedback: ans ? null : "Question was skipped or no answer provided.",
      };
    });

    if (token) {
      try {
        const saved = await apiRequest("/interviews", {
          method: "POST",
          token,
          body: {
            interviewId: savedInterviewId,
            title: activeSession?.title || `${trackName} Mock Session`,
            role: roleName,
            category: activeSession?.category || trackName,
            topics: activeSession?.topics || ["General"],
            status: "in_progress",
            score: null,
            rating: "Pending",
            durationMinutes: durationMinutes || 1,
            startedAt: new Date(startTimeRef.current),
            completedAt: new Date(),
            questions: submittedQuestions,
            visionMetrics: visionData.hasData ? visionData : undefined,
          },
        });
        savedInterviewId = saved?.interview?.id || saved?.interview?._id || savedInterviewId;
        interviewIdRef.current = savedInterviewId;
      } catch (err) {
        console.warn("Could not persist interview record:", err.message);
      }
    }

    // -----------------------------------------------------------------------
    // Step 2: Attempt per-question AI evaluation via backend
    // -----------------------------------------------------------------------
    let finalEvaluation = null;
    let aiEvaluationSucceeded = false;

    if (token && savedInterviewId) {
      try {
        // Evaluate answers sequentially with slight pacing to prevent 429 rate limit spikes
        const aiEvalResults = [];
        for (let idx = 0; idx < sessionQuestions.length; idx++) {
          const q = sessionQuestions[idx];
          const ansText = finalAnswers[idx] || "";
          try {
            const evalRes = await evaluateAnswerViaAI({
              interviewId: savedInterviewId,
              questionIndex: idx,
              questionText: q.questionText,
              questionType: q.questionType || "technical",
              difficulty: q.difficulty || "Medium",
              answerText: ansText,
              expectedConcepts: q.expectedConcepts || [],
              audioMetrics: updatedAudioMap[idx] || undefined,
              token,
            });
            aiEvalResults.push(evalRes);
          } catch (evalErr) {
            console.warn(`Evaluation call failed for question ${idx + 1}:`, evalErr.message);
            aiEvalResults.push(null);
          }
          if (idx < sessionQuestions.length - 1) {
            await new Promise((r) => setTimeout(r, 500));
          }
        }

        const fulfilledCount = aiEvalResults.filter((r) => r && !r.__failed).length;

        if (fulfilledCount > 0) {
          const finalized = await finalizeInterviewViaAI({
            interviewId: savedInterviewId,
            durationMinutes,
            visionMetrics: visionData.hasData ? visionData : undefined,
            token,
          });

          if (finalized?.success && finalized.evaluation) {
            aiEvaluationSucceeded = true;
            const persistedQuestions = Array.isArray(finalized.interview?.questions)
              ? finalized.interview.questions
              : [];

            const enrichedQuestions = sessionQuestions.map((q, idx) => {
              const aiEval = aiEvalResults[idx];
              const persistedQ = persistedQuestions[idx] || {};
              const isFailed = Boolean(aiEval?.__failed);
              const hasPersistedCode = Boolean(String(persistedQ?.codingSubmission?.code || "").trim());
              const isSkipped = Boolean(
                !hasPersistedCode &&
                ((!isFailed && aiEval?.isSkipped) ||
                  persistedQ.isSkipped ||
                  !String(finalAnswers[idx] || "").trim())
              );
              const qScore = isFailed
                ? null
                : typeof aiEval?.overallScore === "number"
                ? aiEval.overallScore
                : typeof persistedQ.score === "number"
                ? persistedQ.score
                : isSkipped
                ? 0
                : null;

              const evalStatus =
                aiEval?.evaluationStatus ||
                persistedQ.evaluationStatus ||
                (isSkipped ? "skipped" : qScore !== null ? "completed" : "unavailable");

              return {
                ...q,
                answerText: finalAnswers[idx] || "No response submitted",
                score: qScore,
                isSkipped,
                evaluationStatus: evalStatus,
                evaluationReason: aiEval?.evaluationReason || persistedQ.evaluationReason || null,
                feedback:
                  (!isFailed && aiEval?.feedback) ||
                  persistedQ.feedback ||
                  (isSkipped ? "Question was skipped." : isFailed ? aiEval.evaluationReason : null),
                aiEvaluation: !isFailed && aiEval ? aiEval : persistedQ.aiEvaluation || undefined,
                relevanceEvaluation:
                  aiEval?.relevanceEvaluation ||
                  persistedQ.relevanceEvaluation ||
                  undefined,
                originality:
                  aiEval?.originality ||
                  persistedQ.originality ||
                  undefined,
              };
            });

            finalEvaluation = {
              overallScore: finalized.score,
              rating: finalized.rating,
              technicalScore: finalized.evaluation.technicalScore ?? finalized.score,
              communicationScore: finalized.evaluation.communicationScore ?? finalized.score,
              strengths: finalized.evaluation.strengths || [],
              improvements: finalized.evaluation.improvements || [],
              recommendations: finalized.evaluation.recommendations || finalized.evaluation.improvements || [],
              overallRubricSummary: finalized.evaluation.overallRubricSummary || null,
              audioMetrics: finalized.interview?.audioMetrics || null,
              summary: finalized.evaluation.summary,
              questions: enrichedQuestions,
              evaluatedBy: "ai",
            };
          }
        }
      } catch (aiErr) {
        console.warn("AI evaluation flow error:", aiErr.message);
      }
    }

    // -----------------------------------------------------------------------
    // Step 3: Honest fallback if AI evaluation was unavailable
    // -----------------------------------------------------------------------
    if (!aiEvaluationSucceeded) {
      const answeredCount = Object.keys(finalAnswers).filter(
        (k) => finalAnswers[k] && String(finalAnswers[k]).trim().length > 0
      ).length;

      if (answeredCount === 0) {
        finalEvaluation = {
          overallScore: 0,
          technicalScore: 0,
          communicationScore: 0,
          rating: "Not Evaluated",
          strengths: [],
          improvements: [
            "Submit answers to questions to receive a performance score.",
          ],
          summary: `You completed a ${durationMinutes}m session in ${trackName}, but no answers were submitted. (Not Evaluated)`,
          questions: submittedQuestions.map((q) => ({ ...q, score: 0 })),
          evaluatedBy: "none",
        };
      } else {
        finalEvaluation = await evaluateInterviewSession({
          questions: sessionQuestions,
          answers: finalAnswers,
          visionMetrics: visionData,
          trackName,
          roleName,
        });
      }

      // Persist fallback evaluation to MongoDB so Dashboard and History match
      if (token && savedInterviewId) {
        try {
          await apiRequest(`/interviews`, {
            method: "POST",
            token,
            body: {
              interviewId: savedInterviewId,
              title: activeSession?.title || `${trackName} Mock Session`,
              role: roleName,
              category: activeSession?.category || trackName,
              topics: activeSession?.topics || ["General"],
              status: "completed",
              score: finalEvaluation.overallScore,
              rating: finalEvaluation.rating,
              durationMinutes: durationMinutes || 1,
              startedAt: new Date(startTimeRef.current),
              completedAt: new Date(),
              questions: finalEvaluation.questions,
              evaluation: {
                technicalScore: finalEvaluation.technicalScore,
                communicationScore: finalEvaluation.communicationScore,
                overallScore: finalEvaluation.overallScore,
                strengths: finalEvaluation.strengths,
                improvements: finalEvaluation.improvements,
                summary: finalEvaluation.summary,
                recommendations: finalEvaluation.recommendations,
                evaluatedBy: finalEvaluation.evaluatedBy,
              },
              visionMetrics: visionData.hasData ? visionData : undefined,
            },
          });
        } catch (_saveErr) {
          // Non-blocking
        }
      }
    }

    window.dispatchEvent(new Event("dashboard:refresh"));
    setEvaluationResult(finalEvaluation);
    setEvaluating(false);
    setSaving(false);
    setShowEvaluationModal(true);
  };

  // Dynamic status for Copilot
  let copilotStatus = "Ready";
  if (voiceInterview.isRecording) copilotStatus = "Listening";
  else if (evaluating) copilotStatus = "Thinking";

  // Score estimate based on answered questions
  const answeredCount =
    Object.keys(answers).filter((k) => (answers[k] || "").trim().length > 0).length +
    (currentTextAnswer.trim() ? 1 : 0);
  const runningScore = Math.min(
    95,
    60 + Math.round((answeredCount / (totalQuestions || 1)) * 30)
  );

  const presentationConfidence = cameraVision.isCameraActive
    ? cameraVision.metrics[1]?.value || 72
    : 72;

  // Determine initial category from location.state if passed from Dashboard
  const initialCategoryFromState = location.state?.track || location.state?.round;

  const isDsaSession =
    activeSession?.category === "Data Structures & Algorithms" ||
    activeSession?.track === "Data Structures & Algorithms" ||
    activeSession?.role === "DSA" ||
    String(activeSession?.title || "").toLowerCase().includes("dsa");

  if (loadingSession) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#111114",
          color: "#ffffff",
          fontFamily: "inherit",
        }}
      >
        Loading your Prepzo Question Bank session...
      </div>
    );
  }

  return (
    <div
      className={`iv-app ${isDsaSession ? "iv-app-dsa" : ""} ${
        sidebarCollapsed ? "sidebar-collapsed" : ""
      }`}
    >
      {/* 4-Step Selection Flow Modal */}
      {showSetupModal && (
        <InterviewSetupModal
          initialCategory={initialCategoryFromState}
          onSessionStarted={handleSessionStarted}
          onClose={sessionQuestions.length > 0 ? () => setShowSetupModal(false) : null}
        />
      )}

      {/* Exit Confirmation Dialog */}
      {showExitConfirm && (
        <div
          className="dsa-modal-backdrop"
          onClick={() => setShowExitConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-modal-title"
        >
          <div
            className="dsa-modal-card"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") setShowExitConfirm(false);
            }}
          >
            <div className="dsa-modal-header">
              <div className="dsa-modal-title-wrap">
                <AlertTriangle size={20} className="dsa-modal-warn-icon" />
                <h3 id="exit-modal-title">Exit DSA Coding Interview?</h3>
              </div>
              <button
                type="button"
                className="dsa-modal-close-btn"
                onClick={() => setShowExitConfirm(false)}
                title="Cancel and close dialog"
                aria-label="Cancel and close dialog"
              >
                <X size={16} />
              </button>
            </div>

            <div className="dsa-modal-body">
              <p>
                Your written code is safely cached in your browser. Are you sure you want to exit this coding session?
              </p>
              <div className="dsa-modal-notice">
                <span>Session ID:</span> <code>{activeSession?.sessionId || activeSession?.id || "Active Mock"}</code>
              </div>
            </div>

            <div className="dsa-modal-actions">
              <button
                type="button"
                className="dsa-btn-secondary"
                onClick={() => setShowExitConfirm(false)}
              >
                Resume Interview
              </button>
              <button
                type="button"
                className="dsa-btn-danger"
                onClick={() => {
                  setShowExitConfirm(false);
                  navigate("/interview");
                }}
              >
                <LogOut size={14} />
                Confirm & Exit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Left Navigation */}
      <InterviewSidebar
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Main Stage: DSA Coding Workspace vs. Oral/Video Interview */}
      {isDsaSession ? (
        <main
          className="iv-center iv-dsa-full"
          style={{
            flex: 1,
            padding: 0,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            height: "100vh",
          }}
        >
          {/* Top Interview Header */}
          <header className="iv-topbar-dsa">
            {/* Left: Badges & Title */}
            <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "11px",
                  fontWeight: "800",
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  background: "rgba(200, 155, 60, 0.12)",
                  color: "#C89B3C",
                  padding: "5px 12px",
                  borderRadius: "6px",
                  border: "1px solid rgba(200, 155, 60, 0.35)",
                  flexShrink: 0,
                }}
              >
                <Code2 size={13} />
                <span>DSA Coding Interview</span>
              </div>

              <div
                style={{
                  fontSize: "14px",
                  fontWeight: "600",
                  color: "#e6edf3",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
                title={activeSession?.title || "Data Structures & Algorithms Mock"}
              >
                {activeSession?.title || "Data Structures & Algorithms Mock"}
              </div>
            </div>

            {/* Right: Status, Timer, Exit Button */}
            <div style={{ display: "flex", alignItems: "center", gap: "14px", flexShrink: 0 }}>
              {/* Interview Status Badge */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "12px",
                  fontWeight: "600",
                  padding: "4px 10px",
                  borderRadius: "20px",
                  background:
                    activeSession?.status === "completed"
                      ? "rgba(46, 160, 67, 0.15)"
                      : "rgba(56, 139, 253, 0.12)",
                  color: activeSession?.status === "completed" ? "#3fb950" : "#79c0ff",
                  border:
                    activeSession?.status === "completed"
                      ? "1px solid rgba(46, 160, 67, 0.3)"
                      : "1px solid rgba(56, 139, 253, 0.25)",
                }}
              >
                <span
                  style={{
                    width: "7px",
                    height: "7px",
                    borderRadius: "50%",
                    background: activeSession?.status === "completed" ? "#3fb950" : "#388bfd",
                    boxShadow:
                      activeSession?.status === "completed"
                        ? "0 0 6px #3fb950"
                        : "0 0 6px #388bfd",
                  }}
                />
                {activeSession?.status === "completed"
                  ? "Submitted & Evaluated"
                  : "Live Coding Session"}
              </div>

              {/* Countdown Timer */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "13px",
                  color: secondsRemaining <= 300 ? "#f85149" : "#c9d1d9",
                  background: "#1c2027",
                  padding: "5px 12px",
                  borderRadius: "6px",
                  border:
                    secondsRemaining <= 300
                      ? "1px solid rgba(248, 81, 73, 0.4)"
                      : "1px solid #30363d",
                }}
                title="Time remaining in this session"
              >
                <Clock
                  size={14}
                  style={{
                    color: secondsRemaining <= 300 ? "#f85149" : "var(--iv-gold, #C89B3C)",
                  }}
                />
                <span style={{ fontWeight: "700" }}>{formatTimer(secondsRemaining)}</span>
                <span style={{ color: "#8b949e", fontSize: "11px" }}>left</span>
              </div>

              {/* Exit Interview Button */}
              <button
                type="button"
                onClick={() => setShowExitConfirm(true)}
                title="Exit Interview Session"
                aria-label="Exit Interview Session"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "rgba(248, 81, 73, 0.1)",
                  border: "1px solid rgba(248, 81, 73, 0.3)",
                  color: "#f85149",
                  fontSize: "12.5px",
                  fontWeight: "600",
                  padding: "6px 12px",
                  borderRadius: "6px",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "rgba(248, 81, 73, 0.2)";
                  e.currentTarget.style.borderColor = "rgba(248, 81, 73, 0.5)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "rgba(248, 81, 73, 0.1)";
                  e.currentTarget.style.borderColor = "rgba(248, 81, 73, 0.3)";
                }}
              >
                <LogOut size={13} />
                <span>Exit</span>
              </button>
            </div>
          </header>

          <WorkspaceErrorBoundary scope="workspace">
            <CodingWorkspace
              session={activeSession}
              question={currentQuestion}
              onFinalized={(updatedSession) => {
                setActiveSession(updatedSession);
                if (Array.isArray(updatedSession?.questions) && updatedSession.questions.length > 0) {
                  setSessionQuestions(updatedSession.questions);
                }
                if (updatedSession?.evaluation) {
                  setEvaluationResult({
                    ...updatedSession.evaluation,
                    rating: updatedSession.rating || updatedSession.evaluation.rating,
                    questions: updatedSession.questions || sessionQuestions,
                  });
                  setShowEvaluationModal(true);
                }
              }}
            />
          </WorkspaceErrorBoundary>
        </main>
      ) : (
        <>
          {/* Center Main Stage */}
          <main className="iv-center">
            <div className="iv-topbar">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  width: "100%",
                }}
              >
                <InterviewHeader
                  title={
                    activeSession?.title ||
                    `${activeSession?.category || "Technical"} Mock Session`
                  }
                  category={activeSession?.category || "Technical Round"}
                  currentLabel={
                    currentQuestion.topic || activeSession?.track || "Question Bank"
                  }
                  difficulty={currentQuestion.difficulty || "Medium"}
                  timeRemainingLabel={`Est. ${Math.ceil(
                    secondsRemaining / 60
                  )} min remaining`}
                  isLive={cameraVision.isCameraActive}
                />

                <button
                  type="button"
                  className="iv-icon-btn"
                  title="Start New Session"
                  onClick={() => setShowSetupModal(true)}
                  style={{
                    width: "auto",
                    padding: "8px 14px",
                    fontSize: "12px",
                    fontWeight: "600",
                    color: "var(--iv-gold, #C89B3C)",
                    border: "1px solid rgba(200, 155, 60, 0.3)",
                    background: "rgba(200, 155, 60, 0.08)",
                    whiteSpace: "nowrap",
                    marginTop: "16px",
                  }}
                >
                  + Configure Session
                </button>
              </div>

              <InterviewWidgets
                timeLeft={formatTimer(secondsRemaining)}
                score={runningScore}
                confidence={presentationConfidence}
                questionsLeft={Math.max(0, totalQuestions - currentIndex - 1)}
                totalQuestions={totalQuestions}
              />
            </div>

            {/* Live Question Card connected to Question Bank */}
            <QuestionCard
              questionNumber={currentIndex + 1}
              questionText={currentQuestion.questionText || "Loading question..."}
              category={currentQuestion.category || activeSession?.category}
              topic={currentQuestion.topic}
              difficulty={currentQuestion.difficulty || "Medium"}
              sourceLabel={currentQuestion.sourceLabel || "QUESTION BANK"}
              hint={
                currentQuestion.hint || "Focus on structured reasoning and edge cases."
              }
              expectedConcepts={currentQuestion.expectedConcepts || []}
              companies={currentQuestion.companies || []}
              isSpeaking={voiceInterview.isSpeaking}
              onSpeakQuestion={() => {
                const txt = currentQuestion.questionText;
                if (voiceInterview.isSpeaking) {
                  voiceInterview.stopSpeaking();
                } else if (txt) {
                  voiceInterview.speakQuestion(txt, true);
                }
              }}
              onExpand={() => {}}
              onBookmark={() => {}}
              onCopy={() => {
                if (currentQuestion.questionText) {
                  navigator.clipboard.writeText(currentQuestion.questionText);
                }
              }}
            />

            <AnswerPanel
              mode={activeInputMode}
              onModeChange={handleModeChange}
              finalTranscript={voiceInterview.finalTranscript}
              interimTranscript={voiceInterview.interimTranscript}
              textAnswer={currentTextAnswer}
              onTextAnswerChange={handleTextChange}
              isRecording={voiceInterview.isRecording}
              isPaused={voiceInterview.isPaused}
              micError={voiceInterview.micError}
              audioMetrics={voiceInterview.liveAudioMetrics}
              onStartRecording={voiceInterview.startRecording}
              onRestartRecording={voiceInterview.restartRecording}
              onPauseRecording={voiceInterview.pauseRecording}
              onStopRecording={voiceInterview.stopRecording}
              onCopyTranscript={() => {
                const full = currentTextAnswer || voiceInterview.finalTranscript;
                if (full) navigator.clipboard.writeText(full);
              }}
              onPrevious={handlePrevious}
              onSkip={handleNext}
              onEndInterview={handleEndInterview}
              onNextQuestion={handleNext}
              isFirstQuestion={currentIndex === 0}
              isLastQuestion={currentIndex === totalQuestions - 1}
              isSubmitting={saving || evaluating}
            />

            <ProgressTimeline
              totalQuestions={totalQuestions}
              currentIndex={currentIndex}
            />
          </main>

          {/* Right Column: AI Camera & Prepzo Copilot */}
          <CopilotPanel
            status={copilotStatus}
            analysingText={
              voiceInterview.isRecording
                ? "Listening to your technical explanation in real-time..."
                : evaluating
                ? "Running AI evaluation — please wait…"
                : `Evaluating architecture and trade-offs for Question ${
                    currentIndex + 1
                  }.`
            }
            followups={currentQuestion.followups}
            hintPrefix="Focus on "
            hintBold={currentQuestion.topic || "Core Principles"}
            hintSuffix=" — interviewers evaluate structured reasoning and failure mitigation."
            cameraProps={{
              videoRef: cameraVision.videoRef,
              isCameraActive: cameraVision.isCameraActive,
              hasPermission: cameraVision.hasPermission,
              permissionError: cameraVision.permissionError,
              isModelLoading: cameraVision.isModelLoading,
              faceDetected: cameraVision.faceDetected,
              metrics: cameraVision.metrics,
              feedback: cameraVision.feedback,
              onStartCamera: cameraVision.startCamera,
              onStopCamera: cameraVision.stopCamera,
              onExpand: () => {},
              onSettings: () => {},
            }}
            copilotResponse={copilotDialog}
            onClearResponse={() => setCopilotDialog(null)}
            onExplainConcept={handleExplainConcept}
            onImproveAnswer={handleImproveAnswer}
            onGenerateResponse={handleGenerateResponse}
            onFollowupClick={handleFollowupClick}
            followUpState={currentFollowUpState}
            onFollowUpDraftChange={handleFollowUpDraftChange}
            onSubmitFollowUp={handleSubmitFollowUp}
            onCancelFollowUp={handleCancelFollowUp}
          />
        </>
      )}

      {/* End-of-Mock Performance Evaluation Modal */}
      <EvaluationModal
        isOpen={showEvaluationModal}
        sessionId={activeSession?.id || activeSession?._id || interviewIdRef.current}
        evaluation={evaluationResult}
        visionMetrics={cameraVision.getSessionAverages()}
        audioMetrics={evaluationResult?.audioMetrics || voiceInterview.getAudioMetrics()}
        questions={evaluationResult?.questions || sessionQuestions}
        onCloseToDashboard={() => {
          setShowEvaluationModal(false);
          navigate("/dashboard");
        }}
        onViewHistory={() => {
          setShowEvaluationModal(false);
          navigate("/mock-history");
        }}
      />
    </div>
  );
}
