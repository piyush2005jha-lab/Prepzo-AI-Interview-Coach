import {
  getResourcesLandingPayload,
  getResourceDetailPayload,
  updateUserResourceProgress,
  getUserBookmarks,
  createOrToggleBookmark,
  deleteUserBookmark,
  getUserNotes,
  createUserNote,
  updateUserNote,
  deleteUserNote,
  getResourceQuizPayload,
  submitResourceQuizAttempt,
  askAIResourceTutor,
  evaluateResourceQuestionAnswer,
  getOrCreateLearningState,
  buildPersonalizedPreparationPath,
} from "../services/resource.service.js";
import { getResourceBySlugOrId, getChapterById } from "../data/resources/index.js";

function getAuthenticatedUserId(req) {
  const userId = req.user?.userId || req.user?.id || req.user?._id;
  if (!userId) {
    const err = new Error("Authentication required");
    err.statusCode = 401;
    throw err;
  }
  return userId;
}

function parseTzOffset(raw) {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function handleError(res, err, fallbackMessage = "Internal server error") {
  const status =
    Number.isInteger(err?.statusCode) && err.statusCode >= 400
      ? err.statusCode
      : 500;

  if (status >= 500) {
    console.error("Resource API error:", err);
  }

  const message =
    status >= 500 && process.env.NODE_ENV === "production"
      ? fallbackMessage
      : err?.message || fallbackMessage;

  return res.status(status).json({
    success: false,
    message,
  });
}

export async function listResources(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const category = req.query.category || "All Resources";
    const search = req.query.search || "";
    const tzOffset = parseTzOffset(req.query.tzOffset);

    const payload = await getResourcesLandingPayload(userId, {
      category,
      search,
      tzOffset,
    });
    return res.status(200).json({
      success: true,
      ...payload,
    });
  } catch (err) {
    return handleError(res, err, "Failed to load resources library");
  }
}

export async function getRecommendedPath(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const tzOffset = parseTzOffset(req.query.tzOffset);
    const stateDoc = await getOrCreateLearningState(userId);
    const path = await buildPersonalizedPreparationPath(userId, stateDoc, tzOffset);
    return res.status(200).json({
      success: true,
      recommendedPath: path,
    });
  } catch (err) {
    return handleError(res, err, "Failed to compute personalized preparation path");
  }
}

export async function getResourceBySlug(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { slug } = req.params;
    const chapterId = req.query.chapterId || null;
    const recordVisit = req.query.recordVisit !== "false";
    const tzOffset = parseTzOffset(req.query.tzOffset);

    const payload = await getResourceDetailPayload(userId, slug, {
      chapterId,
      recordVisit,
      tzOffset,
    });
    return res.status(200).json({
      success: true,
      ...payload,
    });
  } catch (err) {
    return handleError(res, err, "Failed to load resource detail");
  }
}

export async function getResourceChapterDetail(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { slug, chapterId } = req.params;
    const resource = getResourceBySlugOrId(slug);
    if (!resource) {
      return res.status(404).json({ success: false, message: "Resource not found" });
    }
    const chapter = getChapterById(resource, chapterId);
    if (!chapter) {
      return res.status(404).json({ success: false, message: "Chapter not found" });
    }

    const detail = await getResourceDetailPayload(userId, slug, {
      chapterId: chapter.chapterId,
      recordVisit: req.query.recordVisit !== "false",
    });

    return res.status(200).json({
      success: true,
      resourceSlug: resource.slug,
      resourceTitle: resource.title,
      chapter,
      userProgress: detail.userProgress,
    });
  } catch (err) {
    return handleError(res, err, "Failed to load chapter detail");
  }
}

export async function updateProgress(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { resourceSlug, chapterId, topicId, action } = req.body || {};
    if (!resourceSlug) {
      return res.status(400).json({
        success: false,
        message: "resourceSlug is required",
      });
    }

    const userProgress = await updateUserResourceProgress(userId, {
      resourceSlug,
      chapterId,
      topicId,
      action,
    });
    return res.status(200).json({
      success: true,
      userProgress,
    });
  } catch (err) {
    return handleError(res, err, "Failed to update learning progress");
  }
}

export async function listBookmarks(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const resourceSlug = req.query.resourceSlug || null;
    const bookmarks = await getUserBookmarks(userId, { resourceSlug });
    return res.status(200).json({
      success: true,
      bookmarks,
    });
  } catch (err) {
    return handleError(res, err, "Failed to load bookmarks");
  }
}

export async function saveBookmark(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { resourceSlug, chapterId, topicId, targetType, title } = req.body || {};
    if (!resourceSlug) {
      return res.status(400).json({
        success: false,
        message: "resourceSlug is required",
      });
    }
    const result = await createOrToggleBookmark(userId, {
      resourceSlug,
      chapterId,
      topicId,
      targetType,
      title,
    });
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleError(res, err, "Failed to save bookmark");
  }
}

export async function removeBookmark(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { id } = req.params;
    const result = await deleteUserBookmark(userId, id);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleError(res, err, "Failed to delete bookmark");
  }
}

export async function listNotes(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const resourceSlug = req.query.resourceSlug || null;
    const chapterId = req.query.chapterId || null;
    const notes = await getUserNotes(userId, { resourceSlug, chapterId });
    return res.status(200).json({
      success: true,
      notes,
    });
  } catch (err) {
    return handleError(res, err, "Failed to load notes");
  }
}

export async function addNote(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { resourceSlug, chapterId, topicId, questionId, targetType, title, content } =
      req.body || {};
    if (!resourceSlug) {
      return res.status(400).json({
        success: false,
        message: "resourceSlug is required",
      });
    }
    const note = await createUserNote(userId, {
      resourceSlug,
      chapterId,
      topicId,
      questionId,
      targetType,
      title,
      content,
    });
    return res.status(201).json({
      success: true,
      note,
    });
  } catch (err) {
    return handleError(res, err, "Failed to create note");
  }
}

export async function editNote(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { id } = req.params;
    const { title, content } = req.body || {};
    const note = await updateUserNote(userId, id, { title, content });
    return res.status(200).json({
      success: true,
      note,
    });
  } catch (err) {
    return handleError(res, err, "Failed to update note");
  }
}

export async function removeNote(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { id } = req.params;
    const result = await deleteUserNote(userId, id);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleError(res, err, "Failed to delete note");
  }
}

export async function getQuiz(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { quizId } = req.params;
    const quizPayload = await getResourceQuizPayload(userId, quizId);
    return res.status(200).json({
      success: true,
      ...quizPayload,
    });
  } catch (err) {
    return handleError(res, err, "Failed to load resource quiz");
  }
}

export async function submitQuiz(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { quizId } = req.params;
    const { answers } = req.body || {};
    const result = await submitResourceQuizAttempt(userId, quizId, { answers });
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleError(res, err, "Failed to submit quiz");
  }
}

export async function askTutor(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { resourceSlug, chapterId, question, provider, model } = req.body || {};
    const response = await askAIResourceTutor(userId, {
      resourceSlug,
      chapterId,
      question,
      provider,
      model,
    });
    return res.status(200).json({
      success: true,
      tutorResponse: response,
    });
  } catch (err) {
    return handleError(res, err, "Failed to get response from AI Resource Tutor");
  }
}

export async function evaluateQuestionBankAnswer(req, res) {
  try {
    const userId = getAuthenticatedUserId(req);
    const { resourceSlug, questionId, answerText } = req.body || {};
    const evaluation = await evaluateResourceQuestionAnswer(userId, {
      resourceSlug,
      questionId,
      answerText,
    });
    return res.status(200).json({
      success: true,
      evaluation,
    });
  } catch (err) {
    return handleError(res, err, "Failed to evaluate practice answer");
  }
}
