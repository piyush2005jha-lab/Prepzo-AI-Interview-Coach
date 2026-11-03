import User, { SUPPORTED_TARGET_ROLES } from "../models/User.js";
import AIInsightState from "../models/AIInsightState.js";
import { syncAndGetUserAchievements } from "../services/achievement.service.js";
import {
  buildCompleteAIInsights,
  fetchCompletedUserInterviews,
  extractAllEvaluatedQuestions,
  computeReadinessIndex,
  computeSkillBreakdown,
  computeStrongestArea,
  computeTopPriority,
  computeStrengthsAndWeaknesses,
  computePerformanceTrend,
  computeTargetRoleReadiness,
  computeMocksAnalyzedSummary,
  computeGoalsProgress,
  getOrSyncUserInsightState,
  regenerateUserActionPlan,
  askPersonalAIMentor,
  getEvidenceReferenceDetail,
} from "../services/aiInsights.service.js";

// Lightweight per-user rate limiter for expensive AI endpoints (action plan regen + mentor)
const aiRateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_AI_REQUESTS_PER_MINUTE = 15;

function checkAiRateLimit(userId) {
  const key = String(userId);
  const now = Date.now();
  const entry = aiRateLimitMap.get(key) || { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 1;
    entry.resetAt = now + RATE_LIMIT_WINDOW_MS;
    aiRateLimitMap.set(key, entry);
    return true;
  }
  if (entry.count >= MAX_AI_REQUESTS_PER_MINUTE) {
    return false;
  }
  entry.count += 1;
  aiRateLimitMap.set(key, entry);
  return true;
}

export function resetAiInsightsRateLimitForTests() {
  aiRateLimitMap.clear();
}

/**
 * GET /api/ai-insights/overview
 */
export async function getAIInsightsOverview(req, res, next) {
  try {
    const userId = req.user.userId;
    const trendLimit = Number(req.query.trendLimit) || 10;
    const trendTrack = req.query.trendTrack || "All Tracks";
    const refreshAiNarrative = req.query.refreshAi === "true";

    const data = await buildCompleteAIInsights(userId, {
      trendLimit,
      trendTrack,
      refreshAiNarrative,
      provider: req.query.provider,
      model: req.query.model,
    });

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/ai-insights/readiness
 */
export async function getAIInsightsReadiness(req, res, next) {
  try {
    const userId = req.user.userId;
    const completedInterviews = await fetchCompletedUserInterviews(userId);
    const evaluatedQuestions = extractAllEvaluatedQuestions(completedInterviews);
    const readiness = computeReadinessIndex(completedInterviews, evaluatedQuestions);
    const skills = computeSkillBreakdown(evaluatedQuestions);
    const strongestArea = computeStrongestArea(skills, completedInterviews);
    const { targetRole } = await getOrSyncUserInsightState(
      userId,
      completedInterviews,
      skills,
      { strengths: [], weaknesses: [] },
      readiness
    );
    const topPriority = computeTopPriority(skills, targetRole);

    return res.status(200).json({
      success: true,
      data: {
        ...readiness,
        strongestArea,
        topPriority,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/ai-insights/strengths-weaknesses
 */
export async function getAIInsightsStrengthsWeaknesses(req, res, next) {
  try {
    const userId = req.user.userId;
    const completedInterviews = await fetchCompletedUserInterviews(userId);
    const evaluatedQuestions = extractAllEvaluatedQuestions(completedInterviews);
    const skills = computeSkillBreakdown(evaluatedQuestions);
    const result = computeStrengthsAndWeaknesses(skills, evaluatedQuestions);

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/ai-insights/skills
 */
export async function getAIInsightsSkills(req, res, next) {
  try {
    const userId = req.user.userId;
    const completedInterviews = await fetchCompletedUserInterviews(userId);
    const evaluatedQuestions = extractAllEvaluatedQuestions(completedInterviews);
    const skills = computeSkillBreakdown(evaluatedQuestions);

    return res.status(200).json({
      success: true,
      data: {
        skills,
        totalEvaluatedSkills: skills.length,
        totalEvaluatedQuestions: evaluatedQuestions.length,
        interviewsAnalyzed: completedInterviews.length,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/ai-insights/performance-trend
 */
export async function getAIInsightsPerformanceTrend(req, res, next) {
  try {
    const userId = req.user.userId;
    const limit = Number(req.query.limit) || 10;
    const track = req.query.track || "All Tracks";

    const completedInterviews = await fetchCompletedUserInterviews(userId);
    const trend = computePerformanceTrend(completedInterviews, { limit, track });

    return res.status(200).json({
      success: true,
      data: trend,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/ai-insights/action-plan
 */
export async function getAIInsightsActionPlan(req, res, next) {
  try {
    const userId = req.user.userId;
    const statusFilter = String(req.query.status || "all").toLowerCase();

    const completedInterviews = await fetchCompletedUserInterviews(userId);
    const evaluatedQuestions = extractAllEvaluatedQuestions(completedInterviews);
    const readiness = computeReadinessIndex(completedInterviews, evaluatedQuestions);
    const skills = computeSkillBreakdown(evaluatedQuestions);
    const strengthsWeaknesses = computeStrengthsAndWeaknesses(skills, evaluatedQuestions);

    const { state, hasNewDataSinceActionPlan } = await getOrSyncUserInsightState(
      userId,
      completedInterviews,
      skills,
      strengthsWeaknesses,
      readiness
    );

    let tasks = state.actionPlan || [];
    if (statusFilter === "pending") {
      tasks = tasks.filter((t) => !t.completed);
    } else if (statusFilter === "completed") {
      tasks = tasks.filter((t) => t.completed);
    }

    return res.status(200).json({
      success: true,
      data: {
        tasks,
        allTasksCount: state.actionPlan.length,
        completedCount: state.actionPlan.filter((t) => t.completed).length,
        pendingCount: state.actionPlan.filter((t) => !t.completed).length,
        generatedAt: state.actionPlanGeneratedAt,
        hasNewDataSinceGenerated: hasNewDataSinceActionPlan,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/ai-insights/action-plan
 * Explicitly generate or regenerate the personalized action plan.
 */
export async function createOrRegenerateActionPlan(req, res, next) {
  try {
    const userId = req.user.userId;
    if (!checkAiRateLimit(userId)) {
      return res.status(429).json({
        success: false,
        message: "Too many AI generation requests. Please wait a minute before regenerating.",
      });
    }

    const result = await regenerateUserActionPlan(userId, {
      provider: req.body?.provider,
      model: req.body?.model,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/ai-insights/action-plan/:taskId
 * Toggle or set task completion status and persist in MongoDB.
 */
export async function updateActionPlanTaskStatus(req, res, next) {
  try {
    const userId = req.user.userId;
    const { taskId } = req.params;
    const { completed } = req.body || {};

    if (!taskId) {
      return res.status(400).json({
        success: false,
        message: "Task ID is required",
      });
    }

    const state = await AIInsightState.findOne({ userId });
    if (!state || !Array.isArray(state.actionPlan)) {
      return res.status(404).json({
        success: false,
        message: "Action plan not found for user",
      });
    }

    const task = state.actionPlan.find((t) => t.taskId === taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: `Task "${taskId}" not found in action plan`,
      });
    }

    const nextCompleted =
      typeof completed === "boolean" ? completed : !task.completed;
    task.completed = nextCompleted;
    task.completedAt = nextCompleted ? new Date() : null;

    await state.save();

    let unlockedAchievements = [];
    try {
      const achState = await syncAndGetUserAchievements(userId);
      unlockedAchievements = achState.unnotifiedUnlocks || [];
    } catch (_achErr) {
      // Non-blocking achievement evaluation
    }

    return res.status(200).json({
      success: true,
      data: {
        task,
        tasks: state.actionPlan,
        completedCount: state.actionPlan.filter((t) => t.completed).length,
        pendingCount: state.actionPlan.filter((t) => !t.completed).length,
        totalCount: state.actionPlan.length,
        unlockedAchievements,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/ai-insights/target-role
 */
export async function getTargetRoleReadiness(req, res, next) {
  try {
    const userId = req.user.userId;
    const completedInterviews = await fetchCompletedUserInterviews(userId);
    const evaluatedQuestions = extractAllEvaluatedQuestions(completedInterviews);
    const readiness = computeReadinessIndex(completedInterviews, evaluatedQuestions);
    const skills = computeSkillBreakdown(evaluatedQuestions);
    const strengthsWeaknesses = computeStrengthsAndWeaknesses(skills, evaluatedQuestions);

    const { targetRoleReadiness } = await getOrSyncUserInsightState(
      userId,
      completedInterviews,
      skills,
      strengthsWeaknesses,
      readiness
    );

    return res.status(200).json({
      success: true,
      data: targetRoleReadiness,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PUT /api/ai-insights/target-role
 */
export async function updateTargetRole(req, res, next) {
  try {
    const userId = req.user.userId;
    const { targetRole } = req.body || {};

    if (targetRole !== null && !SUPPORTED_TARGET_ROLES.includes(targetRole)) {
      return res.status(400).json({
        success: false,
        message: `Invalid targetRole. Must be one of: ${SUPPORTED_TARGET_ROLES.join(", ")}`,
      });
    }

    await User.findByIdAndUpdate(userId, {
      $set: {
        targetRole,
        "readinessGoals.targetRole": targetRole,
      },
    });

    let state = await AIInsightState.findOne({ userId });
    if (!state) {
      state = new AIInsightState({ userId, targetRole });
    } else {
      state.targetRole = targetRole;
      if (state.goals) {
        state.goals.targetRole = targetRole;
      }
    }
    await state.save();

    const completedInterviews = await fetchCompletedUserInterviews(userId);
    const evaluatedQuestions = extractAllEvaluatedQuestions(completedInterviews);
    const readiness = computeReadinessIndex(completedInterviews, evaluatedQuestions);
    const skills = computeSkillBreakdown(evaluatedQuestions);
    const targetRoleReadiness = computeTargetRoleReadiness(targetRole, skills, readiness);

    return res.status(200).json({
      success: true,
      data: targetRoleReadiness,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PUT /api/ai-insights/goals
 * Persist readiness goals per user (Phase 16).
 */
export async function updateReadinessGoals(req, res, next) {
  try {
    const userId = req.user.userId;
    const {
      targetReadinessScore,
      targetRole,
      targetDate,
      weeklyMockGoal,
      weeklyPracticeMinutesGoal,
    } = req.body || {};

    let state = await AIInsightState.findOne({ userId });
    if (!state) {
      state = new AIInsightState({ userId });
    }

    if (targetReadinessScore !== undefined) {
      const num = Number(targetReadinessScore);
      if (!Number.isFinite(num) || num < 10 || num > 100) {
        return res.status(400).json({
          success: false,
          message: "targetReadinessScore must be between 10 and 100",
        });
      }
      state.goals.targetReadinessScore = Math.round(num);
    }

    if (targetRole !== undefined) {
      if (targetRole !== null && !SUPPORTED_TARGET_ROLES.includes(targetRole)) {
        return res.status(400).json({
          success: false,
          message: `Invalid targetRole. Must be one of: ${SUPPORTED_TARGET_ROLES.join(", ")}`,
        });
      }
      state.targetRole = targetRole;
      state.goals.targetRole = targetRole;
    }

    if (targetDate !== undefined) {
      state.goals.targetDate = targetDate ? new Date(targetDate) : null;
    }

    if (weeklyMockGoal !== undefined) {
      const wm = Number(weeklyMockGoal);
      if (!Number.isFinite(wm) || wm < 1 || wm > 50) {
        return res.status(400).json({
          success: false,
          message: "weeklyMockGoal must be between 1 and 50",
        });
      }
      state.goals.weeklyMockGoal = Math.round(wm);
    }

    if (weeklyPracticeMinutesGoal !== undefined) {
      const pm = Number(weeklyPracticeMinutesGoal);
      if (!Number.isFinite(pm) || pm < 15 || pm > 3000) {
        return res.status(400).json({
          success: false,
          message: "weeklyPracticeMinutesGoal must be between 15 and 3000",
        });
      }
      state.goals.weeklyPracticeMinutesGoal = Math.round(pm);
    }

    await state.save();

    await User.findByIdAndUpdate(userId, {
      $set: {
        targetRole: state.targetRole,
        readinessGoals: state.goals,
      },
    });

    const completedInterviews = await fetchCompletedUserInterviews(userId);
    const evaluatedQuestions = extractAllEvaluatedQuestions(completedInterviews);
    const readiness = computeReadinessIndex(completedInterviews, evaluatedQuestions);
    const mocksSummary = computeMocksAnalyzedSummary(completedInterviews, evaluatedQuestions);
    const goalsProgress = computeGoalsProgress(state, readiness, mocksSummary);

    return res.status(200).json({
      success: true,
      data: goalsProgress,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/ai-insights/mentor
 * Personal AI Interview Mentor endpoint (Phase 13).
 */
export async function postPersonalAIMentorQuestion(req, res, next) {
  try {
    const userId = req.user.userId;
    if (!checkAiRateLimit(userId)) {
      return res.status(429).json({
        success: false,
        message: "Rate limit exceeded for AI Mentor. Please wait a moment before asking another question.",
      });
    }

    const { question, provider, model } = req.body || {};
    const response = await askPersonalAIMentor(userId, question, {
      provider,
      model,
    });

    return res.status(200).json({
      success: true,
      data: response,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    return next(error);
  }
}

/**
 * GET /api/ai-insights/evidence/:referenceId
 * Fetch supporting evidence detail for an insight reference (Phase 15).
 */
export async function getInsightEvidence(req, res, next) {
  try {
    const userId = req.user.userId;
    const { referenceId } = req.params;
    const detail = await getEvidenceReferenceDetail(userId, referenceId);

    return res.status(200).json({
      success: true,
      data: detail,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    return next(error);
  }
}
