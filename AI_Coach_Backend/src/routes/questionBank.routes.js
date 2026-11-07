import express from "express";
import authMiddleware from "../middleware/auth.middleware.js";
import {
  getQuestions,
  getQuestionBankSummary,
  getRandomQuestions,
  getQuestionByKey,
} from "../controllers/questionBank.controller.js";

const router = express.Router();

// Public routes for practice and exploration
router.get("/summary", getQuestionBankSummary);
router.get("/random", getRandomQuestions);
router.get("/:key", getQuestionByKey);
router.get("/", getQuestions);

export default router;
