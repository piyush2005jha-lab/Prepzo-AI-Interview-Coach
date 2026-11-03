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

const QUESTIONS = [
  {
    text: "Tell me about a time you had to debug a tricky production issue.",
    hint: "Focus on your root cause analysis, telemetry, and how you verified the fix.",
    concepts: ["Root Cause Analysis", "Telemetry & Logs", "Incident Mitigation"],
    questionType: "behavioral",
    difficulty: "Medium",
    followups: [
      "How did you verify the bug was actually resolved in production?",
      "What automated tests or alerts did you add to prevent recurrence?",
      "How did you communicate incident impact to business stakeholders?",
    ],
    hintPrefix: "Focus on your ",
    hintBold: "observability and rollback strategy",
    hintSuffix: " — interviewers check whether you prevented user impact before deep root-cause digging.",
  },
  {
    text: "How would you design a rate limiter for a public API?",
    hint: "Think about token bucket vs sliding window counter trade-offs in distributed setups.",
    concepts: ["Token Bucket", "Sliding Window", "Distributed Redis", "Race Conditions"],
    questionType: "system_design",
    difficulty: "Medium",
    followups: [
      "How do you synchronize rate limit counters across multiple server nodes?",
      "What HTTP status code and response headers do you return when throttled?",
      "How would you handle sudden bursty traffic while protecting downstream DBs?",
    ],
    hintPrefix: "Consider discussing ",
    hintBold: "Redis Lua scripts",
    hintSuffix: " to guarantee atomic increment operations across distributed API gateways.",
  },
  {
    text: "Design a URL shortening service like Bitly — walk me through your high-level architecture, and how you'd handle collision resistance at scale.",
    hint: "Think about the trade-off between base62 encoding and a counter-based ID generator before deciding your hashing strategy.",
    concepts: ["Base62 Encoding", "Distributed ID Generator", "Consistent Hashing", "DB Sharding"],
    questionType: "system_design",
    difficulty: "Hard",
    followups: [
      "How would you handle a hot key that suddenly goes viral?",
      "What happens if two users request the same custom alias simultaneously?",
      "How would you scale this to 10B redirects per day?",
    ],
    hintPrefix: "Consider mentioning ",
    hintBold: "consistent hashing",
    hintSuffix: " for your cache layer — interviewers probe for it right after collision handling.",
  },
  {
    text: "How would you scale a chat application to support 1M concurrent users?",
    hint: "Consider WebSocket connection pooling, pub/sub fan-out, and horizontal server clustering.",
    concepts: ["WebSockets", "Pub/Sub Messaging", "Horizontal Scaling", "Connection State"],
    questionType: "system_design",
    difficulty: "Hard",
    followups: [
      "How do you manage connection state if a WebSocket node suddenly crashes?",
      "How does Redis or Kafka guarantee message ordering across private chats?",
      "What is your caching strategy for recent message history?",
    ],
    hintPrefix: "Highlight how a ",
    hintBold: "distributed pub/sub broker (like Redis or Kafka)",
    hintSuffix: " decouples connected client nodes from message routing logic.",
  },
  {
    text: "Walk me through how you would design a multi-channel notification system.",
    hint: "Think about push, email, and SMS channels, priority queues, and delivery guarantees.",
    concepts: ["Priority Queueing", "Idempotency", "Rate Limiting", "Delivery Guarantees"],
    questionType: "system_design",
    difficulty: "Medium",
    followups: [
      "How do you ensure idempotency so users never receive duplicate SMS?",
      "What exponential backoff strategy do you use for third-party push gateways?",
      "How do you respect user opt-outs and regulatory quiet hours?",
    ],
    hintPrefix: "Be sure to emphasize ",
    hintBold: "idempotency keys and event deduplication",
    hintSuffix: " to prevent duplicate payment or critical alerts during retry storms.",
  },
];

export default function Interview() {
  const navigate = useNavigate();
  const location = useLocation();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [currentTextAnswer, setCurrentTextAnswer] = useState("");
  const [activeInputMode, setActiveInputMode] = useState("voice");

  const [saving, setSaving] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationResult, setEvaluationResult] = useState(null);
  const [showEvaluationModal, setShowEvaluationModal] = useState(false);
  const [copilotDialog, setCopilotDialog] = useState(null);

  // Track the MongoDB interview record ID created when the session ends
  const interviewIdRef = useRef(null);

  const startTimeRef = useRef(Date.now());
  const [secondsRemaining, setSecondsRemaining] = useState(25 * 60);

  // Initialize hooks
  const cameraVision = useCameraVision();
  const voiceInterview = useVoiceInterview();

  const totalQuestions = QUESTIONS.length;
  const currentQuestion = QUESTIONS[currentIndex] ?? QUESTIONS[0];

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
    const info = getContextualCopilot({
      action: "explain",
      question: currentQuestion,
      answer: currentTextAnswer || voiceInterview.finalTranscript,
    });
    setCopilotDialog(info);
  };

  const handleImproveAnswer = () => {
    const info = getContextualCopilot({
      action: "improve",
      question: currentQuestion,
      answer: currentTextAnswer || voiceInterview.finalTranscript,
    });
    setCopilotDialog(info);
  };

  const handleGenerateResponse = () => {
    const info = getContextualCopilot({
      action: "generate",
      question: currentQuestion,
      answer: currentTextAnswer || voiceInterview.finalTranscript,
    });
    setCopilotDialog(info);
  };

  const handleFollowupClick = (questionText) => {
    setCopilotDialog({
      title: "Follow-up Probe Guidance",
      text: `When addressing "${questionText}", explicitly identify the trade-off, state the failure boundary, and provide the mitigating architectural mechanism.`,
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

    const trackName = location.state?.track || "Software Assessment";
    const roundName = location.state?.round || "";
    const roleName = roundName.includes("HR")
      ? "HR"
      : roundName.includes("DESIGN")
      ? "System Design"
      : "Software";

    const visionData = cameraVision.getSessionAverages();
    const token = localStorage.getItem("token");
    const durationMinutes = Math.max(
      1,
      Math.round((Date.now() - startTimeRef.current) / 60000)
    );
    const allConcepts = QUESTIONS.flatMap((q) => q.concepts || []);

    // -----------------------------------------------------------------------
    // Step 1: Run client-side keyword evaluation as baseline
    // -----------------------------------------------------------------------
    const clientEvaluation = await evaluateInterviewSession({
      questions: QUESTIONS,
      answers: finalAnswers,
      visionMetrics: visionData,
      trackName,
      roleName,
    });

    // -----------------------------------------------------------------------
    // Step 2: Persist interview record to MongoDB (using client evaluation)
    // -----------------------------------------------------------------------
    let savedInterviewId = null;
    if (token) {
      try {
        const saved = await apiRequest("/interviews", {
          method: "POST",
          token,
          body: {
            title: `${trackName} Mock`,
            role: roleName,
            topics: allConcepts.length > 0 ? allConcepts : ["System Design", "DSA"],
            score: clientEvaluation.overallScore,
            rating: clientEvaluation.rating,
            durationMinutes: durationMinutes || 15,
            startedAt: new Date(startTimeRef.current),
            completedAt: new Date(),
            questions: clientEvaluation.questions,
            evaluation: {
              technicalScore: clientEvaluation.technicalScore,
              communicationScore: clientEvaluation.communicationScore,
              overallScore: clientEvaluation.overallScore,
              strengths: clientEvaluation.strengths,
              improvements: clientEvaluation.improvements,
              summary: clientEvaluation.summary,
              recommendations: clientEvaluation.recommendations,
              evaluatedBy: "keyword",
            },
            visionMetrics: visionData.hasData ? visionData : undefined,
          },
        });
        savedInterviewId = saved?.interview?.id;
        interviewIdRef.current = savedInterviewId;
        window.dispatchEvent(new Event("dashboard:refresh"));
      } catch (err) {
        console.warn("Could not save interview record:", err.message);
      }
    }

    // -----------------------------------------------------------------------
    // Step 3: Attempt per-question AI evaluation via backend (non-blocking)
    // -----------------------------------------------------------------------
    let finalEvaluation = clientEvaluation;

    if (token && savedInterviewId) {
      try {
        const aiEvalResults = await Promise.allSettled(
          QUESTIONS.map((q, idx) =>
            evaluateAnswerViaAI({
              interviewId: savedInterviewId,
              questionIndex: idx,
              questionText: q.text,
              questionType: q.questionType || "technical",
              difficulty: q.difficulty || "Medium",
              answerText: finalAnswers[idx] || "",
              expectedConcepts: q.concepts || [],
              token,
            })
          )
        );

        // Merge AI per-question results into the evaluation
        const enrichedQuestions = clientEvaluation.questions.map((qReview, idx) => {
          const aiResult = aiEvalResults[idx];
          if (aiResult.status === "fulfilled" && aiResult.value) {
            const aiEval = aiResult.value;
            return {
              ...qReview,
              score: aiEval.overallScore ?? qReview.score,
              feedback: aiEval.feedback || qReview.feedback,
              aiEvaluation: aiEval,
            };
          }
          return qReview;
        });

        // Compute session-level score from AI results
        const aiScored = enrichedQuestions.filter((q) => q.aiEvaluation);
        if (aiScored.length > 0) {
          const aiOverall = Math.round(
            aiScored.reduce((s, q) => s + (q.aiEvaluation?.overallScore ?? q.score), 0) /
              aiScored.length
          );

          let aiRating = "Average";
          if (aiOverall >= 85) aiRating = "Excellent";
          else if (aiOverall >= 70) aiRating = "Good";
          else if (aiOverall < 50) aiRating = "Poor";

          const allStrengths = [...new Set(aiScored.flatMap((q) => q.aiEvaluation?.strengths || []))].slice(0, 5);
          const allImprovements = [...new Set(aiScored.flatMap((q) => q.aiEvaluation?.improvements || []))].slice(0, 5);

          finalEvaluation = {
            ...clientEvaluation,
            overallScore: aiOverall,
            rating: aiRating,
            strengths: allStrengths.length > 0 ? allStrengths : clientEvaluation.strengths,
            improvements: allImprovements.length > 0 ? allImprovements : clientEvaluation.improvements,
            summary: `AI-evaluated session: ${aiOverall}/100 (${aiRating}). ${aiScored.length}/${QUESTIONS.length} answers graded by LLM rubric.`,
            questions: enrichedQuestions,
            evaluatedBy: "ai",
          };

          // Update the persisted record with AI scores
          try {
            await apiRequest(`/interviews/${savedInterviewId}/finalize`, {
              method: "POST",
              token,
            });
          } catch (_) {
            // Non-critical
          }
        }
      } catch (aiErr) {
        console.warn("AI evaluation pass failed:", aiErr.message);
      }
    }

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
  const runningScore = Math.min(95, 60 + Math.round((answeredCount / totalQuestions) * 30));

  // Confidence widget: use real presentation confidence from camera if active, otherwise baseline
  const presentationConfidence = cameraVision.isCameraActive
    ? cameraVision.metrics[1]?.value || 72
    : 72;

  return (
    <div className="iv-app">
      {/* Left Navigation */}
      <InterviewSidebar />

      {/* Center Main Stage */}
      <main className="iv-center">
        <div className="iv-topbar">
          <InterviewHeader
            title={`${location.state?.track || "System Design"} Mock Session`}
            category={location.state?.round || "Technical Round"}
            timeRemainingLabel={`Est. ${Math.ceil(secondsRemaining / 60)} min remaining`}
            isLive={cameraVision.isCameraActive}
          />

          <InterviewWidgets
            timeLeft={formatTimer(secondsRemaining)}
            score={runningScore}
            confidence={presentationConfidence}
            questionsLeft={totalQuestions - currentIndex - 1}
            totalQuestions={totalQuestions}
          />
        </div>

        <QuestionCard
          questionNumber={currentIndex + 1}
          questionText={currentQuestion.text}
          hint={currentQuestion.hint}
          expectedConcepts={currentQuestion.concepts}
          isSpeaking={voiceInterview.isSpeaking}
          onSpeakQuestion={() => {
            if (voiceInterview.isSpeaking) {
              voiceInterview.stopSpeaking();
            } else {
              voiceInterview.speakQuestion(currentQuestion.text, true);
            }
          }}
          onExpand={() => {}}
          onBookmark={() => {}}
          onCopy={() => navigator.clipboard.writeText(currentQuestion.text)}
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
        hintPrefix={currentQuestion.hintPrefix}
        hintBold={currentQuestion.hintBold}
        hintSuffix={currentQuestion.hintSuffix}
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
        questions={QUESTIONS}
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
