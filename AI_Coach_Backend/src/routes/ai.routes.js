import express from "express";
import authMiddleware from "../middleware/auth.middleware.js";
import { getProviders, chat, getHealth, testProvider } from "../controllers/ai.controller.js";

const router = express.Router();

// Allow public or authenticated health check
router.get("/health", getHealth);

router.use(authMiddleware);

router.get("/providers", getProviders);
router.post("/chat", chat);
router.post("/test", testProvider);

export default router;
