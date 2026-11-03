import express from "express";
import authMiddleware from "../middleware/auth.middleware.js";
import {
  listResources,
  getRecommendedPath,
  getResourceBySlug,
  getResourceChapterDetail,
  updateProgress,
  listBookmarks,
  saveBookmark,
  removeBookmark,
  listNotes,
  addNote,
  editNote,
  removeNote,
  getQuiz,
  submitQuiz,
  askTutor,
  evaluateQuestionBankAnswer,
} from "../controllers/resource.controller.js";

const router = express.Router();

// Protect all resource library endpoints with JWT authentication
router.use(authMiddleware);

router.get("/", listResources);
router.get("/recommended-path", getRecommendedPath);
router.post("/progress", updateProgress);

router.get("/bookmarks", listBookmarks);
router.post("/bookmarks", saveBookmark);
router.delete("/bookmarks/:id", removeBookmark);

router.get("/notes", listNotes);
router.post("/notes", addNote);
router.put("/notes/:id", editNote);
router.delete("/notes/:id", removeNote);

router.get("/quiz/:quizId", getQuiz);
router.post("/quiz/:quizId/submit", submitQuiz);

router.post("/ai-tutor", askTutor);
router.post("/question-bank/evaluate", evaluateQuestionBankAnswer);

router.get("/:slug/chapters/:chapterId", getResourceChapterDetail);
router.get("/:slug", getResourceBySlug);

export default router;
