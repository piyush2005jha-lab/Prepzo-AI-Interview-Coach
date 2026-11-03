import express from "express";
import authMiddleware from "../middleware/auth.middleware.js";
import {
  getAchievements,
  getAchievementProgress,
  getAchievementMilestones,
  getAchievementById,
  evaluateUserAchievements,
  markAchievementNotificationsSeen,
  shareAchievement,
} from "../controllers/achievement.controller.js";

const router = express.Router();

// Protect all achievement endpoints with JWT authentication
router.use(authMiddleware);

router.get("/", getAchievements);
router.get("/progress", getAchievementProgress);
router.get("/milestones", getAchievementMilestones);
router.post("/evaluate", evaluateUserAchievements);
router.post("/notifications/ack", markAchievementNotificationsSeen);
router.get("/:achievementId", getAchievementById);
router.post("/:achievementId/share", shareAchievement);

export default router;
