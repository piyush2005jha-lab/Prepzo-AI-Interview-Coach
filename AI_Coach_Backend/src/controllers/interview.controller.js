import mongoose from "mongoose";
import Interview from "../models/Interview.js";
import { generateAIResponse } from "../services/ai/providers.js";
import {
  buildEvaluationPrompt,
  validateEvaluationResponse,
  parseLLMJson,
  aggregateSessionEvaluation,
  getRubric,
} from "../services/evaluationRubrics.js";
import { syncAndGetUserAchievements } from "../services/achievement.service.js";
import {
  getCanonicalCompletedInterviews,
  getValidScore,
  getValidatedDurationMinutes,
  isCompletedSession,
  logCanonicalDiagnostics,
} from "../services/canonicalInterview.service.js";

export { getValidScore, getValidatedDurationMinutes, isCompletedSession };

// Default provider/model used when the caller does not specify one
const DEFAULT_EVAL_PROVIDER = "openai";
const DEFAULT_EVAL_MODEL = "gpt-4o-mini";
const DAY_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Pure Helpers (also exported for unit tests)
// ---------------------------------------------------------------------------

export function escapeRegex(str = "") {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function getRatingFromScore(score) {
  if (score === null || score === undefined || Number.isNaN(Number(score))) {
    return "Pending";
  }
  const num = Number(score);
  if (num >= 85) return "Excellent";
  if (num >= 70) return "Good";
  if (num >= 50) return "Average";
  return "Poor";
}

export function formatDurationMinutes(totalMinutes) {
  if (totalMinutes === null || totalMinutes === undefined || Number.isNaN(Number(totalMinutes))) {
    return "—";
  }
  const mins = Math.max(0, Math.round(Number(totalMinutes)));
  if (mins === 0) return "0m";
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours === 0) return `${rem}m`;
  if (rem === 0) return `${hours}h`;
  return `${hours}h ${rem}m`;
}

function getLocalDate(date, tzOffsetMinutes = 0) {
  const d = new Date(date);
  return new Date(d.getTime() - tzOffsetMinutes * 60 * 1000);
}

function dayKey(date, tzOffsetMinutes = 0) {
  const d = getLocalDate(date, tzOffsetMinutes);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
}

function calculateStreaks(interviews, now = new Date(), tzOffsetMinutes = 0) {
  const activeDaysSet = new Set(
    interviews
      .filter((item) => item.completedAt)
      .map((item) => dayKey(item.completedAt, tzOffsetMinutes))
  );

  const localNow = getLocalDate(now, tzOffsetMinutes);
  const todayKey = dayKey(now, tzOffsetMinutes);

  let currentStreak = 0;
  let cursor = new Date(
    Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate())
  );

  if (!activeDaysSet.has(todayKey)) {
    cursor = new Date(cursor.getTime() - DAY_MS);
  }

  while (activeDaysSet.has(dayKey(cursor, 0))) {
    currentStreak += 1;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }

  let longestStreak = 0;
  const sortedDates = [...activeDaysSet].sort();
  let tempStreak = 0;
  let prevDate = null;

  for (const dateStr of sortedDates) {
    const currentDate = new Date(`${dateStr}T00:00:00Z`);
    if (prevDate) {
      const diffDays = Math.round((currentDate.getTime() - prevDate.getTime()) / DAY_MS);
      tempStreak = diffDays === 1 ? tempStreak + 1 : 1;
    } else {
      tempStreak = 1;
    }
    if (tempStreak > longestStreak) longestStreak = tempStreak;
    prevDate = currentDate;
  }

  return {
    currentStreak,
    longestStreak: Math.max(currentStreak, longestStreak),
  };
}

export function computeHistoryStats(
  allInterviews = [],
  now = new Date(),
  tzOffsetMinutes = 0
) {
  const completed = (allInterviews || []).filter(isCompletedSession);
  const interviewsDone = completed.length;

  // Evaluated sessions only for Average Score & Strongest Track
  const evaluatedEntries = completed
    .map((item) => ({ item, score: getValidScore(item) }))
    .filter((entry) => entry.score !== null);

  const averageScore =
    evaluatedEntries.length > 0
      ? Math.round(
          evaluatedEntries.reduce((sum, e) => sum + e.score, 0) /
            evaluatedEntries.length
        )
      : null;

  // Strongest track by highest average score (not highest interview count)
  const tracksMap = new Map();
  for (const { item, score } of evaluatedEntries) {
    const trackName = String(item.track || item.role || "").trim();
    if (!trackName) continue;
    const prev = tracksMap.get(trackName) || {
      track: trackName,
      totalScore: 0,
      count: 0,
      latestCompletedAt: 0,
    };
    prev.totalScore += score;
    prev.count += 1;
    const ts = new Date(item.completedAt).getTime() || 0;
    if (ts > prev.latestCompletedAt) prev.latestCompletedAt = ts;
    tracksMap.set(trackName, prev);
  }

  let strongestTrack = null;
  let strongestTrackScore = null;
  let strongestTrackCount = 0;

  if (tracksMap.size > 0) {
    const rankedTracks = [...tracksMap.values()]
      .map((t) => ({
        ...t,
        avgScore: Math.round(t.totalScore / t.count),
      }))
      .sort((a, b) => {
        if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
        if (b.count !== a.count) return b.count - a.count;
        return b.latestCompletedAt - a.latestCompletedAt;
      });

    strongestTrack = rankedTracks[0].track;
    strongestTrackScore = rankedTracks[0].avgScore;
    strongestTrackCount = rankedTracks[0].count;
  }

  // Time practiced from validated durations
  const validDurations = completed
    .map((item) => ({
      item,
      duration: getValidatedDurationMinutes(item),
    }))
    .filter((d) => d.duration !== null && d.duration > 0);

  const totalMinutes = validDurations.reduce((sum, d) => sum + d.duration, 0);
  const hasDurationData = validDurations.length > 0;
  const formattedTotalTime =
    interviewsDone === 0
      ? "0m"
      : hasDurationData
      ? formatDurationMinutes(totalMinutes)
      : null;

  // Weekly & monthly deltas
  const localNow = getLocalDate(now, tzOffsetMinutes);
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
  const thisWeekInterviews = completed.filter(
    (item) => new Date(item.completedAt) >= weekAgo
  );
  const thisWeekCount = thisWeekInterviews.length;

  const weeklyMinutes = thisWeekInterviews.reduce((sum, item) => {
    const d = getValidatedDurationMinutes(item);
    return sum + (d || 0);
  }, 0);

  const startOfMonth = new Date(
    Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), 1)
  );
  const startOfPrevMonth = new Date(
    Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth() - 1, 1)
  );

  const thisMonthEvaluated = evaluatedEntries.filter(
    (e) => new Date(e.item.completedAt) >= startOfMonth
  );
  const prevMonthEvaluated = evaluatedEntries.filter((e) => {
    const d = new Date(e.item.completedAt);
    return d >= startOfPrevMonth && d < startOfMonth;
  });

  let scoreDeltaMonth =
    averageScore !== null ? "overall average" : "No evaluated mocks";
  if (prevMonthEvaluated.length > 0 && thisMonthEvaluated.length > 0) {
    const thisAvg =
      thisMonthEvaluated.reduce((s, e) => s + e.score, 0) /
      thisMonthEvaluated.length;
    const prevAvg =
      prevMonthEvaluated.reduce((s, e) => s + e.score, 0) /
      prevMonthEvaluated.length;
    const diff = Math.round(thisAvg - prevAvg);
    scoreDeltaMonth = `${diff >= 0 ? "+" : ""}${diff}% this month`;
  } else if (thisMonthEvaluated.length > 0 && averageScore !== null) {
    scoreDeltaMonth = `${averageScore}% avg this month`;
  }

  const { currentStreak, longestStreak } = calculateStreaks(
    completed,
    now,
    tzOffsetMinutes
  );

  return {
    total: interviewsDone,
    interviewsDone,
    evaluatedCount: evaluatedEntries.length,
    avgScore: averageScore,
    averageScore,
    scoreDeltaMonth,
    strongestTrack,
    strongestTrackScore,
    strongestTrackCount,
    totalMinutes: hasDurationData ? totalMinutes : interviewsDone === 0 ? 0 : null,
    hasDurationData,
    totalTime: formattedTotalTime,
    formattedTotalTime,
    thisWeekCount,
    completedThisWeek: thisWeekCount,
    weeklyMinutes,
    formattedWeeklyTime:
      weeklyMinutes > 0
        ? `+${formatDurationMinutes(weeklyMinutes)} this week`
        : interviewsDone === 0
        ? "No sessions yet"
        : hasDurationData
        ? "total duration"
        : "duration unavailable",
    currentStreak,
    longestStreak,
  };
}

export function serializeInterviewSummary(item) {
  const validScore = getValidScore(item);
  const validDuration = getValidatedDurationMinutes(item);
  const topics = Array.isArray(item.topics) ? item.topics.filter(Boolean) : [];
  const questions = Array.isArray(item.questions) ? item.questions : [];
  const rating =
    validScore !== null
      ? item.rating && item.rating !== "Pending"
        ? item.rating
        : getRatingFromScore(validScore)
      : "Unevaluated";

  const hasEvaluationObject = Boolean(
    item.evaluation &&
      (typeof item.evaluation.overallScore === "number" ||
        item.evaluation.summary ||
        (Array.isArray(item.evaluation.strengths) &&
          item.evaluation.strengths.length > 0) ||
        (Array.isArray(item.evaluation.improvements) &&
          item.evaluation.improvements.length > 0))
  );

  const hasQuestionEvaluations = questions.some(
    (q) =>
      typeof q?.score === "number" ||
      typeof q?.aiEvaluation?.overallScore === "number" ||
      Boolean(q?.feedback)
  );

  // Build concise question/topic summary without losing topic list
  let topicSummary = topics.join(", ");
  if (!topicSummary && questions.length > 0) {
    const firstQConcepts = questions
      .flatMap((q) => q.expectedConcepts || [])
      .filter(Boolean);
    topicSummary =
      firstQConcepts.length > 0
        ? [...new Set(firstQConcepts)].join(", ")
        : questions[0]?.questionText || "General Technical Interview";
  }

  return {
    id: String(item._id || item.id),
    sessionId: String(item._id || item.id),
    title: item.title || "Mock Interview",
    track: item.track || item.role || "Software",
    role: item.role || "Software",
    category: item.category || item.role || "Technical",
    topics,
    topicSummary: topicSummary || "General Technical Practice",
    score: validScore,
    hasScore: validScore !== null,
    rating,
    durationMinutes: validDuration,
    formattedDuration: validDuration !== null ? formatDurationMinutes(validDuration) : "—",
    completedAt: item.completedAt || null,
    startedAt: item.startedAt || null,
    createdAt: item.createdAt || null,
    status: item.status || (item.completedAt ? "completed" : "incomplete"),
    questionsCount: questions.length,
    reportAvailable: Boolean(
      hasEvaluationObject || hasQuestionEvaluations || questions.length > 0 || validScore !== null
    ),
    questions,
    evaluation: item.evaluation || null,
    visionMetrics: item.visionMetrics || null,
  };
}

export function filterAndSortInterviews(
  interviews = [],
  { search = "", tab = "All Mocks", role = "" } = {}
) {
  let list = (interviews || []).filter(isCompletedSession);

  // Role / track filter
  const cleanRole = String(role || "").trim();
  if (
    cleanRole &&
    !["all", "all roles"].includes(cleanRole.toLowerCase())
  ) {
    const roleRegex = new RegExp(escapeRegex(cleanRole), "i");
    list = list.filter((item) => {
      const itemTopics = Array.isArray(item.topics) ? item.topics : [];
      return (
        roleRegex.test(String(item.role || "")) ||
        roleRegex.test(String(item.track || "")) ||
        roleRegex.test(String(item.category || "")) ||
        itemTopics.some((t) => roleRegex.test(String(t)))
      );
    });
  }

  // Search filter across title, track, role, category, topics, question categories & concepts
  const cleanSearch = String(search || "").trim();
  if (cleanSearch) {
    const searchRegex = new RegExp(escapeRegex(cleanSearch), "i");
    list = list.filter((item) => {
      const itemTopics = Array.isArray(item.topics) ? item.topics : [];
      const itemQuestions = Array.isArray(item.questions) ? item.questions : [];
      return (
        searchRegex.test(String(item.title || "")) ||
        searchRegex.test(String(item.track || "")) ||
        searchRegex.test(String(item.role || "")) ||
        searchRegex.test(String(item.category || "")) ||
        itemTopics.some((t) => searchRegex.test(String(t))) ||
        itemQuestions.some(
          (q) =>
            searchRegex.test(String(q.questionType || "")) ||
            searchRegex.test(String(q.questionText || "")) ||
            (Array.isArray(q.expectedConcepts) &&
              q.expectedConcepts.some((c) => searchRegex.test(String(c))))
        )
      );
    });
  }

  // Tab filter / sort
  const normalizedTab = String(tab || "All Mocks")
    .trim()
    .toLowerCase();

  if (
    normalizedTab === "high score" ||
    normalizedTab === "high_score" ||
    normalizedTab === "high"
  ) {
    // Missing scores must not be treated as zero
    list = list
      .filter((item) => getValidScore(item) !== null)
      .sort((a, b) => {
        const diff = getValidScore(b) - getValidScore(a);
        if (diff !== 0) return diff;
        return (
          new Date(b.completedAt || b.createdAt || 0).getTime() -
          new Date(a.completedAt || a.createdAt || 0).getTime()
        );
      });
  } else if (
    normalizedTab === "low score" ||
    normalizedTab === "low_score" ||
    normalizedTab === "low"
  ) {
    // Missing scores must not be treated as zero
    list = list
      .filter((item) => getValidScore(item) !== null)
      .sort((a, b) => {
        const diff = getValidScore(a) - getValidScore(b);
        if (diff !== 0) return diff;
        return (
          new Date(b.completedAt || b.createdAt || 0).getTime() -
          new Date(a.completedAt || a.createdAt || 0).getTime()
        );
      });
  } else {
    // "All Mocks" and "Recent" sort by most recent completedAt first
    list = [...list].sort(
      (a, b) =>
        new Date(b.completedAt || b.createdAt || 0).getTime() -
        new Date(a.completedAt || a.createdAt || 0).getTime()
    );
  }

  return list;
}

// ---------------------------------------------------------------------------
// Build structured report for a single interview session
// ---------------------------------------------------------------------------
export function buildSessionReport(interview) {
  const validScore = getValidScore(interview);
  const validDuration = getValidatedDurationMinutes(interview);
  const questions = Array.isArray(interview.questions) ? interview.questions : [];
  const evalObj = interview.evaluation || {};
  const vision = interview.visionMetrics || {};

  // Count attempted questions (non-empty, non-placeholder answers)
  const SKIPPED_PLACEHOLDERS = new Set([
    "",
    "no response submitted",
    "[no answer provided — candidate skipped this question]",
    "skipped",
  ]);

  const attemptedQuestionsCount = questions.filter((q) => {
    const ans = String(q?.answerText || "").trim().toLowerCase();
    return ans.length > 0 && !SKIPPED_PLACEHOLDERS.has(ans);
  }).length;

  const performanceLabel =
    validScore !== null
      ? interview.rating && interview.rating !== "Pending"
        ? interview.rating
        : getRatingFromScore(validScore)
      : "Unevaluated";

  // Question-by-question evaluations (using actual persisted records only)
  const questionEvaluations = questions.map((q, idx) => {
    const ai = q.aiEvaluation || {};
    const dim = ai.dimensionScores || {};
    const qScore =
      typeof q.score === "number" && !Number.isNaN(q.score)
        ? Math.round(q.score)
        : typeof ai.overallScore === "number" && !Number.isNaN(ai.overallScore)
        ? Math.round(ai.overallScore)
        : null;

    const rawAnswer = String(q.answerText || "").trim();
    const isSkipped =
      !rawAnswer || SKIPPED_PLACEHOLDERS.has(rawAnswer.toLowerCase());

    const technicalCorrectness =
      ai.technicalCorrectness ??
      dim.technicalAccuracy ??
      dim.correctness ??
      dim.requirementsScope ??
      dim.situation ??
      null;

    const completeness =
      ai.completeness ??
      dim.depthAndDetail ??
      dim.dataModelStorage ??
      dim.edgeCases ??
      dim.task ??
      null;

    const explanationClarity =
      ai.explanationClarity ??
      dim.communication ??
      dim.highLevelDesign ??
      dim.codeQuality ??
      dim.action ??
      null;

    const examplesAndReasoning =
      ai.examplesAndReasoning ??
      dim.problemSolvingLogic ??
      dim.practicalRelevance ??
      dim.scalabilityResilience ??
      dim.tradeOffs ??
      dim.complexity ??
      dim.result ??
      null;

    return {
      questionNumber: idx + 1,
      questionText: q.questionText || `Question ${idx + 1}`,
      questionType: q.questionType || ai.rubricType || "technical",
      difficulty: q.difficulty || null,
      answerText: isSkipped ? null : rawAnswer,
      isSkipped,
      expectedConcepts: Array.isArray(q.expectedConcepts) ? q.expectedConcepts : [],
      score: qScore,
      hasEvaluation: Boolean(
        qScore !== null ||
          q.feedback ||
          ai.feedback ||
          Object.keys(dim).length > 0
      ),
      dimensionScores: Object.keys(dim).length > 0 ? dim : null,
      metrics: {
        technicalCorrectness:
          typeof technicalCorrectness === "number" ? technicalCorrectness : null,
        completeness: typeof completeness === "number" ? completeness : null,
        explanationClarity:
          typeof explanationClarity === "number" ? explanationClarity : null,
        examplesAndReasoning:
          typeof examplesAndReasoning === "number" ? examplesAndReasoning : null,
      },
      strengths: Array.isArray(ai.strengths) ? ai.strengths.filter(Boolean) : [],
      improvements: Array.isArray(ai.improvements)
        ? ai.improvements.filter(Boolean)
        : [],
      missingConcepts: Array.isArray(ai.missingConcepts)
        ? ai.missingConcepts.filter(Boolean)
        : [],
      incorrectClaims: Array.isArray(ai.incorrectClaims)
        ? ai.incorrectClaims.filter(Boolean)
        : [],
      feedback: q.feedback || ai.feedback || null,
      suggestedAnswer: ai.suggestedApproach || null,
      followUpQuestion: ai.followUpQuestion || null,
      codingSubmission: q.codingSubmission?.code ? q.codingSubmission : null,
    };
  });

  // Coding question reports (where coding submissions or coding questions exist)
  const codingReports = questions
    .map((q, idx) => ({ q, idx }))
    .filter(
      ({ q }) =>
        Boolean(q?.codingSubmission?.code) ||
        String(q?.questionType || "").toLowerCase() === "coding" ||
        String(q?.aiEvaluation?.rubricType || "").toLowerCase() === "coding"
    )
    .map(({ q, idx }) => {
      const sub = q.codingSubmission || {};
      const ai = q.aiEvaluation || {};
      const dim = ai.dimensionScores || {};
      const verified = Boolean(sub.executionVerified);

      return {
        questionNumber: idx + 1,
        questionText: q.questionText || `Coding Question ${idx + 1}`,
        submittedCode: sub.code || q.answerText || null,
        language: sub.language || "Not specified",
        compilationResult: verified
          ? sub.compilationResult || "Compiled"
          : sub.compilationResult || "Not compiled (no execution runner invoked)",
        executionVerified: verified,
        passedTestCases:
          verified && typeof sub.passedTestCases === "number"
            ? sub.passedTestCases
            : null,
        failedTestCases:
          verified && typeof sub.failedTestCases === "number"
            ? sub.failedTestCases
            : null,
        totalTestCases:
          verified && typeof sub.totalTestCases === "number"
            ? sub.totalTestCases
            : null,
        executionStatus: verified
          ? sub.executionStatus || "Verified by Execution Service"
          : sub.executionStatus || "Unverified — Rubric / Static Review Only",
        timeComplexity: sub.timeComplexity || null,
        spaceComplexity: sub.spaceComplexity || null,
        complexityScore:
          typeof dim.complexity === "number" ? dim.complexity : null,
        codeQualityScore:
          typeof dim.codeQuality === "number" ? dim.codeQuality : null,
        codeQualitySuggestions:
          Array.isArray(sub.codeQualitySuggestions) &&
          sub.codeQualitySuggestions.length > 0
            ? sub.codeQualitySuggestions
            : Array.isArray(ai.improvements)
            ? ai.improvements
            : [],
      };
    });

  // Camera & Presentation analysis (only when actual numeric measurements exist)
  const hasVisionMeasurements =
    vision &&
    vision.hasData !== false &&
    [
      vision.eyeContactAvg,
      vision.postureAvg,
      vision.attentionAvg,
      vision.faceVisibilityAvg,
      vision.confidenceAvg,
    ].some((v) => typeof v === "number" && !Number.isNaN(v));

  const cameraAnalysis = {
    available: Boolean(hasVisionMeasurements),
    measurementStatus: hasVisionMeasurements
      ? "Measured during session"
      : "Camera analysis was disabled or unavailable for this session",
    faceVisibility:
      hasVisionMeasurements && typeof vision.faceVisibilityAvg === "number"
        ? Math.round(vision.faceVisibilityAvg)
        : null,
    eyeContactProxy:
      hasVisionMeasurements && typeof vision.eyeContactAvg === "number"
        ? Math.round(vision.eyeContactAvg)
        : null,
    postureAlignment:
      hasVisionMeasurements && typeof vision.postureAvg === "number"
        ? Math.round(vision.postureAvg)
        : null,
    headOrientationAttention:
      hasVisionMeasurements && typeof vision.attentionAvg === "number"
        ? Math.round(vision.attentionAvg)
        : null,
    presentationComposureProxy:
      hasVisionMeasurements && typeof vision.confidenceAvg === "number"
        ? Math.round(vision.confidenceAvg)
        : null,
    postureObservation: hasVisionMeasurements
      ? vision.postureObservation ||
        (typeof vision.postureAvg === "number"
          ? vision.postureAvg >= 75
            ? "Stable upright framing maintained across the session."
            : "Periodic framing shifts observed relative to camera center."
          : null)
      : null,
    headOrientationEstimate: hasVisionMeasurements
      ? vision.headOrientation ||
        (typeof vision.attentionAvg === "number"
          ? vision.attentionAvg >= 75
            ? "Consistent forward-facing head orientation toward the screen."
            : "Frequent off-axis head orientation detected."
          : null)
      : null,
    notes: hasVisionMeasurements
      ? vision.notes ||
        "Metrics represent physical framing, head orientation, and camera-facing gaze proxies only. They do not measure psychological confidence or emotional state."
      : null,
  };

  // Overall performance dimension scores (distinguish null/unavailable from 0)
  const techValues = questionEvaluations
    .map((q) => q.metrics.technicalCorrectness ?? q.score)
    .filter((v) => typeof v === "number");

  const commValues = questionEvaluations
    .map((q) => q.metrics.explanationClarity)
    .filter((v) => typeof v === "number");

  const codingValues = codingReports
    .map((c) => c.complexityScore ?? c.codeQualityScore)
    .filter((v) => typeof v === "number");

  const technicalPerformance =
    typeof evalObj.technicalScore === "number"
      ? Math.round(evalObj.technicalScore)
      : techValues.length > 0
      ? Math.round(techValues.reduce((a, b) => a + b, 0) / techValues.length)
      : null;

  const communicationPerformance =
    typeof evalObj.communicationScore === "number"
      ? Math.round(evalObj.communicationScore)
      : commValues.length > 0
      ? Math.round(commValues.reduce((a, b) => a + b, 0) / commValues.length)
      : null;

  const codingPerformance =
    typeof evalObj.codingScore === "number"
      ? Math.round(evalObj.codingScore)
      : codingValues.length > 0
      ? Math.round(codingValues.reduce((a, b) => a + b, 0) / codingValues.length)
      : null;

  const presentationMetricsValues = [
    cameraAnalysis.eyeContactProxy,
    cameraAnalysis.postureAlignment,
    cameraAnalysis.headOrientationAttention,
    cameraAnalysis.faceVisibility,
  ].filter((v) => typeof v === "number");

  const presentationPerformance =
    presentationMetricsValues.length > 0
      ? Math.round(
          presentationMetricsValues.reduce((a, b) => a + b, 0) /
            presentationMetricsValues.length
        )
      : null;

  // Final AI feedback (derived strictly from persisted evaluation & question evaluations)
  const overallStrengths =
    Array.isArray(evalObj.strengths) && evalObj.strengths.length > 0
      ? evalObj.strengths.filter(Boolean)
      : [
          ...new Set(
            questionEvaluations.flatMap((q) => q.strengths).filter(Boolean)
          ),
        ].slice(0, 5);

  const rawImprovements =
    Array.isArray(evalObj.improvements) && evalObj.improvements.length > 0
      ? evalObj.improvements.filter(Boolean)
      : [
          ...new Set(
            questionEvaluations.flatMap((q) => q.improvements).filter(Boolean)
          ),
        ].slice(0, 5);

  const mostImportantMistakes =
    Array.isArray(evalObj.mostImportantMistakes) &&
    evalObj.mostImportantMistakes.length > 0
      ? evalObj.mostImportantMistakes.filter(Boolean)
      : [
          ...new Set([
            ...questionEvaluations.flatMap((q) => q.incorrectClaims || []),
            ...rawImprovements,
          ]),
        ].slice(0, 5);

  const allMissingConcepts = [
    ...new Set([
      ...(Array.isArray(evalObj.missingConcepts) ? evalObj.missingConcepts : []),
      ...questionEvaluations.flatMap((q) => q.missingConcepts || []),
    ]),
  ].filter(Boolean);

  // Weakest topics from saved lowest-scoring questions or missing concepts
  let weakestTopics =
    Array.isArray(evalObj.weakestTopics) && evalObj.weakestTopics.length > 0
      ? evalObj.weakestTopics.filter(Boolean)
      : [];

  if (weakestTopics.length === 0) {
    const lowQuestions = questionEvaluations
      .filter((q) => typeof q.score === "number" && q.score < 70)
      .sort((a, b) => a.score - b.score);
    const lowQuestionConcepts = lowQuestions
      .flatMap((q) => q.missingConcepts.length > 0 ? q.missingConcepts : q.expectedConcepts)
      .filter(Boolean);
    weakestTopics = [...new Set([...allMissingConcepts, ...lowQuestionConcepts])].slice(0, 6);
  }

  const suggestedRevisionTopics =
    Array.isArray(evalObj.suggestedRevisionTopics) &&
    evalObj.suggestedRevisionTopics.length > 0
      ? evalObj.suggestedRevisionTopics.filter(Boolean)
      : [
          ...new Set([
            ...allMissingConcepts,
            ...weakestTopics,
            ...(validScore !== null && validScore < 75 ? interview.topics || [] : []),
          ]),
        ].slice(0, 6);

  const recommendedImprovements =
    Array.isArray(evalObj.recommendations) && evalObj.recommendations.length > 0
      ? evalObj.recommendations.filter(Boolean)
      : rawImprovements;

  const hasFinalFeedback = Boolean(
    evalObj.summary ||
      overallStrengths.length > 0 ||
      mostImportantMistakes.length > 0 ||
      recommendedImprovements.length > 0 ||
      weakestTopics.length > 0
  );

  const recommendedNextMock =
    evalObj.recommendedNextMock && evalObj.recommendedNextMock.track
      ? evalObj.recommendedNextMock
      : validScore !== null
      ? {
          track: weakestTopics[0] || interview.track || interview.role || "Software",
          role: interview.role || "Software",
          difficulty:
            validScore >= 85 ? "Hard" : validScore >= 65 ? "Medium" : "Beginner",
          reason:
            weakestTopics.length > 0
              ? `Focus on strengthening ${weakestTopics.slice(0, 2).join(" and ")} from this session.`
              : validScore >= 80
              ? `Strong performance (${validScore}%) in ${interview.role || "Software"} — advance to a higher difficulty mock.`
              : `Reinforce foundational concepts in ${interview.role || "Software"}.`,
        }
      : null;

  const hasAnyEvaluationData = Boolean(
    validScore !== null ||
      hasFinalFeedback ||
      questionEvaluations.some((q) => q.hasEvaluation)
  );

  return {
    reportStatus: hasAnyEvaluationData ? "ready" : "unavailable",
    overview: {
      sessionId: String(interview._id || interview.id),
      title: interview.title || "Mock Interview",
      track: interview.track || interview.role || "Software",
      role: interview.role || "Software",
      category: interview.category || interview.role || "Technical",
      topics: Array.isArray(interview.topics) ? interview.topics : [],
      startedAt: interview.startedAt || null,
      completedAt: interview.completedAt || interview.createdAt || null,
      durationMinutes: validDuration,
      formattedDuration:
        validDuration !== null ? formatDurationMinutes(validDuration) : null,
      finalScore: validScore,
      performanceLabel,
      questionsAttempted: attemptedQuestionsCount,
      totalQuestions: questions.length,
      status: interview.status || (interview.completedAt ? "completed" : "incomplete"),
      evaluatedBy:
        evalObj.evaluatedBy ||
        (questionEvaluations.some((q) => q.dimensionScores)
          ? "ai"
          : validScore !== null
          ? "recorded"
          : null),
    },
    overallPerformance: {
      finalScore: validScore,
      technicalPerformance,
      communicationPerformance,
      presentationPerformance,
      codingPerformance,
    },
    questionEvaluations,
    codingReports,
    cameraAnalysis,
    finalAiFeedback: {
      available: hasFinalFeedback,
      summary: evalObj.summary || null,
      overallStrengths,
      weakestTopics,
      mostImportantMistakes,
      recommendedImprovements,
      suggestedRevisionTopics,
      recommendedNextMock,
    },
  };
}

// ---------------------------------------------------------------------------
// POST /api/interviews - Record a completed interview
// ---------------------------------------------------------------------------
export const recordInterview = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Valid authentication required.",
      });
    }

    const {
      title,
      track,
      topics,
      role,
      category,
      status = "completed",
      score,
      rating,
      durationMinutes,
      startedAt,
      completedAt,
      questions,
      evaluation,
      visionMetrics,
    } = req.body;

    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: "Interview title is required.",
      });
    }

    const cleanRole = String(role || "Software").trim();
    const cleanTrack = String(track || cleanRole).trim();
    const cleanCategory = String(category || cleanRole).trim();
    const cleanTopics = Array.isArray(topics)
      ? topics.map((t) => String(t).trim()).filter(Boolean)
      : typeof topics === "string" && topics.trim()
      ? topics
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      : ["General"];

    // Determine whether this interview has an actual score / evaluation
    const hasExplicitScore =
      score !== undefined && score !== null && score !== "" && !Number.isNaN(Number(score));
    const hasEvalScore =
      typeof evaluation?.overallScore === "number" &&
      !Number.isNaN(evaluation.overallScore);
    const hasQuestionScores =
      Array.isArray(questions) &&
      questions.some(
        (q) =>
          (typeof q?.score === "number" && !Number.isNaN(q.score)) ||
          (typeof q?.aiEvaluation?.overallScore === "number" &&
            !Number.isNaN(q.aiEvaluation.overallScore))
      );

    let cleanScore = null;
    if (hasExplicitScore) {
      cleanScore = Math.max(0, Math.min(100, Math.round(Number(score))));
    } else if (hasEvalScore) {
      cleanScore = Math.max(
        0,
        Math.min(100, Math.round(Number(evaluation.overallScore)))
      );
    } else if (hasQuestionScores) {
      const scored = questions.filter(
        (q) =>
          typeof q?.score === "number" ||
          typeof q?.aiEvaluation?.overallScore === "number"
      );
      cleanScore = Math.max(
        0,
        Math.min(
          100,
          Math.round(
            scored.reduce(
              (s, q) => s + (q.aiEvaluation?.overallScore ?? q.score),
              0
            ) / scored.length
          )
        )
      );
    }

    const cleanRating =
      cleanScore === null
        ? "Pending"
        : rating && ["Excellent", "Good", "Average", "Poor"].includes(rating)
        ? rating
        : getRatingFromScore(cleanScore);

    // Validate duration without inventing fake durations
    let cleanDuration = null;
    if (
      durationMinutes !== undefined &&
      durationMinutes !== null &&
      durationMinutes !== "" &&
      Number(durationMinutes) > 0
    ) {
      cleanDuration = Math.round(Number(durationMinutes));
    } else if (startedAt && completedAt) {
      const diffMs = new Date(completedAt).getTime() - new Date(startedAt).getTime();
      if (!Number.isNaN(diffMs) && diffMs > 0 && diffMs <= 12 * 60 * 60 * 1000) {
        cleanDuration = Math.max(1, Math.round(diffMs / 60000));
      }
    }

    const cleanStatus = ["completed", "in_progress", "incomplete"].includes(status)
      ? status
      : "completed";

    const resolvedCompletedAt =
      cleanStatus === "completed"
        ? completedAt
          ? new Date(completedAt)
          : new Date()
        : completedAt
        ? new Date(completedAt)
        : undefined;

    const resolvedStartedAt = startedAt
      ? new Date(startedAt)
      : cleanDuration && resolvedCompletedAt
      ? new Date(resolvedCompletedAt.getTime() - cleanDuration * 60 * 1000)
      : undefined;

    // Optional structured questions array
    const cleanQuestions = Array.isArray(questions)
      ? questions.map((q) => ({
          questionText: String(q.questionText || "").trim(),
          answerText: String(q.answerText || "").trim(),
          questionType: String(q.questionType || "technical").trim(),
          difficulty: String(q.difficulty || "Medium").trim(),
          expectedConcepts: Array.isArray(q.expectedConcepts)
            ? q.expectedConcepts.map((c) => String(c).trim()).filter(Boolean)
            : [],
          score:
            typeof q.score === "number" && !Number.isNaN(q.score)
              ? Math.max(0, Math.min(100, Math.round(q.score)))
              : undefined,
          feedback:
            typeof q.feedback === "string" ? q.feedback.trim() : undefined,
          aiEvaluation:
            q.aiEvaluation && typeof q.aiEvaluation === "object"
              ? q.aiEvaluation
              : undefined,
          codingSubmission:
            q.codingSubmission && typeof q.codingSubmission === "object"
              ? q.codingSubmission
              : undefined,
        }))
      : undefined;

    // Optional evaluation summary
    let cleanEvaluation = undefined;
    if (evaluation && typeof evaluation === "object") {
      cleanEvaluation = {
        technicalScore:
          typeof evaluation.technicalScore === "number"
            ? Math.max(0, Math.min(100, Math.round(evaluation.technicalScore)))
            : undefined,
        communicationScore:
          typeof evaluation.communicationScore === "number"
            ? Math.max(
                0,
                Math.min(100, Math.round(evaluation.communicationScore))
              )
            : undefined,
        codingScore:
          typeof evaluation.codingScore === "number"
            ? Math.max(0, Math.min(100, Math.round(evaluation.codingScore)))
            : undefined,
        overallScore:
          typeof evaluation.overallScore === "number"
            ? Math.max(0, Math.min(100, Math.round(evaluation.overallScore)))
            : cleanScore ?? undefined,
        strengths: Array.isArray(evaluation.strengths)
          ? evaluation.strengths.map(String)
          : [],
        improvements: Array.isArray(evaluation.improvements)
          ? evaluation.improvements.map(String)
          : [],
        missingConcepts: Array.isArray(evaluation.missingConcepts)
          ? evaluation.missingConcepts.map(String)
          : [],
        weakestTopics: Array.isArray(evaluation.weakestTopics)
          ? evaluation.weakestTopics.map(String)
          : [],
        mostImportantMistakes: Array.isArray(evaluation.mostImportantMistakes)
          ? evaluation.mostImportantMistakes.map(String)
          : [],
        suggestedRevisionTopics: Array.isArray(
          evaluation.suggestedRevisionTopics
        )
          ? evaluation.suggestedRevisionTopics.map(String)
          : [],
        recommendedNextMock:
          evaluation.recommendedNextMock &&
          typeof evaluation.recommendedNextMock === "object"
            ? evaluation.recommendedNextMock
            : undefined,
        summary:
          typeof evaluation.summary === "string"
            ? evaluation.summary.trim()
            : "",
        recommendations: Array.isArray(evaluation.recommendations)
          ? evaluation.recommendations.map(String)
          : [],
        evaluatedBy: evaluation.evaluatedBy || "client",
        generatedAt: evaluation.generatedAt
          ? new Date(evaluation.generatedAt)
          : new Date(),
      };
    }

    // Optional vision metrics
    let cleanVision = undefined;
    if (visionMetrics && typeof visionMetrics === "object") {
      cleanVision = {
        hasData:
          typeof visionMetrics.hasData === "boolean"
            ? visionMetrics.hasData
            : true,
        eyeContactAvg:
          typeof visionMetrics.eyeContactAvg === "number"
            ? Math.max(0, Math.min(100, Math.round(visionMetrics.eyeContactAvg)))
            : undefined,
        confidenceAvg:
          typeof visionMetrics.confidenceAvg === "number"
            ? Math.max(0, Math.min(100, Math.round(visionMetrics.confidenceAvg)))
            : undefined,
        attentionAvg:
          typeof visionMetrics.attentionAvg === "number"
            ? Math.max(0, Math.min(100, Math.round(visionMetrics.attentionAvg)))
            : undefined,
        postureAvg:
          typeof visionMetrics.postureAvg === "number"
            ? Math.max(0, Math.min(100, Math.round(visionMetrics.postureAvg)))
            : undefined,
        faceVisibilityAvg:
          typeof visionMetrics.faceVisibilityAvg === "number"
            ? Math.max(
                0,
                Math.min(100, Math.round(visionMetrics.faceVisibilityAvg))
              )
            : undefined,
        headOrientation:
          typeof visionMetrics.headOrientation === "string"
            ? visionMetrics.headOrientation.trim()
            : undefined,
        postureObservation:
          typeof visionMetrics.postureObservation === "string"
            ? visionMetrics.postureObservation.trim()
            : undefined,
        notes:
          typeof visionMetrics.notes === "string"
            ? visionMetrics.notes.trim()
            : "Visual presentation proxy signals based on head stability and posture alignment.",
      };
    }

    const interview = await Interview.create({
      userId,
      title: title.trim(),
      track: cleanTrack,
      topics: cleanTopics.length > 0 ? cleanTopics : ["General"],
      role: cleanRole,
      category: cleanCategory,
      status: cleanStatus,
      score: cleanScore,
      rating: cleanRating,
      durationMinutes: cleanDuration,
      startedAt: resolvedStartedAt,
      completedAt: resolvedCompletedAt,
      questions: cleanQuestions,
      evaluation: cleanEvaluation,
      visionMetrics: cleanVision,
    });

    // Automatically evaluate achievements when a completed interview is persisted
    let unlockedAchievements = [];
    if (cleanStatus === "completed") {
      try {
        const achState = await syncAndGetUserAchievements(userId);
        unlockedAchievements = achState.unnotifiedUnlocks || [];
      } catch (_achErr) {
        // Non-blocking achievement evaluation
      }
    }

    return res.status(201).json({
      success: true,
      message: "Interview saved successfully.",
      interview: serializeInterviewSummary(interview.toObject()),
      unlockedAchievements,
    });
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// GET /api/interviews & GET /api/mock-history - List completed interviews
// ---------------------------------------------------------------------------
export const getInterviews = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Valid authentication required.",
      });
    }

    const {
      page = 1,
      limit = 20,
      search = "",
      role = "",
      track = "",
      tab = "All Mocks",
      filter = "",
      tzOffset = 0,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 20));
    const activeTab = String(tab || filter || "All Mocks").trim();
    const activeRole = String(role || track || "").trim();

    // Fetch all completed interviews for this user via the canonical interview service
    const allCompletedInterviews = await getCanonicalCompletedInterviews(userId, {
      sortOrder: -1,
    });

    logCanonicalDiagnostics("MockHistory", userId, {
      completedSessions: allCompletedInterviews.length,
    });

    const stats = computeHistoryStats(
      allCompletedInterviews,
      new Date(),
      Number(tzOffset) || 0
    );

    const filtered = filterAndSortInterviews(allCompletedInterviews, {
      search,
      tab: activeTab,
      role: activeRole,
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limitNum));
    const safePage = Math.min(pageNum, totalPages);
    const pagedItems = filtered.slice(
      (safePage - 1) * limitNum,
      safePage * limitNum
    );

    return res.status(200).json({
      success: true,
      pagination: {
        total,
        page: safePage,
        limit: limitNum,
        totalPages,
      },
      stats,
      interviews: pagedItems.map(serializeInterviewSummary),
    });
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// GET /api/mock-history/stats & GET /api/interviews/stats
// ---------------------------------------------------------------------------
export const getMockHistoryStats = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Valid authentication required.",
      });
    }

    const tzOffset = Number(req.query?.tzOffset) || 0;
    const allCompletedInterviews = await getCanonicalCompletedInterviews(userId, {
      sortOrder: -1,
      select:
        "userId title track topics role category status score rating durationMinutes startedAt completedAt createdAt evaluation questions",
    });

    logCanonicalDiagnostics("MockHistoryStats", userId, {
      completedSessions: allCompletedInterviews.length,
    });

    const stats = computeHistoryStats(
      allCompletedInterviews,
      new Date(),
      tzOffset
    );

    return res.status(200).json({
      success: true,
      stats,
    });
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// GET /api/interviews/:id & GET /api/mock-history/:sessionId
// ---------------------------------------------------------------------------
export const getInterviewById = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const id = req.params.sessionId || req.params.id;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Valid authentication required.",
      });
    }

    if (!id || !mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interview session ID.",
      });
    }

    const interview = await Interview.findById(id).lean();
    if (!interview) {
      return res.status(404).json({
        success: false,
        message: "Interview session not found.",
      });
    }

    if (String(interview.userId) !== String(userId)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You are not authorized to view this interview session.",
      });
    }

    return res.status(200).json({
      success: true,
      interview: serializeInterviewSummary(interview),
    });
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// GET /api/mock-history/:sessionId/report & GET /api/interviews/:id/report
// ---------------------------------------------------------------------------
export const getInterviewReport = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const sessionId = req.params.sessionId || req.params.id;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Valid authentication required.",
      });
    }

    if (!sessionId || !mongoose.isValidObjectId(sessionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interview session ID.",
      });
    }

    const interviewDoc = await Interview.findById(sessionId);
    if (!interviewDoc) {
      return res.status(404).json({
        success: false,
        message: "Interview report not found.",
      });
    }

    if (String(interviewDoc.userId) !== String(userId)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You are not authorized to access this interview report.",
      });
    }

    // Lazy report aggregation if the session has saved question evaluations
    // but session-level evaluation has not been generated yet (prevents duplicate generation)
    const hasExistingEvaluation = Boolean(
      interviewDoc.evaluation &&
        (typeof interviewDoc.evaluation.overallScore === "number" ||
          interviewDoc.evaluation.summary ||
          interviewDoc.evaluation.generatedAt)
    );

    if (
      !hasExistingEvaluation &&
      Array.isArray(interviewDoc.questions) &&
      interviewDoc.questions.length > 0
    ) {
      const questionAiEvals = interviewDoc.questions
        .map((q) => q.aiEvaluation)
        .filter(Boolean);

      if (questionAiEvals.length > 0) {
        const aggregate = aggregateSessionEvaluation(questionAiEvals);
        if (aggregate) {
          interviewDoc.evaluation = {
            overallScore: aggregate.overallScore,
            strengths: aggregate.strengths,
            improvements: aggregate.improvements,
            missingConcepts: aggregate.missingConcepts,
            summary: `AI-evaluated session: ${aggregate.overallScore}/100 (${aggregate.rating}). ${aggregate.strengths.length} strengths identified. ${aggregate.improvements.length} improvement areas flagged.`,
            evaluatedBy: "ai",
            generatedAt: new Date(),
          };
          if (interviewDoc.score === null || interviewDoc.score === undefined) {
            interviewDoc.score = aggregate.overallScore;
          }
          if (!interviewDoc.rating || interviewDoc.rating === "Pending") {
            interviewDoc.rating = aggregate.rating;
          }
          await interviewDoc.save();
        }
      } else {
        const scoredQuestions = interviewDoc.questions.filter(
          (q) => typeof q.score === "number" && !Number.isNaN(q.score)
        );
        if (scoredQuestions.length > 0) {
          const avgScore = Math.round(
            scoredQuestions.reduce((s, q) => s + q.score, 0) /
              scoredQuestions.length
          );
          const derivedRating = getRatingFromScore(avgScore);
          const feedbacks = scoredQuestions
            .map((q) => q.feedback)
            .filter(Boolean);

          interviewDoc.evaluation = {
            overallScore: avgScore,
            strengths: feedbacks.filter((_, i) => scoredQuestions[i].score >= 70),
            improvements: feedbacks.filter(
              (_, i) => scoredQuestions[i].score < 70
            ),
            summary: `Evaluated ${scoredQuestions.length} of ${interviewDoc.questions.length} questions with an average score of ${avgScore}% (${derivedRating}).`,
            evaluatedBy: "saved_evaluations",
            generatedAt: new Date(),
          };
          if (interviewDoc.score === null || interviewDoc.score === undefined) {
            interviewDoc.score = avgScore;
          }
          if (!interviewDoc.rating || interviewDoc.rating === "Pending") {
            interviewDoc.rating = derivedRating;
          }
          await interviewDoc.save();
        }
      }
    }

    const interviewObj = interviewDoc.toObject();
    const report = buildSessionReport(interviewObj);

    return res.status(200).json({
      success: true,
      sessionId: String(interviewDoc._id),
      report,
    });
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// GET /api/mock-history/:sessionId/report/status
// ---------------------------------------------------------------------------
export const getInterviewReportStatus = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const sessionId = req.params.sessionId || req.params.id;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Valid authentication required.",
      });
    }

    if (!sessionId || !mongoose.isValidObjectId(sessionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interview session ID.",
      });
    }

    const interview = await Interview.findById(sessionId)
      .select("userId status completedAt score rating evaluation questions")
      .lean();

    if (!interview) {
      return res.status(404).json({
        success: false,
        message: "Interview session not found.",
      });
    }

    if (String(interview.userId) !== String(userId)) {
      return res.status(403).json({
        success: false,
        message: "Access denied.",
      });
    }

    const validScore = getValidScore(interview);
    const hasEvaluation = Boolean(
      validScore !== null ||
        interview.evaluation?.summary ||
        (Array.isArray(interview.questions) &&
          interview.questions.some(
            (q) => typeof q.score === "number" || q.aiEvaluation
          ))
    );

    return res.status(200).json({
      success: true,
      sessionId: String(interview._id),
      status: hasEvaluation ? "ready" : "unavailable",
      hasReport: hasEvaluation,
      questionsCount: Array.isArray(interview.questions)
        ? interview.questions.length
        : 0,
      evaluatedBy: interview.evaluation?.evaluatedBy || null,
    });
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// POST /api/interviews/:id/evaluate-answer
// Real LLM-based per-question answer evaluation
// ---------------------------------------------------------------------------
export const evaluateAnswer = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const id = req.params.sessionId || req.params.id;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Valid authentication required.",
      });
    }

    if (!id || !mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interview session ID.",
      });
    }

    const {
      questionIndex,
      questionText,
      questionType = "technical",
      difficulty = "Medium",
      answerText = "",
      expectedConcepts = [],
      provider: requestedProvider,
      model: requestedModel,
    } = req.body;

    if (typeof questionText !== "string" || !questionText.trim()) {
      return res.status(400).json({
        success: false,
        message: "questionText is required.",
      });
    }

    if (typeof questionIndex !== "number" || questionIndex < 0) {
      return res.status(400).json({
        success: false,
        message: "questionIndex must be a non-negative integer.",
      });
    }

    const interview = await Interview.findOne({ _id: id, userId });
    if (!interview) {
      return res.status(404).json({
        success: false,
        message: "Interview not found or access denied.",
      });
    }

    const { systemPrompt, userPrompt, rubric } = buildEvaluationPrompt({
      questionText: questionText.trim(),
      answerText: String(answerText).trim(),
      questionType,
      difficulty,
      expectedConcepts: Array.isArray(expectedConcepts)
        ? expectedConcepts.map(String).filter(Boolean)
        : [],
    });

    const providerId = requestedProvider || DEFAULT_EVAL_PROVIDER;
    const modelId = requestedModel || DEFAULT_EVAL_MODEL;

    let rawResponse;
    try {
      rawResponse = await generateAIResponse({
        providerId,
        modelId,
        messages: [
          { role: "user", content: `${systemPrompt}\n\n${userPrompt}` },
        ],
      });
    } catch (aiErr) {
      if (aiErr.isNotConfigured) {
        return res.status(503).json({
          success: false,
          isNotConfigured: true,
          providerId: aiErr.providerId,
          message: aiErr.message,
        });
      }
      throw aiErr;
    }

    let parsed;
    try {
      parsed = parseLLMJson(rawResponse.content);
    } catch (parseErr) {
      return res.status(502).json({
        success: false,
        message: `AI model returned unparseable evaluation: ${parseErr.message}`,
      });
    }

    const evaluation = validateEvaluationResponse(parsed, rubric);

    try {
      const updatePath = `questions.${questionIndex}`;
      await Interview.updateOne(
        { _id: id, userId },
        {
          $set: {
            [`${updatePath}.aiEvaluation`]: evaluation,
            [`${updatePath}.score`]: evaluation.overallScore,
            [`${updatePath}.feedback`]: evaluation.feedback,
            [`${updatePath}.questionType`]: questionType,
            [`${updatePath}.difficulty`]: difficulty,
          },
        }
      );
    } catch (dbErr) {
      console.warn(
        "Could not persist per-question AI evaluation:",
        dbErr.message
      );
    }

    return res.status(200).json({
      success: true,
      questionIndex,
      evaluation,
      provider: rawResponse.provider,
      model: rawResponse.model,
    });
  } catch (error) {
    next(error);
  }
};

// ---------------------------------------------------------------------------
// POST /api/interviews/:id/finalize
// Aggregate all per-question AI evaluations into a session-level summary
// ---------------------------------------------------------------------------
export const finalizeInterview = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const id = req.params.sessionId || req.params.id;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Valid authentication required.",
      });
    }

    if (!id || !mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interview ID.",
      });
    }

    const interview = await Interview.findOne({ _id: id, userId });
    if (!interview) {
      return res.status(404).json({
        success: false,
        message: "Interview not found or access denied.",
      });
    }

    const questionEvals = (interview.questions || [])
      .map((q) => q.aiEvaluation)
      .filter(Boolean);

    const aggregate = aggregateSessionEvaluation(questionEvals);

    if (!aggregate) {
      return res.status(400).json({
        success: false,
        message:
          "No per-question AI evaluations found. Run evaluate-answer for each question first.",
      });
    }

    interview.evaluation = {
      ...interview.evaluation?.toObject?.(),
      overallScore: aggregate.overallScore,
      strengths: aggregate.strengths,
      improvements: aggregate.improvements,
      missingConcepts: aggregate.missingConcepts,
      summary: `AI-evaluated session: ${aggregate.overallScore}/100 (${aggregate.rating}). ${aggregate.strengths.length} strengths identified. ${aggregate.improvements.length} improvement areas flagged.`,
      evaluatedBy: "ai",
      generatedAt: new Date(),
    };
    interview.score = aggregate.overallScore;
    interview.rating = aggregate.rating;

    await interview.save();

    let unlockedAchievements = [];
    try {
      const achState = await syncAndGetUserAchievements(userId);
      unlockedAchievements = achState.unnotifiedUnlocks || [];
    } catch (_achErr) {
      // Non-blocking achievement evaluation
    }

    return res.status(200).json({
      success: true,
      evaluation: interview.evaluation,
      score: interview.score,
      rating: interview.rating,
      unlockedAchievements,
    });
  } catch (error) {
    next(error);
  }
};
