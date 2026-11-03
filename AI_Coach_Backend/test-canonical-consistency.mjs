/**
 * Prepzo AI Interview Coach — Canonical Cross-Service Data Consistency & Reconciliation Regression Suite
 * Run: node test-canonical-consistency.mjs
 * Verifies all 15 scenarios in Section 11 across Dashboard, Mock History, Achievements, and AI Insights.
 */

import process from "node:process";
import mongoose from "mongoose";

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    failed++;
  }
}

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

// ===========================================================================
// Import models, canonical service, and all feature services/controllers
// ===========================================================================
const Interview = (await import("./src/models/Interview.js")).default;
const Achievement = (await import("./src/models/Achievement.js")).default;
const AIInsightState = (await import("./src/models/AIInsightState.js")).default;
const User = (await import("./src/models/User.js")).default;

const {
  normalizeUserId,
  isOwnedByUser,
  normalizeSessionStatus,
  isCompletedSession,
  analyzeSessionEvaluationState,
  getCanonicalCompletedInterviews,
} = await import("./src/services/canonicalInterview.service.js");

const { syncAndGetUserAchievements } = await import(
  "./src/services/achievement.service.js"
);
const {
  buildCompleteAIInsights,
  getEvidenceReferenceDetail,
} = await import("./src/services/aiInsights.service.js");
const { getDashboardSummary } = await import(
  "./src/controllers/dashboard.controller.js"
);
const { getInterviews } = await import(
  "./src/controllers/interview.controller.js"
);

// ===========================================================================
// Set up in-memory mock DB layer simulating exact MongoDB filter semantics
// ===========================================================================
let mockInterviews = [];
let mockAchievementRecords = [];
let mockUsers = new Map();
let mockInsightStates = new Map();

function matchesMongoFilter(doc, filter = {}) {
  if (filter._id && String(doc._id) !== String(filter._id)) return false;
  if (filter.userId && String(doc.userId) !== String(filter.userId)) {
    return false;
  }
  if (typeof filter.status === "string") {
    if (doc.status !== filter.status) return false;
  } else if (filter.status && Array.isArray(filter.status.$nin)) {
    if (filter.status.$nin.includes(doc.status)) return false;
  }
  if (Array.isArray(filter.$or)) {
    const anyMatch = filter.$or.some((clause) => {
      if (clause.completedAt) {
        return doc.completedAt !== undefined && doc.completedAt !== null;
      }
      if (clause.status?.$in) {
        return clause.status.$in.includes(doc.status);
      }
      return false;
    });
    if (!anyMatch) return false;
  } else if (filter.completedAt) {
    if (!doc.completedAt) return false;
  }
  return true;
}

Interview.find = (filter = {}) => {
  let results = mockInterviews.filter((doc) => matchesMongoFilter(doc, filter));
  return {
    select() {
      return this;
    },
    sort(sortSpec = {}) {
      if (sortSpec.completedAt === 1) {
        results = [...results].sort(
          (a, b) => new Date(a.completedAt || 0) - new Date(b.completedAt || 0)
        );
      } else if (sortSpec.completedAt === -1) {
        results = [...results].sort(
          (a, b) => new Date(b.completedAt || 0) - new Date(a.completedAt || 0)
        );
      }
      return this;
    },
    lean: async () => results.map((r) => ({ ...r })),
  };
};

Interview.findOne = (filter = {}) => {
  const found = mockInterviews.find((doc) => matchesMongoFilter(doc, filter));
  return {
    lean: async () => (found ? { ...found } : null),
  };
};

Achievement.find = (filter = {}) => {
  const userIdStr = filter.userId ? String(filter.userId) : null;
  const matches = mockAchievementRecords.filter((rec) => {
    if (userIdStr && String(rec.userId) !== userIdStr) return false;
    return true;
  });
  return {
    lean: async () => matches.map((m) => ({ ...m })),
  };
};

Achievement.findOneAndUpdate = async (filter, update, options = {}) => {
  const userIdStr = String(filter.userId);
  const achId = String(filter.achievementId);

  let existing = mockAchievementRecords.find(
    (r) => String(r.userId) === userIdStr && r.achievementId === achId
  );

  if (!existing && options.upsert) {
    existing = {
      _id: new mongoose.Types.ObjectId().toString(),
      ...(update.$setOnInsert || {}),
      ...(update.$set || {}),
    };
    mockAchievementRecords.push(existing);
  } else if (existing && update.$set) {
    Object.assign(existing, update.$set);
  }

  return existing ? { ...existing } : null;
};

User.findById = (id) => {
  const found = mockUsers.get(String(id)) || null;
  return {
    select() {
      return this;
    },
    lean: async () => (found ? { ...found } : null),
  };
};

AIInsightState.findOne = async ({ userId }) => {
  const key = String(userId);
  return mockInsightStates.get(key) || null;
};

AIInsightState.create = async (doc) => {
  const key = String(doc.userId);
  const stateObj = {
    ...doc,
    actionPlan: doc.actionPlan || [],
    mentorHistory: doc.mentorHistory || [],
    cachedAiInterpretation: doc.cachedAiInterpretation || { status: "idle" },
    async save() {
      mockInsightStates.set(key, this);
      return this;
    },
  };
  mockInsightStates.set(key, stateObj);
  return stateObj;
};

// Helper to verify cross-service consistency for a user
async function getAllFourServiceCounts(userId) {
  const dashRes = createMockRes();
  await getDashboardSummary({ user: { userId }, query: {} }, dashRes, (err) => {
    throw err;
  });

  const histRes = createMockRes();
  await getInterviews({ user: { userId }, query: {} }, histRes, (err) => {
    throw err;
  });

  const ach = await syncAndGetUserAchievements(userId);
  const insights = await buildCompleteAIInsights(userId);

  return {
    dashboardCount: dashRes.body.stats.interviewsDone,
    mockHistoryCount: histRes.body.stats.total,
    achievementsMocksCount: ach.journeyProgress.totalCompletedMocks,
    aiInsightsMocksCount: insights.summaryCards.mocksAnalyzed.count,
    ach,
    insights,
  };
}

// ===========================================================================
// 1. User with 0 completed interviews
// ===========================================================================
console.log("\n[1] User with 0 completed interviews");
const user0Id = new mongoose.Types.ObjectId().toString();
mockUsers.set(user0Id, {
  _id: user0Id,
  name: "Zero User",
  email: "zero@prepzo.ai",
  createdAt: new Date("2026-10-01T00:00:00Z"),
});

{
  const counts = await getAllFourServiceCounts(user0Id);
  assert(
    counts.dashboardCount === 0 &&
      counts.mockHistoryCount === 0 &&
      counts.achievementsMocksCount === 0 &&
      counts.aiInsightsMocksCount === 0,
    "Dashboard (0), Mock History (0), Achievements (0), and AI Insights (0) all agree for 0-interview user"
  );
  assert(
    counts.ach.journeyProgress.unlockedCount === 0,
    "0 achievements unlocked for 0-interview user"
  );
  assert(
    counts.insights.readiness.score === null &&
      counts.insights.summaryCards.readinessIndex.displayValue === "N/A",
    "Readiness Index is N/A (null) for 0-interview user"
  );
}

// ===========================================================================
// 2. User with 1 completed interview
// ===========================================================================
console.log("\n[2] User with 1 completed interview");
const user1Id = new mongoose.Types.ObjectId().toString();
mockUsers.set(user1Id, {
  _id: user1Id,
  name: "One Interview User",
  email: "one@prepzo.ai",
  createdAt: new Date("2026-10-01T00:00:00Z"),
});

mockInterviews.push({
  _id: new mongoose.Types.ObjectId(),
  userId: new mongoose.Types.ObjectId(user1Id),
  title: "DSA Mock 1",
  track: "DSA",
  role: "Software",
  status: "completed",
  score: 74,
  durationMinutes: 30,
  completedAt: new Date("2026-10-20T10:00:00Z"),
  questions: [
    {
      questionText: "Implement binary search on a rotated array.",
      answerText: "Find pivot and compare target with sorted half.",
      expectedConcepts: ["Binary Search", "Arrays"],
      score: 74,
      feedback: "Good approach, watch boundary conditions.",
    },
  ],
});

{
  const counts = await getAllFourServiceCounts(user1Id);
  assert(
    counts.dashboardCount === 1 &&
      counts.mockHistoryCount === 1 &&
      counts.achievementsMocksCount === 1 &&
      counts.aiInsightsMocksCount === 1,
    "Dashboard (1), Mock History (1), Achievements (1), and AI Insights (1) all agree for 1-interview user"
  );
  const firstMock = counts.ach.achievements.find(
    (a) => a.achievementId === "first_mock"
  );
  const fiveMocks = counts.ach.achievements.find(
    (a) => a.achievementId === "five_mocks"
  );
  assert(
    firstMock.unlocked === true &&
      firstMock.progress.progressText === "1 / 1 completed",
    "First Mock is unlocked (1 / 1 completed)"
  );
  assert(
    fiveMocks.unlocked === false &&
      fiveMocks.progress.progressText === "1 / 5 completed",
    "5 Mocks progress is 1 / 5 completed"
  );
}

// ===========================================================================
// 3, 6, 7, 10, 11, 12, 13. User with 2 completed interviews (including legacy status: undefined & ObjectId/string userId)
// ===========================================================================
console.log(
  "\n[3, 6, 7, 10, 11, 12, 13] User with 2 completed interviews (legacy status: undefined + status variants + ObjectId/string userId)"
);
const user2Id = new mongoose.Types.ObjectId().toString();
mockUsers.set(user2Id, {
  _id: user2Id,
  name: "Two Interviews User",
  email: "two@prepzo.ai",
  createdAt: new Date("2026-10-01T00:00:00Z"),
});

const legacySession1Id = new mongoose.Types.ObjectId();
const legacySession2Id = new mongoose.Types.ObjectId();
const firstQualifyingDate = new Date("2026-10-29T13:14:28.706Z");
const secondQualifyingDate = new Date("2026-10-29T14:58:44.416Z");

// Session 1: Legacy document where `status` is undefined (`hasStatusField: false`) and `userId` is ObjectId
mockInterviews.push({
  _id: legacySession1Id,
  userId: new mongoose.Types.ObjectId(user2Id),
  title: "Software Assessment Mock",
  track: "Software",
  role: "Software",
  // status intentionally omitted (undefined) just like legacy MongoDB documents!
  score: 68,
  durationMinutes: 25,
  completedAt: firstQualifyingDate,
  questions: [
    {
      questionText: "Tell me about a time you had to debug a tricky production issue.",
      answerText: "Used logs and metrics to isolate a race condition.",
      expectedConcepts: ["Root Cause Analysis", "Telemetry & Logs"],
      score: 68,
      feedback: "Good root cause steps, expand on mitigation.",
    },
    {
      questionText: "Design a rate limiter.",
      answerText: "No response submitted",
      expectedConcepts: ["Rate Limiting"],
      score: 20,
      feedback: "Question was skipped or no answer provided.",
    },
  ],
  evaluation: {
    overallScore: 68,
    improvements: ["Expand on incident mitigation steps"],
  },
});

// Session 2: Document where `status` is uppercase "COMPLETED" and `userId` is string
mockInterviews.push({
  _id: legacySession2Id,
  userId: user2Id, // string userId
  title: "Backend Architecture Mock",
  track: "Backend",
  role: "Backend",
  status: "COMPLETED",
  score: 82,
  durationMinutes: 35,
  completedAt: secondQualifyingDate,
  questions: [
    {
      questionText: "Explain database indexing and B-Trees.",
      answerText: "B-Trees keep keys sorted for O(log n) lookups and range scans.",
      expectedConcepts: ["DBMS", "Indexing"],
      score: 82,
      feedback: "Clear explanation of B-Tree properties.",
    },
  ],
  evaluation: {
    overallScore: 82,
    strengths: ["Strong DBMS indexing fundamentals"],
  },
});

{
  // Verify status normalization for "completed", "COMPLETED", "done", "finished", and undefined with completedAt
  assert(
    isCompletedSession({ status: undefined, completedAt: firstQualifyingDate }) === true &&
      isCompletedSession({ status: "completed", completedAt: firstQualifyingDate }) === true &&
      isCompletedSession({ status: "COMPLETED", completedAt: firstQualifyingDate }) === true &&
      isCompletedSession({ status: "done", completedAt: firstQualifyingDate }) === true &&
      isCompletedSession({ status: "finished", completedAt: firstQualifyingDate }) === true,
    "Status normalization recognizes 'completed', 'COMPLETED', 'done', 'finished', and legacy undefined with completedAt"
  );

  // Verify userId ownership normalization across ObjectId and string
  assert(
    isOwnedByUser({ userId: new mongoose.Types.ObjectId(user2Id) }, user2Id) === true &&
      isOwnedByUser({ userId: user2Id }, new mongoose.Types.ObjectId(user2Id)) === true,
    "Ownership helper matches both ObjectId and string representations of userId"
  );

  const counts = await getAllFourServiceCounts(user2Id);
  assert(
    counts.dashboardCount === 2 &&
      counts.mockHistoryCount === 2 &&
      counts.achievementsMocksCount === 2 &&
      counts.aiInsightsMocksCount === 2,
    `All 4 services recognize exactly 2 completed interviews (Dashboard=${counts.dashboardCount}, MockHistory=${counts.mockHistoryCount}, Achievements=${counts.achievementsMocksCount}, AIInsights=${counts.aiInsightsMocksCount})`
  );

  const firstMock = counts.ach.achievements.find(
    (a) => a.achievementId === "first_mock"
  );
  const fiveMocks = counts.ach.achievements.find(
    (a) => a.achievementId === "five_mocks"
  );
  const tenMocks = counts.ach.achievements.find(
    (a) => a.achievementId === "ten_mocks"
  );

  assert(
    firstMock.unlocked === true &&
      firstMock.unlockedAt === firstQualifyingDate.toISOString(),
    "First Mock is unlocked and preserves the original first qualifying interview's completedAt timestamp"
  );
  assert(
    fiveMocks.unlocked === false &&
      fiveMocks.progress.current === 2 &&
      fiveMocks.progress.target === 5 &&
      fiveMocks.progress.progressText === "2 / 5 completed",
    "5 Mocks progress is 2 / 5 completed for 2 completed interviews"
  );
  assert(
    tenMocks.unlocked === false &&
      tenMocks.progress.current === 2 &&
      tenMocks.progress.target === 10 &&
      tenMocks.progress.progressText === "2 / 10 completed",
    "10 Mocks progress is 2 / 10 completed for 2 completed interviews"
  );
  assert(
    counts.ach.recentMilestones.some((m) => m.achievementId === "first_mock"),
    "Recent Milestones contains the First Mock unlock event"
  );
  assert(
    counts.insights.summaryCards.mocksAnalyzed.count === 2 &&
      counts.insights.summaryCards.mocksAnalyzed.evaluatedQuestionsCount === 2,
    "AI Insights Mocks Analyzed is 2 and excludes the skipped placeholder question from evaluatedQuestionsCount (2 evaluated Qs)"
  );
  assert(
    typeof counts.insights.readiness.score === "number" &&
      counts.insights.readiness.score > 0,
    `AI Insights Readiness Index is calculated from saved evaluations (${counts.insights.readiness.score}%)`
  );

  // Verify evidence link works for legacy interview where status was undefined
  const evidenceDetail = await getEvidenceReferenceDetail(
    user2Id,
    `${legacySession1Id}:q1`
  );
  assert(
    evidenceDetail.sessionId === String(legacySession1Id) &&
      evidenceDetail.score === 68,
    "Evidence resolver works for legacy completed interview with undefined status"
  );
}

// ===========================================================================
// 4 & 5. User with 5 completed interviews + 2 incomplete/in_progress interviews
// ===========================================================================
console.log(
  "\n[4 & 5] User with 5 completed interviews and 2 incomplete/in-progress interviews"
);
const user5Id = new mongoose.Types.ObjectId().toString();
mockUsers.set(user5Id, {
  _id: user5Id,
  name: "Five Interviews User",
  email: "five@prepzo.ai",
  createdAt: new Date("2026-10-01T00:00:00Z"),
});

for (let i = 1; i <= 5; i++) {
  mockInterviews.push({
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(user5Id),
    title: `Software Mock #${i}`,
    track: "Software",
    role: "Software",
    status: i % 2 === 0 ? "completed" : undefined, // mix of explicit and legacy completed
    score: 70 + i * 2,
    durationMinutes: 30,
    completedAt: new Date(Date.UTC(2026, 9, 10 + i, 12, 0, 0)),
    questions: [
      {
        questionText: `Question ${i}`,
        answerText: `Detailed answer for question ${i}`,
        expectedConcepts: ["Algorithms"],
        score: 70 + i * 2,
      },
    ],
  });
}

// Add incomplete and in_progress interviews that MUST be excluded
mockInterviews.push(
  {
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(user5Id),
    title: "Abandoned Session",
    status: "in_progress",
    score: 99,
    completedAt: null,
  },
  {
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(user5Id),
    title: "Incomplete Session",
    status: "incomplete",
    score: 95,
    completedAt: new Date("2026-10-25T12:00:00Z"),
  }
);

{
  const counts = await getAllFourServiceCounts(user5Id);
  assert(
    counts.dashboardCount === 5 &&
      counts.mockHistoryCount === 5 &&
      counts.achievementsMocksCount === 5 &&
      counts.aiInsightsMocksCount === 5,
    "All 4 services count exactly 5 completed interviews and exclude in_progress/incomplete sessions"
  );
  const fiveMocks = counts.ach.achievements.find(
    (a) => a.achievementId === "five_mocks"
  );
  const tenMocks = counts.ach.achievements.find(
    (a) => a.achievementId === "ten_mocks"
  );
  assert(
    fiveMocks.unlocked === true &&
      fiveMocks.progress.progressText === "5 / 5 completed",
    "5 Mocks achievement is unlocked at 5 completed interviews"
  );
  assert(
    tenMocks.unlocked === false &&
      tenMocks.progress.progressText === "5 / 10 completed",
    "10 Mocks progress is 5 / 10 completed"
  );
}

// ===========================================================================
// 8. User with completed interviews but missing question evaluations
// ===========================================================================
console.log(
  "\n[8] User with completed interviews but missing question evaluations (partial-data state)"
);
const userNoEvalId = new mongoose.Types.ObjectId().toString();
mockUsers.set(userNoEvalId, {
  _id: userNoEvalId,
  name: "Unevaluated Mocks User",
  email: "noeval@prepzo.ai",
  createdAt: new Date("2026-10-01T00:00:00Z"),
});

mockInterviews.push(
  {
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(userNoEvalId),
    title: "Completed Mock Without Question Evals 1",
    track: "Software",
    role: "Software",
    status: "completed",
    score: null,
    rating: "Pending",
    durationMinutes: 20,
    completedAt: new Date("2026-10-28T10:00:00Z"),
    questions: [
      {
        questionText: "Q1",
        answerText: "No response submitted",
        score: 20,
        feedback: "Question was skipped or no answer provided.",
      },
    ],
  },
  {
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(userNoEvalId),
    title: "Completed Mock Without Question Evals 2",
    track: "Software",
    role: "Software",
    status: "completed",
    score: null,
    rating: "Pending",
    durationMinutes: 25,
    completedAt: new Date("2026-10-29T10:00:00Z"),
    questions: [],
  }
);

{
  const stateAnalysis = analyzeSessionEvaluationState(
    mockInterviews[mockInterviews.length - 1]
  );
  assert(
    stateAnalysis.isCompleted === true &&
      stateAnalysis.hasAnswerEvaluations === false &&
      stateAnalysis.isIncludedInInsights === true,
    "analyzeSessionEvaluationState separates interview completion from answer evaluation availability"
  );

  const counts = await getAllFourServiceCounts(userNoEvalId);
  assert(
    counts.dashboardCount === 2 &&
      counts.mockHistoryCount === 2 &&
      counts.achievementsMocksCount === 2 &&
      counts.aiInsightsMocksCount === 2,
    "Completed interviews without question evaluations are still counted in Dashboard (2), Mock History (2), Achievements (2), and AI Insights Mocks Analyzed (2)"
  );
  const firstMock = counts.ach.achievements.find(
    (a) => a.achievementId === "first_mock"
  );
  assert(
    firstMock.unlocked === true,
    "First Mock is unlocked even if question-level AI evaluation is missing"
  );
  assert(
    counts.insights.readiness.score === null &&
      counts.insights.readiness.status === "insufficient_evaluation_data" &&
      counts.insights.readiness.interviewsAnalyzed === 2,
    "Readiness Index is NOT fabricated (score === null, status === 'insufficient_evaluation_data', interviewsAnalyzed === 2)"
  );
}

// ===========================================================================
// 14. Stale insight cache invalidation after interview completion
// ===========================================================================
console.log("\n[14] Stale insight cache invalidation after interview completion");
{
  // Seed a stale cached interpretation on user1Id
  const stateBefore = await AIInsightState.findOne({ userId: user1Id });
  stateBefore.cachedAiInterpretation = {
    dataHash: "stale-old-hash",
    status: "ready",
    readinessNarrative: "Stale narrative from old interview state",
  };
  await stateBefore.save();

  // Add a second completed interview for user1Id
  mockInterviews.push({
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(user1Id),
    title: "DSA Mock 2",
    track: "DSA",
    role: "Software",
    status: "completed",
    score: 86,
    durationMinutes: 35,
    completedAt: new Date("2026-10-25T10:00:00Z"),
    questions: [
      {
        questionText: "Implement LRU Cache.",
        answerText: "Use hash map + doubly linked list for O(1) get and put.",
        expectedConcepts: ["Hash Map", "Linked List"],
        score: 86,
        feedback: "Optimal O(1) design.",
      },
    ],
  });

  const updatedInsights = await buildCompleteAIInsights(user1Id);
  const stateAfter = await AIInsightState.findOne({ userId: user1Id });
  assert(
    updatedInsights.summaryCards.mocksAnalyzed.count === 2 &&
      stateAfter.cachedAiInterpretation.status === "idle" &&
      updatedInsights.readiness.narrative.readinessNarrative !==
        "Stale narrative from old interview state",
    "Stale cached AI interpretation is automatically invalidated when new completed interview data exists"
  );
}

// ===========================================================================
// 15. Strict user isolation across multiple users
// ===========================================================================
console.log("\n[15] Strict user isolation across multiple users");
{
  const user0Canonical = await getCanonicalCompletedInterviews(user0Id);
  const user2Canonical = await getCanonicalCompletedInterviews(user2Id);
  const user5Canonical = await getCanonicalCompletedInterviews(user5Id);

  assert(
    user0Canonical.length === 0 &&
      user2Canonical.every((i) => String(i.userId) === user2Id) &&
      user5Canonical.every((i) => String(i.userId) === user5Id),
    "Canonical interview service strictly isolates records per authenticated userId"
  );
}

console.log(`\n${"=".repeat(50)}`);
console.log(`Canonical Consistency Test Results: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.error("Some tests FAILED.");
  process.exit(1);
} else {
  console.log("All Canonical Consistency tests PASSED ✓");
  process.exit(0);
}
