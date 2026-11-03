import express from "express";
import authMiddleware from "../middleware/auth.middleware.js";
import {
  getAIInsightsOverview,
  getAIInsightsReadiness,
  getAIInsightsStrengthsWeaknesses,
  getAIInsightsSkills,
  getAIInsightsPerformanceTrend,
  getAIInsightsActionPlan,
  createOrRegenerateActionPlan,
  updateActionPlanTaskStatus,
  getTargetRoleReadiness,
  updateTargetRole,
  updateReadinessGoals,
  postPersonalAIMentorQuestion,
  getInsightEvidence,
} from "../controllers/aiInsights.controller.js";

const router = express.Router();

// Protect all AI Insights routes with JWT authentication
router.use(authMiddleware);

router.get("/overview", getAIInsightsOverview);
router.get("/readiness", getAIInsightsReadiness);
router.get("/strengths-weaknesses", getAIInsightsStrengthsWeaknesses);
router.get("/skills", getAIInsightsSkills);
router.get("/performance-trend", getAIInsightsPerformanceTrend);

router.get("/action-plan", getAIInsightsActionPlan);
router.post("/action-plan", createOrRegenerateActionPlan);
router.patch("/action-plan/:taskId", updateActionPlanTaskStatus);

router.get("/target-role", getTargetRoleReadiness);
router.put("/target-role", updateTargetRole);

router.put("/goals", updateReadinessGoals);

router.post("/mentor", postPersonalAIMentorQuestion);

router.get("/evidence/:referenceId", getInsightEvidence);

export default router;
