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
} from "../controllers/interview.controller.js";

const router = express.Router();

router.use(authMiddleware);

router.post("/session", createInterviewSession);
router.get("/topics", getInterviewTopics);
router.post("/", recordInterview);
router.get("/", getInterviews);
router.get("/stats", getMockHistoryStats);
router.get("/:id", getInterviewById);
router.get("/:id/report", getInterviewReport);
router.get("/:id/report/status", getInterviewReportStatus);
router.post("/:id/evaluate-answer", evaluateAnswer);
router.post("/:id/finalize", finalizeInterview);

export default router;
