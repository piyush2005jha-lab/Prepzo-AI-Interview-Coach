import express from "express";
import authMiddleware from "../middleware/auth.middleware.js";
import {
  createInterviewSession,
  getInterviewTopics,
  recordInterview,
  getInterviews,
  getMockHistoryStats,
  getInterviewById,
  getInterviewReport,
  getInterviewReportStatus,
  evaluateAnswer,
  finalizeInterview,
  runInterviewCode,
  submitInterviewCode,
  submitInterviewAnswerAsync,
  getEvaluationJobStatus,
  getSessionActiveEvaluation,
  retryEvaluationJobEndpoint,
  retryInterviewEvaluation,
  generateDynamicFollowUpsEndpoint,
  evaluateDynamicFollowUpsEndpoint,
  submitFollowUpAnswer,
} from "../controllers/interview.controller.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/session", createInterviewSession);
router.get("/topics", getInterviewTopics);
router.post("/", recordInterview);
router.get("/", getInterviews);
router.get("/stats", getMockHistoryStats);
// Async evaluation job status & retry routes (must precede /:id)
router.get("/evaluations/:evaluationId", getEvaluationJobStatus);
router.post("/evaluations/:evaluationId/retry", retryEvaluationJobEndpoint);
router.get("/:id", getInterviewById);
router.get("/:id/evaluation-status", getSessionActiveEvaluation);
router.get("/:id/report", getInterviewReport);
router.get("/:id/report/status", getInterviewReportStatus);
router.post("/:id/evaluate-answer", evaluateAnswer);
router.post("/:id/submit-answer", submitInterviewAnswerAsync);
router.post("/:id/questions/:questionIndex/follow-up", submitFollowUpAnswer);
router.post("/:id/finalize", finalizeInterview);
router.post("/:id/run-code", runInterviewCode);
router.post("/:id/submit-code", submitInterviewCode);
router.post("/:id/retry-evaluation", retryInterviewEvaluation);
router.post("/:id/follow-ups/generate", generateDynamicFollowUpsEndpoint);
router.post("/:id/follow-ups/evaluate", evaluateDynamicFollowUpsEndpoint);

export default router;
