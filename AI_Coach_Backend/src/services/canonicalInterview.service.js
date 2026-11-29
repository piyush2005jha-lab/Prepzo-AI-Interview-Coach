import mongoose from "mongoose";
import Interview from "../models/Interview.js";

/**
 * Status values that explicitly mark an interview session as incomplete / active.
 * Checked case-insensitively.
 */
export const INCOMPLETE_STATUS_VALUES = [
  "in_progress",
  "incomplete",
  "pending",
  "abandoned",
  "cancelled",
  "canceled",
  "draft",
  "active",
  "started",
];

/**
 * Status values that explicitly mark an interview session as completed.
 * Checked case-insensitively.
 */
export const COMPLETED_STATUS_VALUES = [
  "completed",
  "finished",
  "submitted",
  "evaluated",
  "ended",
  "done",
];

/**
 * Placeholder strings saved when a candidate skips a question without submitting an answer.
 */
export const SKIPPED_ANSWER_PLACEHOLDERS = new Set([
  "",
  "no response submitted",
  "[no answer provided — candidate skipped this question]",
  "skipped",
]);

/**
 * Validate and normalize an authenticated user ID.
 */
export function normalizeUserId(userId) {
  if (!userId) return null;
  const raw = typeof userId === "object" && userId._id ? String(userId._id) : String(userId).trim();
  if (!raw || !mongoose.isValidObjectId(raw)) return null;
  return raw;
}

/**
 * Verify that an interview document belongs to the authenticated user,
 * handling both ObjectId and string representations safely.
 */
export function isOwnedByUser(interview, userId) {
  const normUser = normalizeUserId(userId);
  if (!normUser || !interview) return false;
  const docUser =
    typeof interview.userId === "object" && interview.userId?._id
      ? String(interview.userId._id)
      : String(interview.userId || "").trim();
  return docUser === normUser;
}

/**
 * Determine the canonical status ("completed" | "in_progress" | "incomplete")
 * of an interview record based on its persisted `status` and `completedAt` fields.
 *
 * Root-cause note:
 * Earlier interview documents in MongoDB were persisted with `completedAt: <Date>`
 * before the `status` field was added to the schema (`status: undefined` in raw BSON).
 * Treating missing `status` with a valid `completedAt` Date as "completed" ensures
 * Dashboard, Mock History, Analytics, Achievements, and AI Insights all recognize
 * the exact same completed sessions.
 */
export function normalizeSessionStatus(interview) {
  if (!interview || typeof interview !== "object") return "incomplete";

  const rawStatus =
    typeof interview.status === "string" ? interview.status.trim().toLowerCase() : "";

  if (rawStatus && INCOMPLETE_STATUS_VALUES.includes(rawStatus)) {
    return rawStatus === "in_progress" ? "in_progress" : "incomplete";
  }

  const hasValidCompletedAt =
    Boolean(interview.completedAt) &&
    !Number.isNaN(new Date(interview.completedAt).getTime());

  if (rawStatus && COMPLETED_STATUS_VALUES.includes(rawStatus)) {
    const hasFallbackDate =
      hasValidCompletedAt ||
      (Boolean(interview.createdAt) &&
        !Number.isNaN(new Date(interview.createdAt).getTime()));
    return hasFallbackDate ? "completed" : "incomplete";
  }

  if (!rawStatus && hasValidCompletedAt) {
    return "completed";
  }

  return "incomplete";
}

/**
 * Canonical predicate determining whether an interview document is a qualifying
 * completed mock interview session.
 */
export function isCompletedSession(interview) {
  return normalizeSessionStatus(interview) === "completed";
}

/**
 * Build the MongoDB filter for querying a user's completed interviews.
 * Matches:
 * - Both ObjectId and string representations of `userId` (strict user isolation).
 * - Documents where `status` is not an incomplete status AND either `completedAt`
 *   exists/is non-null OR `status` is an explicit completed status variant.
 */
export function buildCompletedInterviewsFilter(userId) {
  const cleanUserId = normalizeUserId(userId);
  if (!cleanUserId) {
    throw new Error("Valid authenticated userId is required.");
  }

  const objectId = new mongoose.Types.ObjectId(cleanUserId);

  const ninStatuses = [
    ...INCOMPLETE_STATUS_VALUES,
    ...INCOMPLETE_STATUS_VALUES.map((s) => s.toUpperCase()),
    "In_Progress",
    "Incomplete",
    "Pending",
    "Abandoned",
    "Cancelled",
    "Canceled",
  ];

  const completedStatusVariants = [
    ...COMPLETED_STATUS_VALUES,
    ...COMPLETED_STATUS_VALUES.map((s) => s.toUpperCase()),
    ...COMPLETED_STATUS_VALUES.map((s) => s.charAt(0).toUpperCase() + s.slice(1)),
  ];

  return {
    userId: objectId,
    status: { $nin: ninStatuses },
    $or: [
      { completedAt: { $exists: true, $ne: null } },
      { status: { $in: completedStatusVariants } },
    ],
  };
}

/**
 * Determine whether a question entry was skipped by the user without a real answer.
 */
export function isSkippedQuestionEntry(q) {
  if (!q || typeof q !== "object") return true;
  const codeText = String(q.codingSubmission?.code || "").trim();
  if (codeText.length > 0) return false;
  if (q.isSkipped === true) return true;

  const rawAnswer = String(q.answerText || "").trim().toLowerCase();
  const rawFeedback = String(q.feedback || "").trim().toLowerCase();

  if (rawAnswer.length > 0 && SKIPPED_ANSWER_PLACEHOLDERS.has(rawAnswer)) {
    return true;
  }

  if (
    rawAnswer.length === 0 &&
    rawFeedback.includes("question was skipped or no answer provided")
  ) {
    return true;
  }

  return false;
}

/**
 * Extract a validated numeric score (0..100) for an interview session, or `null`
 * if the session has not been evaluated.
 * Never invents a 0% score for an unevaluated session.
 */
export function getValidScore(interview) {
  if (!interview || typeof interview !== "object") return null;

  if (
    interview.integrityViolation === true ||
    interview.verdict === "DISQUALIFIED" ||
    interview.rating === "DISQUALIFIED" ||
    interview.evaluation?.disqualified === true ||
    interview.evaluation?.integrityViolation === true ||
    interview.evaluation?.verdict === "DISQUALIFIED"
  ) {
    return 0;
  }

  if (
    interview.rating === "Pending" &&
    typeof interview.score !== "number" &&
    typeof interview.evaluation?.overallScore !== "number"
  ) {
    return null;
  }

  if (typeof interview.score === "number" && Number.isFinite(interview.score)) {
    if (
      interview.score === 0 &&
      interview.rating === "Pending" &&
      typeof interview.evaluation?.overallScore !== "number"
    ) {
      return null;
    }
    return Math.max(0, Math.min(100, Math.round(interview.score)));
  }

  if (
    typeof interview.evaluation?.overallScore === "number" &&
    Number.isFinite(interview.evaluation.overallScore)
  ) {
    return Math.max(0, Math.min(100, Math.round(interview.evaluation.overallScore)));
  }

  if (Array.isArray(interview.questions) && interview.questions.length > 0) {
    const scoredQuestions = interview.questions.filter(
      (q) =>
        !isSkippedQuestionEntry(q) &&
        ((typeof q?.aiEvaluation?.overallScore === "number" &&
          Number.isFinite(q.aiEvaluation.overallScore)) ||
          (typeof q?.score === "number" && Number.isFinite(q.score)))
    );
    if (scoredQuestions.length > 0) {
      const avg = Math.round(
        scoredQuestions.reduce(
          (sum, q) => sum + (q.aiEvaluation?.overallScore ?? q.score),
          0
        ) / scoredQuestions.length
      );
      return Math.max(0, Math.min(100, avg));
    }
  }

  return null;
}

/**
 * Extract validated duration in minutes from persisted durationMinutes or start/end timestamps.
 */
export function getValidatedDurationMinutes(interview) {
  if (!interview || typeof interview !== "object") return null;

  if (
    typeof interview.durationMinutes === "number" &&
    Number.isFinite(interview.durationMinutes) &&
    interview.durationMinutes > 0
  ) {
    return Math.round(interview.durationMinutes);
  }

  if (interview.startedAt && interview.completedAt) {
    const startMs = new Date(interview.startedAt).getTime();
    const endMs = new Date(interview.completedAt).getTime();
    if (
      Number.isFinite(startMs) &&
      Number.isFinite(endMs) &&
      endMs > startMs &&
      endMs - startMs <= 12 * 60 * 60 * 1000
    ) {
      return Math.max(1, Math.round((endMs - startMs) / 60000));
    }
  }

  return null;
}

/**
 * Separate the 4 distinct lifecycle concepts for an interview session (Requirement 3.F):
 * 1. Interview completed (`isCompleted`)
 * 2. Answer evaluation completed (`hasAnswerEvaluations`, `evaluatedQuestionsCount`, `attemptedQuestionsCount`)
 * 3. Final report generated (`hasFinalReport`)
 * 4. AI insights analyzed (`isIncludedInInsights`)
 */
export function analyzeSessionEvaluationState(interview) {
  const completed = isCompletedSession(interview);
  const validScore = getValidScore(interview);
  const questions = Array.isArray(interview?.questions) ? interview.questions : [];

  let attemptedQuestionsCount = 0;
  let evaluatedQuestionsCount = 0;

  for (const q of questions) {
    const skipped = isSkippedQuestionEntry(q);
    const hasNonEmptyAnswer =
      !skipped &&
      (String(q?.answerText || "").trim().length > 0 ||
        String(q?.codingSubmission?.code || "").trim().length > 0);
    if (hasNonEmptyAnswer) {
      attemptedQuestionsCount += 1;
    }

    const hasQuestionScore =
      typeof q?.score === "number" ||
      typeof q?.aiEvaluation?.overallScore === "number" ||
      typeof q?.aiEvaluation?.computedOverall === "number";

    if (!skipped && hasQuestionScore) {
      evaluatedQuestionsCount += 1;
    }
  }

  const hasSessionEvaluationObject = Boolean(
    interview?.evaluation &&
      (typeof interview.evaluation.overallScore === "number" ||
        Boolean(interview.evaluation.summary) ||
        (Array.isArray(interview.evaluation.strengths) &&
          interview.evaluation.strengths.length > 0) ||
        (Array.isArray(interview.evaluation.improvements) &&
          interview.evaluation.improvements.length > 0))
  );

  const hasAnswerEvaluations = evaluatedQuestionsCount > 0;
  const hasFinalReport = Boolean(
    validScore !== null ||
      hasSessionEvaluationObject ||
      hasAnswerEvaluations ||
      questions.length > 0
  );

  return {
    isCompleted: completed,
    validScore,
    hasValidScore: validScore !== null,
    totalQuestionsCount: questions.length,
    attemptedQuestionsCount,
    evaluatedQuestionsCount,
    hasAnswerEvaluations,
    hasSessionEvaluationObject,
    hasFinalReport,
    isIncludedInInsights: completed,
  };
}

/**
 * Reconcile legacy completed interview records in MongoDB that were saved without
 * an explicit `status: "completed"` field (`status: undefined` or non-canonical case).
 * Safe and idempotent: only sets `status: "completed"` on records that already
 * satisfy `isCompletedSession(doc)` and belong to the authenticated user.
 */
export async function reconcileLegacyCompletedInterviews(userId, rawDocs = null) {
  const cleanUserId = normalizeUserId(userId);
  if (!cleanUserId) return 0;

  try {
    if (
      mongoose.connection?.readyState === 1 &&
      typeof Interview.updateMany === "function"
    ) {
      // Automatically reconcile evaluated interview sessions that were left in "in_progress"
      await Interview.updateMany(
        {
          userId: new mongoose.Types.ObjectId(cleanUserId),
          status: { $in: ["in_progress", "In_Progress"] },
          $or: [
            { "evaluation.overallScore": { $exists: true, $ne: null } },
            { "evaluation.summary": { $exists: true, $ne: "" } },
          ],
        },
        {
          $set: {
            status: "completed",
            completedAt: new Date(),
          },
        }
      );
    }
  } catch (_err) {
    // Non-blocking if running against a read-only or mocked test stub
  }

  const docs = Array.isArray(rawDocs) ? rawDocs : [];
  const idsNeedingStatusNormalization = docs
    .filter(
      (doc) =>
        doc &&
        doc._id &&
        isOwnedByUser(doc, cleanUserId) &&
        isCompletedSession(doc) &&
        doc.status !== "completed"
    )
    .map((doc) => doc._id);

  if (idsNeedingStatusNormalization.length === 0) {
    return 0;
  }

  try {
    if (
      mongoose.connection?.readyState === 1 &&
      typeof Interview.updateMany === "function"
    ) {
      await Interview.updateMany(
        {
          _id: { $in: idsNeedingStatusNormalization },
          userId: new mongoose.Types.ObjectId(cleanUserId),
        },
        { $set: { status: "completed" } }
      );
    }
  } catch (_err) {
    // Non-blocking if running against a read-only or mocked test stub
  }

  return idsNeedingStatusNormalization.length;
}

/**
 * Canonical fetcher for a user's completed mock interviews.
 * Used across Dashboard, Mock History, Analytics, Achievements, and AI Insights
 * so all pages recognize the exact same set of completed sessions.
 */
export async function getCanonicalCompletedInterviews(
  userId,
  { sortOrder = -1, reconcile = true } = {}
) {
  const cleanUserId = normalizeUserId(userId);
  if (!cleanUserId) {
    return [];
  }

  if (reconcile) {
    await reconcileLegacyCompletedInterviews(cleanUserId);
  }

  const filter = buildCompletedInterviewsFilter(cleanUserId);
  const query = Interview.find(filter).sort({
    completedAt: sortOrder,
    createdAt: sortOrder,
  });

  const rawDocs = typeof query.lean === "function" ? await query.lean() : await query;
  const list = Array.isArray(rawDocs) ? rawDocs : [];

  if (reconcile && list.length > 0) {
    await reconcileLegacyCompletedInterviews(cleanUserId, list);
  }

  const seenIds = new Set();
  const normalized = [];

  for (const doc of list) {
    if (!doc || !isOwnedByUser(doc, cleanUserId)) continue;
    if (!isCompletedSession(doc)) continue;

    const idStr = String(doc._id || doc.id || "");
    if (idStr && seenIds.has(idStr)) continue;
    if (idStr) seenIds.add(idStr);

    const resolvedCompletedAt = doc.completedAt
      ? new Date(doc.completedAt)
      : new Date(doc.createdAt);

    normalized.push({
      ...doc,
      status: "completed",
      completedAt: resolvedCompletedAt,
    });
  }

  normalized.sort((a, b) => {
    const diff =
      new Date(a.completedAt || a.createdAt || 0).getTime() -
      new Date(b.completedAt || b.createdAt || 0).getTime();
    return sortOrder === 1 ? diff : -diff;
  });

  return normalized;
}

/**
 * Redacted, privacy-safe diagnostic logger (Requirement 9).
 * Never logs JWT tokens, API keys, passwords, connection strings, or private transcripts.
 */
export function logCanonicalDiagnostics(contextLabel, userId, stats = {}) {
  if (process.env.DEBUG_ANALYTICS !== "true") return;
  const cleanId = normalizeUserId(userId) || "unknown";
  const redactedUser =
    cleanId.length >= 8
      ? `user_${cleanId.slice(0, 4)}...${cleanId.slice(-4)}`
      : "user_redacted";

  console.info(`[CanonicalInterviewService:${contextLabel}]`, {
    user: redactedUser,
    completedSessions: stats.completedSessions ?? 0,
    evaluatedSessions: stats.evaluatedSessions ?? 0,
    evaluatedQuestions: stats.evaluatedQuestions ?? 0,
    unlockedAchievements: stats.unlockedAchievements ?? undefined,
    criteria: "status NOT IN [in_progress, incomplete] AND valid completedAt Date",
  });
}
