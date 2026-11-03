import express from "express";
import authMiddleware from "../middleware/auth.middleware.js";
import {
  getSettings,
  updateProfile,
  updateAppearance,
  updateNotifications,
  updateInterviewPreferences,
  updatePassword,
  getSessions,
  deleteSession,
  deleteOtherSessions,
  exportData,
  deleteAccount,
  sendFeedback,
} from "../controllers/settings.controller.js";

const router = express.Router();

// All settings routes are protected by JWT authentication
router.use(authMiddleware);

router.get("/", getSettings);
router.put("/profile", updateProfile);
router.put("/appearance", updateAppearance);
router.put("/notifications", updateNotifications);
router.put("/interview-preferences", updateInterviewPreferences);
router.put("/security/password", updatePassword);

router.get("/sessions", getSessions);
router.delete("/sessions/others", deleteOtherSessions);
router.delete("/sessions/:sessionId", deleteSession);

router.post("/data-export", exportData);
router.post("/account-deletion", deleteAccount);
router.post("/feedback", sendFeedback);

export default router;
