import express from "express";
import authMiddleware from "../middleware/auth.middleware.js";
import { getProviders, chat } from "../controllers/ai.controller.js";

const router = express.Router();

router.use(authMiddleware);

router.get("/providers", getProviders);
router.post("/chat", chat);

export default router;
