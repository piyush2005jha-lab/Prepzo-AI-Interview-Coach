import express from "express";
import {
  register,
  login,
  getMe,
  googleLogin,
  googleRedirect,
  googleCallback,
  requestPasswordReset,
  verifyPasswordResetOtp,
  resetPassword,
} from "../controllers/auth.controller.js";
import authMiddleware from "../middleware/auth.middleware.js";

const router = express.Router();

// Lightweight in-memory throttling for sensitive auth endpoints. In production,
// use a shared Redis-backed limiter when running multiple backend instances.
const attempts = new Map();
function authRateLimit({ limit = 10, windowMs = 15 * 60 * 1000 } = {}) {
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const current = attempts.get(key);
    if (!current || current.resetAt <= now) {
      attempts.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (current.count >= limit) {
      res.set("Retry-After", String(Math.ceil((current.resetAt - now) / 1000)));
      return res.status(429).json({ success: false, message: "Too many attempts. Please wait a little and try again." });
    }
    current.count += 1;
    return next();
  };
}

router.post("/register", authRateLimit({ limit: 8 }), register);
router.post("/login", authRateLimit({ limit: 15 }), login);
router.post("/google", authRateLimit({ limit: 10 }), googleLogin);
router.get("/google", googleRedirect);
router.get("/google/callback", googleCallback);
router.post("/forgot-password", authRateLimit({ limit: 4 }), requestPasswordReset);
router.post("/verify-reset-otp", authRateLimit({ limit: 8 }), verifyPasswordResetOtp);
router.post("/reset-password", authRateLimit({ limit: 8 }), resetPassword);
router.get("/me", authMiddleware, getMe);
export default router;
