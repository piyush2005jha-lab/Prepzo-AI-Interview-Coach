// src/controllers/analytics.controller.js
import mongoose from "mongoose";
import Interview from "../models/Interview.js";
import { generateAIResponse } from "../services/ai/providers.js";
import {
  buildCompletedInterviewsFilter,
  reconcileLegacyCompletedInterviews,
} from "../services/canonicalInterview.service.js";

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

    await reconcileLegacyCompletedInterviews(userId);

    const pipeline = [
      { $match: buildCompletedInterviewsFilter(userId) },
      {
        $group: {
          _id: null,
          totalInterviews: { $sum: 1 },
          avgScore: { $avg: "$score" },
          bestScore: { $max: "$score" },
          totalDuration: { $sum: { $ifNull: ["$durationMinutes", 0] } },
        },
      },
    ];
    const [agg] = await Interview.aggregate(pipeline);
    if (!agg) {
      return res.status(200).json({
        success: true,
        data: { totalInterviews: 0, avgScore: null, bestScore: null, totalDuration: 0 },
      });
    }
    const overview = {
      totalInterviews: agg.totalInterviews,
      avgScore: agg.avgScore != null ? Math.round(agg.avgScore) : null,
      bestScore: agg.bestScore != null ? Math.round(agg.bestScore) : null,
      totalDuration: agg.totalDuration || 0,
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

    await reconcileLegacyCompletedInterviews(userId);

    const rawDays = Number(req.query.days);
    const days = Number.isFinite(rawDays) && rawDays > 0 ? Math.min(365, Math.max(1, Math.floor(rawDays))) : 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const baseFilter = buildCompletedInterviewsFilter(userId);
    const interviews = await Interview.find({
      ...baseFilter,
      $or: [
        { completedAt: { $gte: since } },
        { createdAt: { $gte: since } },
      ],
    })
      .sort({ completedAt: 1, createdAt: 1 })
      .select("score evaluation")
      .lean();

    const scoreTrend = interviews.map((i) => (typeof i.score === "number" ? i.score : 0));

    // Calculate genuine peer cohort average across other users within the window
    let peerTrend = null;
    let peerBenchmarkAvg = null;
    let peerStatus = "Not Available";

    try {
      const peerAgg = await Interview.aggregate([
        {
          $match: {
            userId: { $ne: new mongoose.Types.ObjectId(userId) },
            status: "completed",
            score: { $ne: null, $gte: 0, $lte: 100 },
            completedAt: { $gte: since },
          },
        },
        {
          $group: {
            _id: null,
            avgScore: { $avg: "$score" },
            distinctUsers: { $addToSet: "$userId" },
            totalCount: { $sum: 1 },
          },
        },
      ]);

      if (peerAgg.length > 0 && peerAgg[0].distinctUsers.length >= 3) {
        peerBenchmarkAvg = Math.round(peerAgg[0].avgScore);
        peerStatus = "Measured";
        peerTrend = interviews.map(() => peerBenchmarkAvg);
      }
    } catch (_peerErr) {
      // Return null peerTrend if aggregation fails or insufficient users
    }

    return res.status(200).json({
      success: true,
      data: {
        scoreTrend,
        peerTrend,
        peerBenchmarkAvg,
        peerStatus,
      },
    });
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

    await reconcileLegacyCompletedInterviews(userId);

    const pipeline = [
      { $match: buildCompletedInterviewsFilter(userId) },
      {
        $group: {
          _id: { $ifNull: ["$track", "$role"] },
          avgScore: { $avg: "$score" },
          count: { $sum: 1 },
        },
      },
      {
        $project: {
          track: "$_id",
          avgScore: { $round: [{ $ifNull: ["$avgScore", 0] }, 0] },
          count: 1,
          _id: 0,
        },
      },
      { $sort: { avgScore: -1 } },
    ];
    const results = await Interview.aggregate(pipeline);

    const skillBreakdown = results.map((r) => ({
      name: r.track || "General",
      score: r.avgScore,
    }));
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

    await reconcileLegacyCompletedInterviews(userId);

    const sessions = await Interview.find(buildCompletedInterviewsFilter(userId))
      .sort({ completedAt: -1, createdAt: -1 })
      .limit(5)
      .select("title role track score durationMinutes completedAt createdAt")
      .lean();

    const formatted = sessions.map((i) => ({
      session: i.title || "Mock Interview",
      track: i.track || i.role || "Software",
      date: (i.completedAt || i.createdAt || new Date()).toISOString(),
      duration: `${i.durationMinutes || 1} min`,
      score: i.score ?? 0,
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

    await reconcileLegacyCompletedInterviews(userId);

    const pipeline = [
      { $match: buildCompletedInterviewsFilter(userId) },
      { $unwind: "$questions" },
      {
        $group: {
          _id: { $ifNull: ["$questions.questionType", "technical"] },
          attempts: { $sum: 1 },
          totalScore: { $sum: { $ifNull: ["$questions.score", "$score", 0] } },
        },
      },
      {
        $project: {
          type: "$_id",
          attempts: 1,
          avgScore: {
            $cond: [
              { $eq: ["$attempts", 0] },
              0,
              { $round: [{ $divide: ["$totalScore", "$attempts"] }, 0] },
            ],
          },
          _id: 0,
        },
      },
      { $sort: { attempts: -1 } },
      { $limit: 10 },
    ];
    const results = await Interview.aggregate(pipeline);
    const top = results.map((r, idx) => ({
      number: String(idx + 1).padStart(2, "0"),
      title: r.type ? r.type.charAt(0).toUpperCase() + r.type.slice(1) : "Technical",
      meta: `${r.attempts} questions · avg ${r.avgScore}%`,
    }));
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

    await reconcileLegacyCompletedInterviews(userId);

    const pipeline = [
      {
        $match: {
          ...buildCompletedInterviewsFilter(userId),
          $or: [
            { "evaluation.strengths": { $exists: true, $ne: [] } },
            { "evaluation.improvements": { $exists: true, $ne: [] } },
          ],
        },
      },
      {
        $project: {
          strengths: "$evaluation.strengths",
          improvements: "$evaluation.improvements",
        },
      },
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
 * Generates AI-powered insights based on recent interview history.
 */
export const getInsights = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ success: false, message: "Authentication required." });

    await reconcileLegacyCompletedInterviews(userId);

    const recent = await Interview.find(buildCompletedInterviewsFilter(userId))
      .sort({ completedAt: -1, createdAt: -1 })
      .limit(10)
      .lean();
    if (!recent.length) return res.status(200).json({ success: true, data: [] });

    const prompt = `
You are Prepzo Copilot. Using the following completed interview records, produce 3 concise performance insights.
Return ONLY a valid JSON array of objects with fields: type ("green" | "yellow" | "red"), title, description.
Do not fabricate data; only reference actual scores and trends.

Records:
${recent
  .map(
    (i) => `- ${i.track || i.role} on ${(i.completedAt || i.createdAt).toISOString().split("T")[0]}: score ${i.score}`
  )
  .join("\n")}
`;

    try {
      const aiResult = await generateAIResponse({
        providerId: "gemini",
        modelId: process.env.GEMINI_MODEL || "gemini-3-flash-preview",
        systemInstruction: "You are Prepzo Copilot. Respond with JSON array only.",
        messages: [{ role: "user", content: prompt }],
        responseFormat: "json",
      });
      let insights = [];
      try {
        const text = String(aiResult.content || "")
          .replace(/```json/g, "")
          .replace(/```/g, "")
          .trim();
        insights = JSON.parse(text);
      } catch (e) {
        console.warn("Failed to parse AI insights JSON", e);
      }
      return res.status(200).json({ success: true, data: Array.isArray(insights) ? insights : [] });
    } catch (err) {
      console.warn("AI insights generation error:", err.message);
      return res.status(200).json({ success: true, data: [] });
    }
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/analytics/recommended-mock
 * Determines a recommended mock interview based on the lowest-scoring track.
 */
export const getRecommendedMock = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    if (!userId) return res.status(401).json({ success: false, message: "Authentication required." });

    await reconcileLegacyCompletedInterviews(userId);

    const pipeline = [
      { $match: buildCompletedInterviewsFilter(userId) },
      {
        $group: {
          _id: { $ifNull: ["$track", "$role"] },
          avgScore: { $avg: "$score" },
          attempts: { $sum: 1 },
        },
      },
      { $sort: { avgScore: 1 } },
      { $limit: 1 },
    ];
    const [worst] = await Interview.aggregate(pipeline);
    if (!worst || !worst._id) {
      return res.status(200).json({
        success: true,
        data: { track: "Software Engineering", difficulty: "Beginner" },
      });
    }
    const difficulty = worst.attempts >= 5 ? "Medium" : "Beginner";
    return res.status(200).json({
      success: true,
      data: { track: worst._id, difficulty },
    });
  } catch (err) {
    next(err);
  }
};
