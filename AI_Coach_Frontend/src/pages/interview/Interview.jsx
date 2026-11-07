import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { apiRequest } from "../../services/api";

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

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [currentTextAnswer, setCurrentTextAnswer] = useState("");
  const [activeInputMode, setActiveInputMode] = useState("voice");

  const [saving, setSaving] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationResult, setEvaluationResult] = useState(null);
  const [showEvaluationModal, setShowEvaluationModal] = useState(false);
  const [copilotDialog, setCopilotDialog] = useState(null);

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

  // Synchronize current answer text with voice transcript
  useEffect(() => {
    if (voiceInterview.finalTranscript) {
      setCurrentTextAnswer(voiceInterview.finalTranscript);
      setAnswers((prev) => ({
        ...prev,
        [currentIndex]: voiceInterview.finalTranscript,
      }));
    }
  }, [voiceInterview.finalTranscript, currentIndex]);

  // Track session timer countdown
  useEffect(() => {
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      const remaining = Math.max(0, 25 * 60 - elapsed);
      setSecondsRemaining(remaining);
    }, 1000);

    return () => clearInterval(timer);
  }, []);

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
    setAnswers({});
    setCurrentTextAnswer("");
    startTimeRef.current = Date.now();
    setShowSetupModal(false);

    // Update URL so refreshing preserves the exact same question bank questions
    navigate(`/interview?sessionId=${newSession.id || newSession.sessionId}`, {
      replace: true,
    });
  };

  // Switch questions safely, preserving text
  const navigateToQuestion = useCallback(
    (newIndex) => {
      // Save current answer
      const activeAnswer = currentTextAnswer || voiceInterview.finalTranscript;
      setAnswers((prev) => ({
        ...prev,
        [currentIndex]: activeAnswer,
      }));

      // Stop speech & voice for smooth transition
      voiceInterview.stopSpeaking();
      voiceInterview.stopRecording();

      setCurrentIndex(newIndex);
      const nextAnswer = answers[newIndex] || "";
      setCurrentTextAnswer(nextAnswer);
      voiceInterview.resetTranscript(nextAnswer);
      setCopilotDialog(null);
    },
    [currentIndex, currentTextAnswer, voiceInterview, answers]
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

  const handleFollowupClick = (questionText) => {
    setCopilotDialog({
      title: "Follow-up Probe Guidance",
      text: `When addressing "${questionText}", explicitly identify the trade-off, state the failure boundary, and provide the mitigating mechanism.`,
    });
  };

  // ---------------------------------------------------------------------------
  // End Interview — persist record, then attempt real AI evaluation
  // ---------------------------------------------------------------------------
  const handleEndInterview = async () => {
    if (saving || evaluating) return;
    setEvaluating(true);
    setSaving(true);

    // Stop camera and microphone tracks immediately
    cameraVision.stopCamera();
    voiceInterview.stopRecording();
    voiceInterview.stopSpeaking();

    // Consolidate all answers
    const activeAnswer = currentTextAnswer || voiceInterview.finalTranscript;
    const finalAnswers = {
      ...answers,
      [currentIndex]: activeAnswer,
    };

    const trackName = activeSession?.category || activeSession?.track || "Technical Mock";
    const roleName = activeSession?.role || "Software";

    const visionData = cameraVision.getSessionAverages();
    const token = localStorage.getItem("token");
    const durationMinutes = Math.max(
      1,
      Math.round((Date.now() - startTimeRef.current) / 60000)
    );

    // -----------------------------------------------------------------------
    // Step 1: Update session with candidate submitted answers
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
            status: "completed",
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
        const aiEvalResults = await Promise.allSettled(
          sessionQuestions.map((q, idx) =>
            evaluateAnswerViaAI({
              interviewId: savedInterviewId,
              questionIndex: idx,
              questionText: q.questionText,
              questionType: q.questionType || "technical",
              difficulty: q.difficulty || "Medium",
              answerText: finalAnswers[idx] || "",
              expectedConcepts: q.expectedConcepts || [],
              token,
            })
          )
        );

        const fulfilledEvals = aiEvalResults
          .map((r) => (r.status === "fulfilled" ? r.value : null))
          .filter(Boolean);

        if (fulfilledEvals.length > 0) {
          const finalized = await finalizeInterviewViaAI({
            interviewId: savedInterviewId,
            token,
          });

          if (finalized?.success && finalized.evaluation) {
            aiEvaluationSucceeded = true;
            const enrichedQuestions = sessionQuestions.map((q, idx) => {
              const aiEval = fulfilledEvals[idx];
              const qScore =
                aiEval?.overallScore ??
                (String(finalAnswers[idx] || "").trim() ? null : 0);
              return {
                ...q,
                answerText: finalAnswers[idx] || "No response submitted",
                score: qScore,
                feedback:
                  aiEval?.feedback ||
                  (qScore === 0 ? "Question was skipped." : null),
                aiEvaluation: aiEval || undefined,
              };
            });

            finalEvaluation = {
              overallScore: finalized.score,
              rating: finalized.rating,
              technicalScore: finalized.score,
              communicationScore: finalized.score,
              strengths: finalized.evaluation.strengths || [],
              improvements: finalized.evaluation.improvements || [],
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
    <div className="iv-app">
      {/* 4-Step Selection Flow Modal */}
      {showSetupModal && (
        <InterviewSetupModal
          initialCategory={initialCategoryFromState}
          onSessionStarted={handleSessionStarted}
          onClose={sessionQuestions.length > 0 ? () => setShowSetupModal(false) : null}
        />
      )}

      {/* Left Navigation */}
      <InterviewSidebar />

      {/* Center Main Stage */}
      <main className="iv-center">
        <div className="iv-topbar">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", width: "100%" }}>
            <InterviewHeader
              title={activeSession?.title || `${activeSession?.category || "Technical"} Mock Session`}
              category={activeSession?.category || "Technical Round"}
              currentLabel={currentQuestion.topic || activeSession?.track || "Question Bank"}
              difficulty={currentQuestion.difficulty || "Medium"}
              timeRemainingLabel={`Est. ${Math.ceil(secondsRemaining / 60)} min remaining`}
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
          hint={currentQuestion.hint || "Focus on structured reasoning and edge cases."}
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
          onModeChange={setActiveInputMode}
          finalTranscript={voiceInterview.finalTranscript}
          interimTranscript={voiceInterview.interimTranscript}
          textAnswer={currentTextAnswer}
          onTextAnswerChange={handleTextChange}
          isRecording={voiceInterview.isRecording}
          isPaused={voiceInterview.isPaused}
          micError={voiceInterview.micError}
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
            : `Evaluating architecture and trade-offs for Question ${currentIndex + 1}.`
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
      />

      {/* End-of-Mock Performance Evaluation Modal */}
      <EvaluationModal
        isOpen={showEvaluationModal}
        evaluation={evaluationResult}
        visionMetrics={cameraVision.getSessionAverages()}
        questions={sessionQuestions}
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
