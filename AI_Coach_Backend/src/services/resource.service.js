import mongoose from "mongoose";
import ResourceLearningState from "../models/ResourceLearningState.js";
import {
  ALL_RESOURCES,
  RESOURCE_CATEGORIES,
  getResourceBySlugOrId,
  getChapterById,
  getQuizById,
  getResourceCatalogSummary,
  matchesResourceSearch,
  findBestResourceAndChapterForTopic,
} from "../data/resources/index.js";
import { getCanonicalCompletedInterviews } from "./canonicalInterview.service.js";
import { calculateActivityStreaks } from "./achievement.service.js";
import { buildCompleteAIInsights } from "./aiInsights.service.js";
import { generateAIResponse, getProviderConfigStatus } from "./ai/providers.js";

// Simple in-memory rate limiter for AI Tutor requests per user (max 25 requests / 60s)
const tutorRateLimitMap = new Map();

function checkTutorRateLimit(userId) {
  const key = String(userId);
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxRequests = 25;
  const timestamps = (tutorRateLimitMap.get(key) || []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= maxRequests) {
    return false;
  }
  timestamps.push(now);
  tutorRateLimitMap.set(key, timestamps);
  return true;
}

export async function getOrCreateLearningState(userId) {
  if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
    const err = new Error("Invalid authenticated user identifier");
    err.statusCode = 401;
    throw err;
  }

  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  let state = await ResourceLearningState.findOne({ userId: cleanUserId });
  if (!state) {
    try {
      state = await ResourceLearningState.create({
        userId: cleanUserId,
        progress: [],
        bookmarks: [],
        notes: [],
        quizAttempts: [],
        tutorHistory: [],
      });
    } catch (err) {
      if (err?.code === 11000) {
        state = await ResourceLearningState.findOne({ userId: cleanUserId });
      } else {
        throw err;
      }
    }
  }
  return state;
}

export function calculateResourceProgressPercent(resource, progressEntry) {
  if (!resource || !progressEntry) return 0;
  if (progressEntry.completed) return 100;

  const totalChapters = resource.chapters.length;
  if (totalChapters === 0) return 0;

  const validChapterIds = new Set(resource.chapters.map((ch) => ch.chapterId));
  const completedChapters = (progressEntry.completedChapterIds || []).filter((id) =>
    validChapterIds.has(id)
  ).length;

  const allTopicIds = resource.chapters.flatMap((ch) =>
    (ch.topics || []).map((t) => t.topicId)
  );
  const validTopicIds = new Set(allTopicIds);
  const completedTopics = (progressEntry.completedTopicIds || []).filter((id) =>
    validTopicIds.has(id)
  ).length;

  const chapterRatio = totalChapters > 0 ? completedChapters / totalChapters : 0;
  const topicRatio = allTopicIds.length > 0 ? completedTopics / allTopicIds.length : 0;
  const effectiveRatio = Math.max(chapterRatio, topicRatio);

  return Math.min(100, Math.round(effectiveRatio * 100));
}

function formatResourceWithUserProgress(resource, stateDoc) {
  const summary = getResourceCatalogSummary(resource);
  const progressEntry = (stateDoc?.progress || []).find(
    (p) => p.resourceSlug === resource.slug
  );
  const isBookmarked = (stateDoc?.bookmarks || []).some(
    (b) => b.resourceSlug === resource.slug && b.targetType === "resource"
  );

  const completedChaptersCount = progressEntry
    ? (progressEntry.completedChapterIds || []).length
    : 0;
  const completedTopicsCount = progressEntry
    ? (progressEntry.completedTopicIds || []).length
    : 0;
  const progressPercent = progressEntry
    ? calculateResourceProgressPercent(resource, progressEntry)
    : 0;

  return {
    ...summary,
    progressPercent,
    completedChaptersCount,
    totalChaptersCount: summary.totalChapters,
    completedTopicsCount,
    totalTopicsCount: summary.totalTopics,
    started: Boolean(progressEntry),
    completed: Boolean(progressEntry?.completed || progressPercent === 100),
    lastVisitedChapterId:
      progressEntry?.lastVisitedChapterId ||
      (resource.chapters[0] ? resource.chapters[0].chapterId : null),
    bookmarked: isBookmarked,
  };
}

export async function buildPersonalizedPreparationPath(
  userId,
  stateDoc,
  tzOffset = 0,
  preloadedInterviews = null
) {
  const totalChaptersAllResources = ALL_RESOURCES.reduce(
    (sum, r) => sum + r.chapters.length,
    0
  );
  const completedChaptersTotal = ALL_RESOURCES.reduce((sum, r) => {
    const entry = (stateDoc?.progress || []).find((p) => p.resourceSlug === r.slug);
    if (!entry) return sum;
    const validIds = new Set(r.chapters.map((ch) => ch.chapterId));
    return sum + (entry.completedChapterIds || []).filter((id) => validIds.has(id)).length;
  }, 0);

  const overallLibraryProgress =
    totalChaptersAllResources > 0
      ? Math.round((completedChaptersTotal / totalChaptersAllResources) * 100)
      : 0;

  const completedInterviews = Array.isArray(preloadedInterviews)
    ? preloadedInterviews
    : await getCanonicalCompletedInterviews(userId);

  let insights = null;
  if (completedInterviews.length > 0) {
    try {
      insights = await buildCompleteAIInsights(userId, { tzOffset });
    } catch (_err) {
      insights = null;
    }
  }

  const mocksAnalyzed =
    insights?.summaryCards?.mocksAnalyzed?.count ??
    insights?.summary?.mocksAnalyzed ??
    completedInterviews.length;

  // Find any resource the user is actively studying that isn't 100% done yet
  const activeInProgressEntries = [...(stateDoc?.progress || [])]
    .filter((p) => !p.completed && (p.progressPercent || 0) < 100)
    .sort((a, b) => new Date(b.lastVisitedAt || 0) - new Date(a.lastVisitedAt || 0));

  if (mocksAnalyzed === 0) {
    // Foundational path for users with 0 completed mock interviews
    let focusTarget = {
      resourceSlug: "data-structures-and-algorithms",
      resourceTitle: "Data Structures & Algorithms",
      chapterId: "dsa-ch-1",
      chapterTitle: "Chapter 1 — Complexity Analysis",
      label: "Data Structures & Algorithms",
    };
    let nextTarget = {
      resourceSlug: "system-design-fundamentals",
      resourceTitle: "System Design Fundamentals",
      chapterId: "sd-ch-1",
      chapterTitle: "Chapter 1 — System Design Introduction",
      label: "System Design Fundamentals",
    };

    if (activeInProgressEntries.length > 0) {
      const activeRes = getResourceBySlugOrId(activeInProgressEntries[0].resourceSlug);
      if (activeRes) {
        const completedSet = new Set(activeInProgressEntries[0].completedChapterIds || []);
        const nextUnfinishedChapter =
          activeRes.chapters.find((ch) => !completedSet.has(ch.chapterId)) ||
          activeRes.chapters[0];
        focusTarget = {
          resourceSlug: activeRes.slug,
          resourceTitle: activeRes.title,
          chapterId: nextUnfinishedChapter.chapterId,
          chapterTitle: nextUnfinishedChapter.title,
          label: `${activeRes.title} (${nextUnfinishedChapter.title.replace(
            /^Chapter\s+\d+\s*[—-]\s*/i,
            ""
          )})`,
        };

        const secondResource =
          ALL_RESOURCES.find((r) => r.slug !== activeRes.slug) || ALL_RESOURCES[1];
        nextTarget = {
          resourceSlug: secondResource.slug,
          resourceTitle: secondResource.title,
          chapterId: secondResource.chapters[0].chapterId,
          chapterTitle: secondResource.chapters[0].title,
          label: secondResource.title,
        };
      }
    }

    return {
      type: "FOUNDATIONAL PATH",
      isFoundational: true,
      mocksAnalyzed: 0,
      title: "Your personalized preparation path",
      description:
        completedChaptersTotal > 0
          ? `Foundational Preparation Path (${completedChaptersTotal} of ${totalChaptersAllResources} chapters completed). Complete a mock interview to unlock AI performance-driven topic targeting.`
          : "Foundational Preparation Path — Start with core Data Structures & Algorithms and System Design fundamentals, or complete your first mock interview for AI-targeted weak-area recommendations.",
      progress: overallLibraryProgress,
      current: focusTarget.label,
      next: nextTarget.label,
      focusTarget,
      nextTarget,
      completedChaptersTotal,
      totalChaptersAllResources,
    };
  }

  // User has completed >= 1 mock interviews: derive Focus & Next from AI Insights weaknesses & action plan
  const weaknesses =
    insights?.strengthsWeaknesses?.weaknesses ||
    insights?.overview?.weaknesses ||
    [];
  const actionPlanFocus =
    insights?.actionPlan?.tasks ||
    insights?.actionPlan?.priorityTopics ||
    [];
  const latestInterviewQuestionTopic =
    completedInterviews[0]?.questions?.[0]?.topic ||
    completedInterviews[0]?.track ||
    completedInterviews[0]?.role;

  const primaryWeakTopic =
    weaknesses[0]?.topic ||
    actionPlanFocus[0]?.topic ||
    insights?.summaryCards?.topPriority?.topic ||
    latestInterviewQuestionTopic ||
    "Dynamic Programming";
  const secondaryWeakTopic =
    weaknesses[1]?.topic ||
    actionPlanFocus[1]?.topic ||
    (String(primaryWeakTopic).toLowerCase().includes("system")
      ? "Top 50 Interview Patterns"
      : "System Design");

  const focusTarget = findBestResourceAndChapterForTopic(primaryWeakTopic);
  let nextTarget = findBestResourceAndChapterForTopic(secondaryWeakTopic);
  if (
    nextTarget.resourceSlug === focusTarget.resourceSlug &&
    nextTarget.chapterId === focusTarget.chapterId
  ) {
    nextTarget = {
      resourceSlug: "system-design-fundamentals",
      resourceTitle: "System Design Fundamentals",
      chapterId: "sd-ch-1",
      chapterTitle: "Chapter 1 — System Design Introduction",
      label: "System Design Fundamentals",
    };
  }

  // Calculate path progress combining the user's progress on the recommended Focus & Next resources + overall library completion
  const focusRes = getResourceBySlugOrId(focusTarget.resourceSlug);
  const nextRes = getResourceBySlugOrId(nextTarget.resourceSlug);
  const focusEntry = (stateDoc?.progress || []).find(
    (p) => p.resourceSlug === focusTarget.resourceSlug
  );
  const nextEntry = (stateDoc?.progress || []).find(
    (p) => p.resourceSlug === nextTarget.resourceSlug
  );

  const focusPct = focusRes ? calculateResourceProgressPercent(focusRes, focusEntry) : 0;
  const nextPct = nextRes ? calculateResourceProgressPercent(nextRes, nextEntry) : 0;
  const combinedPathProgress = Math.max(
    overallLibraryProgress,
    Math.round(focusPct * 0.6 + nextPct * 0.4)
  );

  return {
    type: "AI CURATED",
    isFoundational: false,
    mocksAnalyzed,
    title: "Your personalized preparation path",
    description: `Based on your ${mocksAnalyzed} completed mock interview${
      mocksAnalyzed === 1 ? "" : "s"
    }, AI recommends focusing on ${focusTarget.label} and ${nextTarget.label} next.`,
    progress: combinedPathProgress,
    current: focusTarget.label,
    next: nextTarget.label,
    focusTarget,
    nextTarget,
    completedChaptersTotal,
    totalChaptersAllResources,
  };
}

export async function getResourcesLandingPayload(
  userId,
  { category = "All Resources", search = "", tzOffset = 0 } = {}
) {
  const [stateDoc, canonicalInterviews] = await Promise.all([
    getOrCreateLearningState(userId),
    getCanonicalCompletedInterviews(userId),
  ]);

  const { currentStreak } = calculateActivityStreaks(
    canonicalInterviews,
    new Date(),
    tzOffset
  );

  const featuredResource = await buildPersonalizedPreparationPath(
    userId,
    stateDoc,
    tzOffset,
    canonicalInterviews
  );

  const allWithProgress = ALL_RESOURCES.map((r) =>
    formatResourceWithUserProgress(r, stateDoc)
  );

  const filteredResources = ALL_RESOURCES.filter((r) => {
    const categoryMatches =
      !category ||
      category === "All Resources" ||
      r.category.toLowerCase() === String(category).trim().toLowerCase();
    if (!categoryMatches) return false;
    return matchesResourceSearch(r, search);
  }).map((r) => formatResourceWithUserProgress(r, stateDoc));

  const startedResourcesCount = allWithProgress.filter((r) => r.started).length;
  const completedResourcesCount = allWithProgress.filter((r) => r.completed).length;

  return {
    streak: currentStreak,
    categories: RESOURCE_CATEGORIES,
    featuredResource,
    resources: filteredResources,
    allResourcesCount: ALL_RESOURCES.length,
    summary: {
      totalResources: ALL_RESOURCES.length,
      startedResourcesCount,
      completedResourcesCount,
      completedChaptersTotal: featuredResource.completedChaptersTotal,
      totalChaptersAllResources: featuredResource.totalChaptersAllResources,
      bookmarksCount: (stateDoc.bookmarks || []).length,
      notesCount: (stateDoc.notes || []).length,
      quizzesTakenCount: (stateDoc.quizAttempts || []).length,
    },
  };
}

export async function getResourceDetailPayload(
  userId,
  slugOrId,
  { chapterId = null, recordVisit = true, tzOffset = 0 } = {}
) {
  const resource = getResourceBySlugOrId(slugOrId);
  if (!resource) {
    const err = new Error("Resource not found");
    err.statusCode = 404;
    throw err;
  }

  const [stateDoc, canonicalInterviews] = await Promise.all([
    getOrCreateLearningState(userId),
    getCanonicalCompletedInterviews(userId),
  ]);

  const { currentStreak } = calculateActivityStreaks(
    canonicalInterviews,
    new Date(),
    tzOffset
  );

  let progressEntry = stateDoc.progress.find((p) => p.resourceSlug === resource.slug);
  const requestedChapter = getChapterById(
    resource,
    chapterId || progressEntry?.lastVisitedChapterId
  );
  const activeChapter = requestedChapter || resource.chapters[0];

  if (recordVisit) {
    if (!progressEntry) {
      stateDoc.progress.push({
        resourceSlug: resource.slug,
        startedAt: new Date(),
        lastVisitedAt: new Date(),
        lastVisitedChapterId: activeChapter.chapterId,
        startedChapterIds: [activeChapter.chapterId],
        completedChapterIds: [],
        completedTopicIds: [],
        completed: false,
        completedAt: null,
        progressPercent: 0,
      });
    } else {
      progressEntry.lastVisitedAt = new Date();
      progressEntry.lastVisitedChapterId = activeChapter.chapterId;
      if (!progressEntry.startedChapterIds.includes(activeChapter.chapterId)) {
        progressEntry.startedChapterIds.push(activeChapter.chapterId);
      }
      progressEntry.progressPercent = calculateResourceProgressPercent(
        resource,
        progressEntry
      );
    }
    await stateDoc.save();
    progressEntry = stateDoc.progress.find((p) => p.resourceSlug === resource.slug);
  }

  const progressPercent = progressEntry
    ? calculateResourceProgressPercent(resource, progressEntry)
    : 0;

  const resourceBookmarks = (stateDoc.bookmarks || []).filter(
    (b) => b.resourceSlug === resource.slug
  );
  const resourceNotes = (stateDoc.notes || [])
    .filter((n) => n.resourceSlug === resource.slug)
    .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
  const resourceQuizAttempts = (stateDoc.quizAttempts || [])
    .filter((q) => q.resourceSlug === resource.slug)
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));
  const resourceTutorHistory = (stateDoc.tutorHistory || [])
    .filter((t) => t.resourceSlug === resource.slug)
    .slice(-20);

  return {
    streak: currentStreak,
    resource: {
      id: resource.id,
      slug: resource.slug,
      category: resource.category,
      type: resource.type,
      title: resource.title,
      description: resource.description,
      overview: resource.overview || resource.description,
      topics: resource.topics,
      level: resource.level,
      time: resource.time,
      estimatedHours: resource.estimatedHours,
      icon: resource.icon,
      tags: resource.tags || [],
      externalReferences: resource.externalReferences || [],
      chapters: resource.chapters,
      questionBank: resource.questionBank || [],
    },
    activeChapterId: activeChapter.chapterId,
    userProgress: {
      resourceSlug: resource.slug,
      started: Boolean(progressEntry),
      completed: Boolean(progressEntry?.completed || progressPercent === 100),
      progressPercent,
      lastVisitedChapterId: activeChapter.chapterId,
      startedChapterIds: progressEntry?.startedChapterIds || [activeChapter.chapterId],
      completedChapterIds: progressEntry?.completedChapterIds || [],
      completedTopicIds: progressEntry?.completedTopicIds || [],
      completedChaptersCount: (progressEntry?.completedChapterIds || []).length,
      totalChaptersCount: resource.chapters.length,
    },
    bookmarks: resourceBookmarks,
    notes: resourceNotes,
    quizAttempts: resourceQuizAttempts,
    tutorHistory: resourceTutorHistory,
  };
}

export async function updateUserResourceProgress(
  userId,
  { resourceSlug, chapterId = null, topicId = null, action = "toggle_chapter" }
) {
  const resource = getResourceBySlugOrId(resourceSlug);
  if (!resource) {
    const err = new Error("Resource not found");
    err.statusCode = 404;
    throw err;
  }

  const stateDoc = await getOrCreateLearningState(userId);
  let entry = stateDoc.progress.find((p) => p.resourceSlug === resource.slug);
  if (!entry) {
    stateDoc.progress.push({
      resourceSlug: resource.slug,
      startedAt: new Date(),
      lastVisitedAt: new Date(),
      lastVisitedChapterId: chapterId || resource.chapters[0]?.chapterId || null,
      startedChapterIds: chapterId ? [chapterId] : [],
      completedChapterIds: [],
      completedTopicIds: [],
      completed: false,
      completedAt: null,
      progressPercent: 0,
    });
    entry = stateDoc.progress.find((p) => p.resourceSlug === resource.slug);
  }

  entry.lastVisitedAt = new Date();
  if (chapterId) {
    entry.lastVisitedChapterId = chapterId;
    if (!entry.startedChapterIds.includes(chapterId)) {
      entry.startedChapterIds.push(chapterId);
    }
  }

  const chapter = chapterId ? getChapterById(resource, chapterId) : null;

  if (action === "visit_chapter") {
    // Only updates visit state, does not mark completed
  } else if (action === "complete_chapter" && chapter) {
    if (!entry.completedChapterIds.includes(chapter.chapterId)) {
      entry.completedChapterIds.push(chapter.chapterId);
    }
    for (const t of chapter.topics || []) {
      if (!entry.completedTopicIds.includes(t.topicId)) {
        entry.completedTopicIds.push(t.topicId);
      }
    }
  } else if (action === "uncomplete_chapter" && chapter) {
    entry.completedChapterIds = entry.completedChapterIds.filter(
      (id) => id !== chapter.chapterId
    );
    const chapterTopicIds = new Set((chapter.topics || []).map((t) => t.topicId));
    entry.completedTopicIds = entry.completedTopicIds.filter(
      (id) => !chapterTopicIds.has(id)
    );
    entry.completed = false;
    entry.completedAt = null;
  } else if (action === "toggle_chapter" && chapter) {
    if (entry.completedChapterIds.includes(chapter.chapterId)) {
      entry.completedChapterIds = entry.completedChapterIds.filter(
        (id) => id !== chapter.chapterId
      );
      const chapterTopicIds = new Set((chapter.topics || []).map((t) => t.topicId));
      entry.completedTopicIds = entry.completedTopicIds.filter(
        (id) => !chapterTopicIds.has(id)
      );
      entry.completed = false;
      entry.completedAt = null;
    } else {
      entry.completedChapterIds.push(chapter.chapterId);
      for (const t of chapter.topics || []) {
        if (!entry.completedTopicIds.includes(t.topicId)) {
          entry.completedTopicIds.push(t.topicId);
        }
      }
    }
  } else if (
    (action === "complete_topic" ||
      action === "uncomplete_topic" ||
      action === "toggle_topic") &&
    topicId
  ) {
    const alreadyDone = entry.completedTopicIds.includes(topicId);
    const shouldComplete =
      action === "complete_topic" || (action === "toggle_topic" && !alreadyDone);

    if (shouldComplete && !alreadyDone) {
      entry.completedTopicIds.push(topicId);
    } else if (!shouldComplete && alreadyDone) {
      entry.completedTopicIds = entry.completedTopicIds.filter((id) => id !== topicId);
    }

    // Sync parent chapter completion if all topics in that chapter are completed
    const parentChapter =
      chapter ||
      resource.chapters.find((ch) =>
        (ch.topics || []).some((t) => t.topicId === topicId)
      );
    if (parentChapter) {
      const allChapterTopicsDone =
        parentChapter.topics.length > 0 &&
        parentChapter.topics.every((t) => entry.completedTopicIds.includes(t.topicId));
      if (allChapterTopicsDone) {
        if (!entry.completedChapterIds.includes(parentChapter.chapterId)) {
          entry.completedChapterIds.push(parentChapter.chapterId);
        }
      } else {
        entry.completedChapterIds = entry.completedChapterIds.filter(
          (id) => id !== parentChapter.chapterId
        );
      }
    }
  } else if (action === "complete_resource") {
    entry.completedChapterIds = resource.chapters.map((ch) => ch.chapterId);
    entry.completedTopicIds = resource.chapters.flatMap((ch) =>
      (ch.topics || []).map((t) => t.topicId)
    );
    entry.completed = true;
    entry.completedAt = new Date();
  } else if (action === "reset_resource") {
    entry.completedChapterIds = [];
    entry.completedTopicIds = [];
    entry.completed = false;
    entry.completedAt = null;
  }

  const allChaptersCompleted =
    resource.chapters.length > 0 &&
    resource.chapters.every((ch) => entry.completedChapterIds.includes(ch.chapterId));

  if (allChaptersCompleted) {
    entry.completed = true;
    entry.completedAt = entry.completedAt || new Date();
  } else if (action !== "complete_resource") {
    entry.completed = false;
    entry.completedAt = null;
  }

  entry.progressPercent = calculateResourceProgressPercent(resource, entry);
  await stateDoc.save();

  return {
    resourceSlug: resource.slug,
    started: true,
    completed: entry.completed,
    progressPercent: entry.progressPercent,
    lastVisitedChapterId: entry.lastVisitedChapterId,
    startedChapterIds: entry.startedChapterIds,
    completedChapterIds: entry.completedChapterIds,
    completedTopicIds: entry.completedTopicIds,
    completedChaptersCount: entry.completedChapterIds.length,
    totalChaptersCount: resource.chapters.length,
  };
}

export async function getUserBookmarks(userId, { resourceSlug = null } = {}) {
  const stateDoc = await getOrCreateLearningState(userId);
  let bookmarks = [...(stateDoc.bookmarks || [])];
  if (resourceSlug) {
    const resource = getResourceBySlugOrId(resourceSlug);
    const slug = resource ? resource.slug : resourceSlug;
    bookmarks = bookmarks.filter((b) => b.resourceSlug === slug);
  }
  return bookmarks.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function createOrToggleBookmark(
  userId,
  { resourceSlug, chapterId = null, topicId = null, targetType = "resource", title = "" }
) {
  const resource = getResourceBySlugOrId(resourceSlug);
  if (!resource) {
    const err = new Error("Resource not found");
    err.statusCode = 404;
    throw err;
  }

  const validTargetType = ["resource", "chapter", "topic"].includes(targetType)
    ? targetType
    : topicId
    ? "topic"
    : chapterId
    ? "chapter"
    : "resource";

  const stateDoc = await getOrCreateLearningState(userId);
  const existingIdx = stateDoc.bookmarks.findIndex(
    (b) =>
      b.resourceSlug === resource.slug &&
      (b.chapterId || null) === (chapterId || null) &&
      (b.topicId || null) === (topicId || null) &&
      b.targetType === validTargetType
  );

  if (existingIdx !== -1) {
    const removed = stateDoc.bookmarks[existingIdx];
    stateDoc.bookmarks.splice(existingIdx, 1);
    await stateDoc.save();
    return {
      bookmarked: false,
      removedBookmarkId: removed.bookmarkId,
      bookmarks: stateDoc.bookmarks,
    };
  }

  const chapter = chapterId ? getChapterById(resource, chapterId) : null;
  const resolvedTitle =
    String(title || "").trim() ||
    (validTargetType === "chapter" && chapter
      ? `${resource.title} — ${chapter.title}`
      : resource.title);

  const newBookmark = {
    bookmarkId: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    resourceSlug: resource.slug,
    chapterId: chapterId || null,
    topicId: topicId || null,
    targetType: validTargetType,
    title: resolvedTitle,
    createdAt: new Date(),
  };

  stateDoc.bookmarks.push(newBookmark);
  await stateDoc.save();

  return {
    bookmarked: true,
    bookmark: newBookmark,
    bookmarks: stateDoc.bookmarks,
  };
}

export async function deleteUserBookmark(userId, bookmarkId) {
  const stateDoc = await getOrCreateLearningState(userId);
  const initialLen = stateDoc.bookmarks.length;
  stateDoc.bookmarks = stateDoc.bookmarks.filter((b) => b.bookmarkId !== bookmarkId);
  if (stateDoc.bookmarks.length === initialLen) {
    const err = new Error("Bookmark not found");
    err.statusCode = 404;
    throw err;
  }
  await stateDoc.save();
  return { deleted: true, bookmarkId, bookmarks: stateDoc.bookmarks };
}

export async function getUserNotes(
  userId,
  { resourceSlug = null, chapterId = null } = {}
) {
  const stateDoc = await getOrCreateLearningState(userId);
  let notes = [...(stateDoc.notes || [])];
  if (resourceSlug) {
    const resource = getResourceBySlugOrId(resourceSlug);
    const slug = resource ? resource.slug : resourceSlug;
    notes = notes.filter((n) => n.resourceSlug === slug);
  }
  if (chapterId) {
    notes = notes.filter((n) => n.chapterId === chapterId);
  }
  return notes.sort(
    (a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt)
  );
}

export async function createUserNote(
  userId,
  {
    resourceSlug,
    chapterId = null,
    topicId = null,
    questionId = null,
    targetType = "chapter",
    title = "",
    content = "",
  }
) {
  const resource = getResourceBySlugOrId(resourceSlug);
  if (!resource) {
    const err = new Error("Resource not found");
    err.statusCode = 404;
    throw err;
  }

  const cleanContent = String(content || "").trim();
  if (!cleanContent) {
    const err = new Error("Note content cannot be empty");
    err.statusCode = 400;
    throw err;
  }

  const chapter = chapterId ? getChapterById(resource, chapterId) : null;
  const cleanTitle =
    String(title || "").trim() ||
    (chapter ? `Note on ${chapter.title}` : `Note on ${resource.title}`);

  const validTargetType = ["topic", "chapter", "question", "concept"].includes(
    targetType
  )
    ? targetType
    : "chapter";

  const stateDoc = await getOrCreateLearningState(userId);
  const newNote = {
    noteId: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    resourceSlug: resource.slug,
    chapterId: chapterId || null,
    topicId: topicId || null,
    questionId: questionId || null,
    targetType: validTargetType,
    title: cleanTitle.slice(0, 200),
    content: cleanContent.slice(0, 8000),
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  stateDoc.notes.push(newNote);
  await stateDoc.save();
  return newNote;
}

export async function updateUserNote(userId, noteId, { title, content }) {
  const stateDoc = await getOrCreateLearningState(userId);
  const note = stateDoc.notes.find((n) => n.noteId === noteId);
  if (!note) {
    const err = new Error("Note not found");
    err.statusCode = 404;
    throw err;
  }

  if (content !== undefined) {
    const cleanContent = String(content || "").trim();
    if (!cleanContent) {
      const err = new Error("Note content cannot be empty");
      err.statusCode = 400;
      throw err;
    }
    note.content = cleanContent.slice(0, 8000);
  }
  if (title !== undefined && String(title).trim()) {
    note.title = String(title).trim().slice(0, 200);
  }
  note.updatedAt = new Date();
  await stateDoc.save();
  return note;
}

export async function deleteUserNote(userId, noteId) {
  const stateDoc = await getOrCreateLearningState(userId);
  const initialLen = stateDoc.notes.length;
  stateDoc.notes = stateDoc.notes.filter((n) => n.noteId !== noteId);
  if (stateDoc.notes.length === initialLen) {
    const err = new Error("Note not found");
    err.statusCode = 404;
    throw err;
  }
  await stateDoc.save();
  return { deleted: true, noteId };
}

export async function getResourceQuizPayload(userId, quizId) {
  const match = getQuizById(quizId);
  if (!match) {
    const err = new Error("Quiz not found");
    err.statusCode = 404;
    throw err;
  }

  const stateDoc = await getOrCreateLearningState(userId);
  const attempts = (stateDoc.quizAttempts || [])
    .filter((a) => a.quizId === match.quiz.quizId)
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt));

  return {
    quizId: match.quiz.quizId,
    title: match.quiz.title,
    resourceSlug: match.resource.slug,
    resourceTitle: match.resource.title,
    chapterId: match.chapter.chapterId,
    chapterTitle: match.chapter.title,
    questions: match.quiz.questions.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      topic: q.topic,
    })),
    previousAttempts: attempts,
    bestScore:
      attempts.length > 0 ? Math.max(...attempts.map((a) => a.score)) : null,
  };
}

export async function submitResourceQuizAttempt(userId, quizId, { answers = {} } = {}) {
  const match = getQuizById(quizId);
  if (!match) {
    const err = new Error("Quiz not found");
    err.statusCode = 404;
    throw err;
  }

  const { resource, chapter, quiz } = match;
  const stateDoc = await getOrCreateLearningState(userId);
  const previousAttempts = (stateDoc.quizAttempts || []).filter(
    (a) => a.quizId === quiz.quizId
  );
  const previousLastScore =
    previousAttempts.length > 0
      ? previousAttempts[previousAttempts.length - 1].score
      : null;

  let correctCount = 0;
  const weakTopicsSet = new Set();
  const gradedQuestions = quiz.questions.map((q, idx) => {
    const rawSubmitted =
      answers && typeof answers === "object" && !Array.isArray(answers)
        ? answers[q.id] ?? answers[idx]
        : Array.isArray(answers)
        ? answers[idx]
        : undefined;

    const selectedIndex =
      rawSubmitted !== undefined && rawSubmitted !== null ? Number(rawSubmitted) : -1;
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) {
      correctCount += 1;
    } else {
      weakTopicsSet.add(q.topic || chapter.title);
    }

    return {
      questionId: q.id,
      prompt: q.prompt,
      topic: q.topic || chapter.title,
      options: q.options,
      selectedIndex,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation,
    };
  });

  const totalQuestions = quiz.questions.length;
  const score =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const weakTopics = Array.from(weakTopicsSet);
  const improvementDelta =
    previousLastScore !== null ? score - previousLastScore : null;

  const attemptRecord = {
    attemptId: `qa-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    quizId: quiz.quizId,
    resourceSlug: resource.slug,
    chapterId: chapter.chapterId,
    score,
    totalQuestions,
    correctCount,
    weakTopics,
    answers: gradedQuestions.map((g) => ({
      questionId: g.questionId,
      selectedIndex: g.selectedIndex,
      correctIndex: g.correctIndex,
      isCorrect: g.isCorrect,
    })),
    submittedAt: new Date(),
  };

  stateDoc.quizAttempts.push(attemptRecord);
  await stateDoc.save();

  return {
    attemptId: attemptRecord.attemptId,
    quizId: quiz.quizId,
    title: quiz.title,
    resourceSlug: resource.slug,
    chapterId: chapter.chapterId,
    score,
    correctCount,
    totalQuestions,
    weakTopics,
    improvementDelta,
    previousScore: previousLastScore,
    results: gradedQuestions,
    submittedAt: attemptRecord.submittedAt,
  };
}

function buildDeterministicTutorAnswer(resource, chapter, questionText) {
  const qLower = String(questionText || "").toLowerCase();
  const primaryTopic = chapter.topics[0] || {};
  const allTopicsSummary = chapter.topics
    .map(
      (t, idx) =>
        `${idx + 1}. **${t.title}**: ${t.definition || t.intuition}${
          t.timeComplexity ? ` (Time: ${t.timeComplexity}, Space: ${t.spaceComplexity})` : ""
        }`
    )
    .join("\n");

  if (qLower.includes("simple") || qLower.includes("simply") || qLower.includes("intuition")) {
    return [
      `### Simple Intuition — ${chapter.title}`,
      `**Core Idea:** ${primaryTopic.intuition || chapter.summary}`,
      `**What it means in practice:** ${primaryTopic.definition || chapter.summary}`,
      `**Key Takeaway:** ${(chapter.revisionSummary || [])[0] || chapter.summary}`,
      primaryTopic.commonMistakes?.[0]
        ? `**Watch out for this common mistake:** ${primaryTopic.commonMistakes[0]}`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  if (qLower.includes("example") || qLower.includes("code")) {
    return [
      `### Worked Example — ${primaryTopic.title || chapter.title}`,
      `${primaryTopic.explanation || chapter.summary}`,
      primaryTopic.codeExample
        ? `\`\`\`${primaryTopic.codeLanguage || "java"}\n${primaryTopic.codeExample}\n\`\`\``
        : "",
      primaryTopic.timeComplexity
        ? `**Complexity:** Time \`${primaryTopic.timeComplexity}\` · Space \`${primaryTopic.spaceComplexity}\``
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  if (qLower.includes("complexity") || qLower.includes("big o")) {
    const complexityLines = chapter.topics.map(
      (t) =>
        `- **${t.title}**: Time \`${t.timeComplexity || "Optimal for input constraints"}\` | Space \`${
          t.spaceComplexity || "O(1) to O(n) auxiliary"
        }\``
    );
    return [
      `### Time & Space Complexity Breakdown — ${chapter.title}`,
      complexityLines.join("\n"),
      `**Why it matters in interviews:** ${primaryTopic.intuition || chapter.summary}`,
    ].join("\n\n");
  }

  if (qLower.includes("quiz") || qLower.includes("test me")) {
    const q = chapter.quiz?.questions?.[0];
    if (q) {
      return [
        `### Quick Self-Check Question (${chapter.title})`,
        `**Question:** ${q.prompt}`,
        q.options.map((opt, i) => `${String.fromCharCode(65 + i)}. ${opt}`).join("\n"),
        `**Answer & Explanation:** Option **${String.fromCharCode(65 + q.correctIndex)}** — ${
          q.explanation
        }`,
      ].join("\n\n");
    }
  }

  if (qLower.includes("follow-up") || qLower.includes("interview question")) {
    const qaList = chapter.topics
      .flatMap((t) => t.interviewQuestions || [])
      .slice(0, 3)
      .map((qa, i) => `**Q${i + 1}: ${qa.question}**\n*Model Answer:* ${qa.answer}`)
      .join("\n\n");
    return [
      `### High-Signal Interview Follow-Up Questions — ${chapter.title}`,
      qaList || `**Q1:** Explain the core trade-offs in ${chapter.title}.\n*Model Answer:* ${chapter.summary}`,
    ].join("\n\n");
  }

  // Match specific topic inside chapter if user asked about a specific concept
  const matchedTopic =
    chapter.topics.find((t) =>
      t.title
        .toLowerCase()
        .split(/\W+/)
        .some((word) => word.length > 3 && qLower.includes(word))
    ) || primaryTopic;

  return [
    `### ${matchedTopic.title || chapter.title} (${resource.title})`,
    `**Definition & Context:** ${matchedTopic.definition || chapter.summary}`,
    `**Core Intuition:** ${matchedTopic.intuition || chapter.summary}`,
    `**Technical Walkthrough:**\n${matchedTopic.explanation || allTopicsSummary}`,
    matchedTopic.timeComplexity
      ? `**Complexity Profile:** Time \`${matchedTopic.timeComplexity}\` | Space \`${matchedTopic.spaceComplexity}\``
      : "",
    matchedTopic.commonMistakes?.[0]
      ? `**Common Interview Pitfall:** ${matchedTopic.commonMistakes[0]}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function askAIResourceTutor(
  userId,
  { resourceSlug, chapterId = null, question = "", provider = null, model = null }
) {
  const cleanQuestion = String(question || "").trim();
  if (!cleanQuestion) {
    const err = new Error("Please provide a question for the AI Resource Tutor.");
    err.statusCode = 400;
    throw err;
  }
  if (cleanQuestion.length > 1000) {
    const err = new Error("Question is too long (maximum 1000 characters).");
    err.statusCode = 400;
    throw err;
  }

  if (!checkTutorRateLimit(userId)) {
    const err = new Error(
      "AI Tutor rate limit reached. Please wait a minute before sending more questions."
    );
    err.statusCode = 429;
    throw err;
  }

  const resource = getResourceBySlugOrId(resourceSlug) || ALL_RESOURCES[0];
  const chapter = getChapterById(resource, chapterId) || resource.chapters[0];

  let answer = null;
  let usedSource = "chapter_tutor_deterministic";
  let usedProvider = "deterministic";
  let usedModel = "chapter-grounded";

  const configuredProviders = getProviderConfigStatus().filter((p) => p.isConfigured);
  const chosenProvider =
    (provider && configuredProviders.find((p) => p.id === provider)) ||
    configuredProviders[0] ||
    null;

  if (chosenProvider) {
    try {
      const chapterContext = chapter.topics
        .slice(0, 5)
        .map(
          (t) =>
            `Topic: ${t.title}\nDefinition: ${t.definition}\nIntuition: ${t.intuition}\nComplexity: Time ${
              t.timeComplexity || "N/A"
            }, Space ${t.spaceComplexity || "N/A"}\nMistakes: ${(t.commonMistakes || []).join("; ")}`
        )
        .join("\n\n");

      const systemPrompt = `You are the Prepzo AI Resource Tutor helping a software engineering candidate study "${resource.title}" — specifically "${chapter.title}".
Stay strictly grounded in the chapter topics below. Be concise, technical, and structured in Markdown. Include Java or relevant code examples and time/space complexity when helpful.

Chapter Summary: ${chapter.summary}
${chapterContext}`;

      const aiRes = await generateAIResponse({
        provider: chosenProvider.id,
        model: model || chosenProvider.defaultModel,
        systemPrompt,
        messages: [{ role: "user", content: cleanQuestion }],
      });

      if (aiRes?.content && String(aiRes.content).trim().length > 20) {
        answer = String(aiRes.content).trim();
        usedSource = "ai_provider";
        usedProvider = aiRes.provider || provider || "configured";
        usedModel = aiRes.model || model || "default";
      }
    } catch (_err) {
      // Fall back cleanly to deterministic chapter-grounded tutor response
    }
  }

  if (!answer) {
    answer = buildDeterministicTutorAnswer(resource, chapter, cleanQuestion);
  }

  const stateDoc = await getOrCreateLearningState(userId);
  const historyItem = {
    resourceSlug: resource.slug,
    chapterId: chapter.chapterId,
    question: cleanQuestion,
    answer,
    source: usedSource,
    provider: usedProvider,
    model: usedModel,
    createdAt: new Date(),
  };

  stateDoc.tutorHistory.push(historyItem);
  if (stateDoc.tutorHistory.length > 40) {
    stateDoc.tutorHistory = stateDoc.tutorHistory.slice(-40);
  }
  await stateDoc.save();

  return historyItem;
}

export async function evaluateResourceQuestionAnswer(
  userId,
  { resourceSlug, questionId, answerText = "" }
) {
  const resource = getResourceBySlugOrId(resourceSlug);
  if (!resource) {
    const err = new Error("Resource not found");
    err.statusCode = 404;
    throw err;
  }

  const qItem = (resource.questionBank || []).find(
    (q) => q.questionId === questionId || q.id === questionId
  );
  if (!qItem) {
    const err = new Error("Question not found in resource question bank");
    err.statusCode = 404;
    throw err;
  }

  const cleanAnswer = String(answerText || "").trim();
  if (!cleanAnswer || cleanAnswer.length < 10) {
    const err = new Error(
      "Please write a meaningful answer (at least 10 characters) to evaluate."
    );
    err.statusCode = 400;
    throw err;
  }

  const lowerAnswer = cleanAnswer.toLowerCase();
  const expectedConcepts = qItem.expectedConcepts || [];
  const matchedConcepts = [];
  const missingConcepts = [];

  for (const concept of expectedConcepts) {
    const tokens = String(concept)
      .toLowerCase()
      .split(/[\s/()-]+/)
      .filter((t) => t.length >= 2);
    const hit = tokens.some((tok) => lowerAnswer.includes(tok));
    if (hit) {
      matchedConcepts.push(concept);
    } else {
      missingConcepts.push(concept);
    }
  }

  const wordCount = cleanAnswer.split(/\s+/).filter(Boolean).length;
  const conceptRatio =
    expectedConcepts.length > 0 ? matchedConcepts.length / expectedConcepts.length : 0.7;
  const depthFactor = Math.min(1, wordCount / 35);
  const score = Math.min(
    100,
    Math.max(15, Math.round(conceptRatio * 70 + depthFactor * 30))
  );

  return {
    questionId: qItem.questionId,
    question: qItem.question,
    difficulty: qItem.difficulty,
    topic: qItem.topic,
    score,
    matchedConcepts,
    missingConcepts,
    feedback:
      missingConcepts.length === 0
        ? "Strong technical answer! You covered all key interview concepts clearly."
        : `Good effort (${matchedConcepts.length}/${expectedConcepts.length} core concepts mentioned). Strengthen your response by explicitly discussing: ${missingConcepts.join(
            ", "
          )}.`,
    sampleAnswer: qItem.sampleAnswer,
    followUpQuestions: qItem.followUpQuestions || [],
  };
}
