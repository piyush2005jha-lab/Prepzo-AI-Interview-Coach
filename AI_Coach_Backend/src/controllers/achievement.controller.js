import {
  syncAndGetUserAchievements,
  acknowledgeAchievementNotifications,
  buildShareableAchievementCard,
} from "../services/achievement.service.js";

// Rate limiter for evaluation & share endpoints (Phase 17)
const achievementRateLimit = new Map();
const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_MINUTE = 30;

function checkAchievementRateLimit(userId) {
  const key = String(userId);
  const now = Date.now();
  const entry = achievementRateLimit.get(key) || {
    count: 0,
    resetAt: now + WINDOW_MS,
  };
  if (now > entry.resetAt) {
    entry.count = 1;
    entry.resetAt = now + WINDOW_MS;
    achievementRateLimit.set(key, entry);
    return true;
  }
  if (entry.count >= MAX_REQUESTS_PER_MINUTE) {
    return false;
  }
  entry.count += 1;
  achievementRateLimit.set(key, entry);
  return true;
}

export function resetAchievementRateLimitForTests() {
  achievementRateLimit.clear();
}

/**
 * Helper to filter achievements by tab (All | Unlocked | Locked) and category
 */
export function filterAchievementsList(
  achievements = [],
  { tab = "All", category = "All Categories" } = {}
) {
  const normTab = String(tab || "All").trim().toLowerCase();
  const normCat = String(category || "All Categories").trim().toLowerCase();

  return achievements.filter((item) => {
    const tabMatch =
      normTab === "all" ||
      (normTab === "unlocked" && item.unlocked) ||
      (normTab === "locked" && !item.unlocked);

    if (!tabMatch) return false;

    if (!normCat || normCat === "all" || normCat === "all categories") {
      return true;
    }

    const itemCat = String(item.category || "").toLowerCase();
    const aliases = Array.isArray(item.categoryAliases)
      ? item.categoryAliases.map((a) => String(a).toLowerCase())
      : [];

    return itemCat === normCat || aliases.includes(normCat);
  });
}

/**
 * GET /api/achievements
 * Returns full achievements state, filtered achievements, progress summary, recent milestones, next milestone, and newly unlocked notifications.
 */
export async function getAchievements(req, res, next) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const tzOffset = Number(req.query.tzOffset) || 0;
    const tab = req.query.tab || "All";
    const category = req.query.category || "All Categories";

    const state = await syncAndGetUserAchievements(userId, { tzOffset });
    const filteredAchievements = filterAchievementsList(state.achievements, {
      tab,
      category,
    });

    return res.status(200).json({
      success: true,
      data: {
        ...state,
        filteredAchievements,
        activeFilters: {
          tab,
          category,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/achievements/progress
 * Returns Interview Journey overall progress, streak, and next milestone recommendation.
 */
export async function getAchievementProgress(req, res, next) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const tzOffset = Number(req.query.tzOffset) || 0;
    const state = await syncAndGetUserAchievements(userId, { tzOffset });

    return res.status(200).json({
      success: true,
      data: {
        journeyProgress: state.journeyProgress,
        streak: state.streak,
        nextMilestone: state.nextMilestone,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/achievements/milestones
 * Returns Recent Milestones timeline (latest 4 unlocked events) and Next Milestone recommendation.
 */
export async function getAchievementMilestones(req, res, next) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const tzOffset = Number(req.query.tzOffset) || 0;
    const state = await syncAndGetUserAchievements(userId, { tzOffset });

    return res.status(200).json({
      success: true,
      data: {
        recentMilestones: state.recentMilestones,
        nextMilestone: state.nextMilestone,
        unlockedCount: state.journeyProgress.unlockedCount,
        totalAchievements: state.journeyProgress.totalAchievements,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/achievements/:achievementId
 * Returns detailed information for a specific achievement.
 */
export async function getAchievementById(req, res, next) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const { achievementId } = req.params;
    const tzOffset = Number(req.query.tzOffset) || 0;
    const state = await syncAndGetUserAchievements(userId, { tzOffset });

    const found = state.achievements.find(
      (a) =>
        a.achievementId === achievementId || String(a.id) === String(achievementId)
    );

    if (!found) {
      return res.status(404).json({
        success: false,
        message: `Achievement "${achievementId}" not found`,
      });
    }

    return res.status(200).json({
      success: true,
      data: found,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/achievements/evaluate
 * Server-side authoritative evaluation of all achievement criteria against persisted MongoDB records.
 * Client-supplied progress values are strictly ignored.
 */
export async function evaluateUserAchievements(req, res, next) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!checkAchievementRateLimit(userId)) {
      return res.status(429).json({
        success: false,
        message: "Too many achievement evaluation requests. Please wait a moment.",
      });
    }

    const tzOffset = Number(req.body?.tzOffset ?? req.query?.tzOffset) || 0;
    const acknowledgeNotifications = Boolean(req.body?.acknowledgeNotifications);
    const achievementIdsToAck = Array.isArray(req.body?.achievementIds)
      ? req.body.achievementIds
      : [];

    const state = await syncAndGetUserAchievements(userId, { tzOffset });

    if (acknowledgeNotifications && state.unnotifiedUnlocks.length > 0) {
      await acknowledgeAchievementNotifications(
        userId,
        achievementIdsToAck.length > 0
          ? achievementIdsToAck
          : state.unnotifiedUnlocks.map((u) => u.achievementId)
      );
    }

    return res.status(200).json({
      success: true,
      data: state,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/achievements/notifications/ack
 * Marks newly unlocked achievement notifications as seen so they never repeat on reload.
 */
export async function markAchievementNotificationsSeen(req, res, next) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const achievementIds = Array.isArray(req.body?.achievementIds)
      ? req.body.achievementIds
      : [];

    await acknowledgeAchievementNotifications(userId, achievementIds);

    return res.status(200).json({
      success: true,
      message: "Achievement notifications acknowledged",
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/achievements/:achievementId/share
 * Generates a privacy-safe shareable card payload for an unlocked achievement.
 */
export async function shareAchievement(req, res, next) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (!checkAchievementRateLimit(userId)) {
      return res.status(429).json({
        success: false,
        message: "Rate limit exceeded. Please wait before sharing again.",
      });
    }

    const { achievementId } = req.params;
    const sharePayload = await buildShareableAchievementCard(
      userId,
      achievementId
    );

    return res.status(200).json({
      success: true,
      data: sharePayload,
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
