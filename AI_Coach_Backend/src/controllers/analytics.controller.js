// src/controllers/analytics.controller.js
import mongoose from "mongoose";
import Interview from "../models/Interview.js";
import { generateAIResponse } from "../services/ai/providers.js";
import { buildCompletedInterviewsFilter } from "../services/canonicalInterview.service.js";

const getUserId = (req) => {
  const id = req.user?.userId;
  return id && mongoose.isValidObjectId(id) ? id : null;
};

/**
 * GET /api/analytics/overview
 * Returns aggregated stats for the top stat cards.
 */
export const getOverview = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ success: false, message: "Authentication required." });

    const pipeline = [
      { $match: buildCompletedInterviewsFilter(userId) },
      {
        $group: {
          _id: null,
          totalInterviews: { $sum: 1 },
          avgScore: { $avg: "$score" },
          bestScore: { $max: "$score" },
          totalDuration: { $sum: "$durationMinutes" },
        },
      },
    ];
    const [agg] = await Interview.aggregate(pipeline);
    if (!agg) {
      return res.status(200).json({ success: true, data: { totalInterviews: 0, avgScore: null, bestScore: null, totalDuration: 0 } });
    }
    const overview = {
      totalInterviews: agg.totalInterviews,
      avgScore: Math.round(agg.avgScore),
      bestScore: agg.bestScore,
      totalDuration: agg.totalDuration,
    };
    return res.status(200).json({ success: true, data: overview });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/analytics/trends
 * Returns scoreTrend and peerTrend arrays for the last N completed interviews.
 * Query param `days` can limit the window (default 30).
 */
export const getPerformanceTrends = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ success: false, message: "Authentication required." });
    const days = Number(req.query.days) || 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const baseFilter = buildCompletedInterviewsFilter(userId);
    const interviews = await Interview.find({
      ...baseFilter,
      completedAt: { ...baseFilter.completedAt, $gte: since },
    })
      .sort({ completedAt: 1 })
      .select("score evaluation")
      .lean();

    const scoreTrend = interviews.map((i) => i.score ?? 0);
    const peerTrend = interviews.map((i) => {
      // Use overallScore from evaluation if present, otherwise fallback to score.
      if (i.evaluation && typeof i.evaluation.overallScore === "number") return i.evaluation.overallScore;
      return i.score ?? 0;
    });

    return res.status(200).json({ success: true, data: { scoreTrend, peerTrend } });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/analytics/track-performance
 * Returns skill breakdown (average score per track).
 */
export const getTrackPerformance = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ success: false, message: "Authentication required." });

    const pipeline = [
      { $match: buildCompletedInterviewsFilter(userId) },
      {
        $group: {
          _id: "$role", // assume role == track name
          avgScore: { $avg: "$score" },
          count: { $sum: 1 },
        },
      },
      { $project: { track: "$_id", avgScore: { $round: ["$avgScore", 0] }, count: 1, _id: 0 } },
      { $sort: { avgScore: -1 } },
    ];
    const results = await Interview.aggregate(pipeline);

    const skillBreakdown = results.map((r) => ({ name: r.track, score: r.avgScore }));
    return res.status(200).json({ success: true, data: skillBreakdown });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/analytics/recent-sessions
 * Returns the latest 5 completed interviews formatted for the table.
 */
export const getRecentSessions = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ success: false, message: "Authentication required." });
    const sessions = await Interview.find(buildCompletedInterviewsFilter(userId))
      .sort({ completedAt: -1 })
      .limit(5)
      .select("title role score durationMinutes completedAt")
      .lean();
    const formatted = sessions.map((i) => ({
      session: i.title,
      track: i.role,
      date: i.completedAt.toISOString(),
      duration: `${i.durationMinutes} min`,
      score: i.score,
    }));
    return res.status(200).json({ success: true, data: formatted });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/analytics/question-types
 * Returns ranking of question categories by attempts and average score.
 */
export const getQuestionTypes = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ success: false, message: "Authentication required." });

    const pipeline = [
      { $match: buildCompletedInterviewsFilter(userId) },
      { $unwind: "$questions" },
      {
        $group: {
          _id: "$questions.questionType", // assume questionType field exists, fallback to "technical"
          attempts: { $sum: 1 },
          totalScore: { $sum: "$questions.score" },
        },
      },
      {
        $project: {
          type: "$_id",
          attempts: 1,
          avgScore: { $cond: [{ $eq: ["$attempts", 0] }, 0, { $round: [{ $divide: ["$totalScore", "$attempts"] }, 0] }] },
          _id: 0,
        },
      },
      { $sort: { attempts: -1 } },
      { $limit: 10 },
    ];
    const results = await Interview.aggregate(pipeline);
    const top = results.map((r, idx) => ({ number: String(idx + 1).padStart(2, "0"), title: r.type ?? "Technical", meta: `${r.attempts} sessions · avg ${r.avgScore}%` }));
    return res.status(200).json({ success: true, data: top });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/analytics/strengths-weaknesses
 * Returns arrays of strengths and focus areas (weaknesses).
 */
export const getStrengthsWeaknesses = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ success: false, message: "Authentication required." });

    const pipeline = [
      { $match: { ...buildCompletedInterviewsFilter(userId), "evaluation.strengths": { $exists: true } } },
      { $project: { strengths: "$evaluation.strengths", improvements: "$evaluation.improvements" } },
      { $unwind: { path: "$strengths", preserveNullAndEmptyArrays: true } },
      { $unwind: { path: "$improvements", preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: null,
          strengths: { $addToSet: "$strengths" },
          weaknesses: { $addToSet: "$improvements" },
        },
      },
    ];
    const [agg] = await Interview.aggregate(pipeline);
    const strengths = agg?.strengths?.filter(Boolean) ?? [];
    const focusAreas = agg?.weaknesses?.filter(Boolean) ?? [];
    return res.status(200).json({ success: true, data: { strengths, focusAreas } });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/analytics/insights
 * Generates AI‑powered insights based on recent interview history.
 */
export const getInsights = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ success: false, message: "Authentication required." });

    const recent = await Interview.find(buildCompletedInterviewsFilter(userId))
      .sort({ completedAt: -1 })
      .limit(10)
      .lean();
    if (!recent.length) return res.status(200).json({ success: true, data: [] });

    const prompt = `
You are Prepzo Copilot. Using the following interview records, produce 3‑5 concise AI insights.
Each insight must be a JSON object with fields: type (green/yellow/red), title, description.
Do not fabricate data; only reference actual scores and trends.

Records:
${recent
      .map(
        (i) => `- ${i.role} on ${i.completedAt.toISOString().split("T")[0]}: score ${i.score}`
      )
      .join("\n")}
`; // end prompt

    const aiResult = await generateAIResponse({
      providerId: "openai",
      modelId: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
    });
    let insights = [];
    try {
      insights = JSON.parse(aiResult.content);
    } catch (e) {
      console.warn("Failed to parse AI insights JSON", e);
    }
    return res.status(200).json({ success: true, data: insights });
  } catch (err) {
    console.error("Insights error", err);
    // Return empty list on failure to avoid UI fabrications.
    return res.status(200).json({ success: true, data: [] });
  }
};

/**
 * GET /api/analytics/recommended-mock
 * Determines a recommended mock interview based on the lowest‑scoring track.
 */
export const getRecommendedMock = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ success: false, message: "Authentication required." });

    // Compute average score per track for completed interviews.
    const pipeline = [
      { $match: buildCompletedInterviewsFilter(userId) },
      {
        $group: {
          _id: "$role",
          avgScore: { $avg: "$score" },
          attempts: { $sum: 1 },
        },
      },
      { $sort: { avgScore: 1 } }, // lowest first
      { $limit: 1 },
    ];
    const [worst] = await Interview.aggregate(pipeline);
    if (!worst) {
      // No history – return a generic beginner recommendation.
      return res.status(200).json({ success: true, data: { track: "DSA", difficulty: "Beginner" } });
    }
    // Define difficulty heuristics based on attempts.
    const difficulty = worst.attempts >= 5 ? "Medium" : "Beginner";
    return res.status(200).json({ success: true, data: { track: worst._id, difficulty } });
  } catch (err) {
    next(err);
  }
};
