// src/routes/analytics.routes.js
import express from "express";
import authMiddleware from "../middleware/auth.middleware.js";
import {
  getOverview,
  getPerformanceTrends,
  getTrackPerformance,
  getRecentSessions,
  getQuestionTypes,
  getStrengthsWeaknesses,
  getInsights,
  getRecommendedMock,
} from "../controllers/analytics.controller.js";

const router = express.Router();
router.use(authMiddleware);

router.get("/overview", getOverview);
router.get("/trends", getPerformanceTrends);
router.get("/track-performance", getTrackPerformance);
router.get("/recent-sessions", getRecentSessions);
router.get("/question-types", getQuestionTypes);
router.get("/strengths-weaknesses", getStrengthsWeaknesses);
router.get("/insights", getInsights);
router.get("/recommended-mock", getRecommendedMock);

export default router;
