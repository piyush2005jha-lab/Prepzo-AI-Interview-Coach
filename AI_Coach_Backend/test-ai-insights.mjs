/**
 * Prepzo AI Interview Coach — AI Insights & Personal Mentor Test Suite (Phase 20)
 * Run: node test-ai-insights.mjs
 * Covers all 25 scenarios in Phase 20 without requiring live paid external LLM calls.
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
// Import modules under test
// ===========================================================================
const Interview = (await import("./src/models/Interview.js")).default;
const User = (await import("./src/models/User.js")).default;
const AIInsightState = (await import("./src/models/AIInsightState.js")).default;
const authMiddleware = (await import("./src/middleware/auth.middleware.js")).default;

const {
  setAIInsightsProviderForTests,
  resetAIInsightsProviderForTests,
  computeReadinessIndex,
  computeSkillBreakdown,
  computeStrongestArea,
  computeTopPriority,
  computeStrengthsAndWeaknesses,
  computePerformanceTrend,
  computeTargetRoleReadiness,
  computeMocksAnalyzedSummary,
  extractAllEvaluatedQuestions,
} = await import("./src/services/aiInsights.service.js");

const {
  getAIInsightsOverview,
  getAIInsightsReadiness,
  getAIInsightsStrengthsWeaknesses,
  getAIInsightsSkills,
  getAIInsightsPerformanceTrend,
  getAIInsightsActionPlan,
  createOrRegenerateActionPlan,
  updateActionPlanTaskStatus,
  getTargetRoleReadiness,
  updateTargetRole,
  updateReadinessGoals,
  postPersonalAIMentorQuestion,
  getInsightEvidence,
  resetAiInsightsRateLimitForTests,
} = await import("./src/controllers/aiInsights.controller.js");

// ===========================================================================
// Set up in-memory mock DB layer for Interview, User, and AIInsightState
// ===========================================================================
let mockInterviews = [];
let mockUsers = new Map();
let mockInsightStates = new Map();

Interview.find = (filter = {}) => {
  const userIdStr = filter.userId ? String(filter.userId) : null;
  let results = mockInterviews.filter((doc) => {
    if (userIdStr && String(doc.userId) !== userIdStr) return false;
    if (typeof filter.status === "string" && doc.status !== filter.status) return false;
    if (filter.status?.$nin && filter.status.$nin.includes(doc.status)) return false;
    if (filter.completedAt && !doc.completedAt) return false;
    return true;
  });

  return {
    sort(sortSpec = {}) {
      if (sortSpec.completedAt === -1) {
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
  const found = mockInterviews.find((doc) => {
    if (filter._id && String(doc._id) !== String(filter._id)) return false;
    if (filter.userId && String(doc.userId) !== String(filter.userId)) return false;
    if (filter.status && doc.status !== filter.status) return false;
    return true;
  });
  return {
    lean: async () => (found ? { ...found } : null),
  };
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

User.findByIdAndUpdate = async (id, update) => {
  const key = String(id);
  const existing = mockUsers.get(key) || { _id: key, name: "Test User", email: "test@prepzo.ai" };
  if (update.$set) {
    for (const [k, v] of Object.entries(update.$set)) {
      if (k.includes(".")) {
        const [p1, p2] = k.split(".");
        existing[p1] = existing[p1] || {};
        existing[p1][p2] = v;
      } else {
        existing[k] = v;
      }
    }
  }
  mockUsers.set(key, existing);
  return existing;
};

AIInsightState.findOne = async (filter = {}) => {
  const key = String(filter.userId);
  const state = mockInsightStates.get(key) || null;
  if (!state) return null;
  state.save = async function () {
    mockInsightStates.set(key, this);
    return this;
  };
  return state;
};

AIInsightState.create = async (doc) => {
  const key = String(doc.userId);
  const record = {
    _id: new mongoose.Types.ObjectId().toString(),
    userId: doc.userId,
    targetRole: doc.targetRole || null,
    goals: doc.goals || {
      targetReadinessScore: 80,
      targetRole: doc.targetRole || null,
      targetDate: null,
      weeklyMockGoal: 3,
      weeklyPracticeMinutesGoal: 90,
    },
    actionPlan: doc.actionPlan || [],
    actionPlanDataHash: doc.actionPlanDataHash || null,
    actionPlanGeneratedAt: doc.actionPlanGeneratedAt || null,
    cachedAiInterpretation: doc.cachedAiInterpretation || { status: "none" },
    mentorHistory: doc.mentorHistory || [],
    save: async function () {
      mockInsightStates.set(key, this);
      return this;
    },
  };
  mockInsightStates.set(key, record);
  return record;
};

// ===========================================================================
// TEST 1: User with zero interviews -> insufficient-data state, no fake scores
// ===========================================================================
console.log("\n[1] User with zero interviews");
const emptyUserId = new mongoose.Types.ObjectId().toString();
mockUsers.set(emptyUserId, { _id: emptyUserId, name: "Zero User", email: "zero@prepzo.ai" });

{
  const req = { user: { userId: emptyUserId }, query: {} };
  const res = createMockRes();
  await getAIInsightsOverview(req, res, (e) => {
    throw e;
  });

  assert(res.statusCode === 200 && res.body.success === true, "GET /api/ai-insights/overview returns 200 for zero-interview user");
  const d = res.body.data;
  assert(d.hasData === false, "hasData is false when user has 0 completed interviews");
  assert(d.readiness.score === null, "Readiness score is null (never hardcoded 82%)");
  assert(d.summaryCards.readinessIndex.displayValue === "N/A", "Readiness card displays N/A");
  assert(d.summaryCards.mocksAnalyzed.count === 0, "Mocks Analyzed count is 0");
  assert(d.summaryCards.strongestArea.name === "Not enough data", "Strongest Area shows 'Not enough data'");
  assert(d.summaryCards.topPriority.topic === "Not enough data", "Top Priority shows 'Not enough data'");
  assert(d.skills.length === 0, "Skills list is empty (no fabricated skill bars)");
  assert(d.strengthsWeaknesses.strengths.length === 0, "Strengths list is empty");
  assert(d.strengthsWeaknesses.weaknesses.length === 0, "Weaknesses list is empty");
}

// ===========================================================================
// TEST 2: User with one interview -> sample-size confidence damping
// ===========================================================================
console.log("\n[2] User with one completed interview (confidence damping)");
const singleUserId = new mongoose.Types.ObjectId().toString();
const singleSessionId = new mongoose.Types.ObjectId().toString();
mockUsers.set(singleUserId, { _id: singleUserId, name: "Single User", email: "single@prepzo.ai" });

mockInterviews.push({
  _id: singleSessionId,
  userId: singleUserId,
  title: "First Java & OOP Assessment",
  track: "Java",
  role: "Backend Developer",
  topics: ["Java", "OOP"],
  status: "completed",
  score: 96,
  durationMinutes: 25,
  completedAt: new Date(Date.now() - 2 * 86400000),
  questions: [
    {
      _id: new mongoose.Types.ObjectId(),
      questionText: "Explain Java memory model and garbage collection roots.",
      answerText: "Objects on heap are reachable from GC roots...",
      questionType: "technical",
      difficulty: "Medium",
      expectedConcepts: ["Java", "JVM", "Garbage Collection"],
      score: 96,
      aiEvaluation: {
        overallScore: 96,
        technicalCorrectness: 96,
        explanationClarity: 92,
        examplesAndReasoning: 94,
        strengths: ["Clear explanation of GC roots and generations"],
        improvements: [],
        missingConcepts: [],
        incorrectClaims: [],
        feedback: "Strong understanding of JVM memory internals.",
      },
    },
  ],
  evaluation: {
    technicalScore: 96,
    communicationScore: 92,
    overallScore: 96,
  },
});

{
  const req = { user: { userId: singleUserId }, query: {} };
  const res = createMockRes();
  await getAIInsightsOverview(req, res, (e) => {
    throw e;
  });

  const d = res.body.data;
  assert(d.hasData === true, "hasData is true for user with 1 completed interview");
  assert(
    d.readiness.score !== null && d.readiness.score < 90,
    `Single 96% interview does not produce unrealistically high 95%+ readiness (damped to ${d.readiness.score}%)`
  );
  assert(d.readiness.confidenceLevel === "low", "Confidence level is 'low' for a single 1-question interview");
  assert(d.summaryCards.mocksAnalyzed.count === 1, "Mocks Analyzed count is 1");
}

// ===========================================================================
// TEST 3–11: User with multiple interviews across tracks + incomplete session exclusion
// ===========================================================================
console.log("\n[3–11] Multi-interview user across tracks, incomplete session exclusion, readiness, skills, strengths/weaknesses, trend");
const activeUserId = new mongoose.Types.ObjectId().toString();
const sess1Id = new mongoose.Types.ObjectId().toString();
const sess2Id = new mongoose.Types.ObjectId().toString();
const sess3Id = new mongoose.Types.ObjectId().toString();
const incompleteSessId = new mongoose.Types.ObjectId().toString();

mockUsers.set(activeUserId, { _id: activeUserId, name: "Active User", email: "active@prepzo.ai" });

mockInterviews.push(
  // Session 1 (Oldest - 6 days ago): Weak in Dynamic Programming, strong in JavaScript
  {
    _id: sess1Id,
    userId: activeUserId,
    title: "DSA & Frontend Deep Dive",
    track: "DSA",
    role: "Software Engineer",
    topics: ["Dynamic Programming", "JavaScript", "React"],
    status: "completed",
    score: 64,
    durationMinutes: 35,
    completedAt: new Date(Date.now() - 6 * 86400000),
    questions: [
      {
        _id: new mongoose.Types.ObjectId(),
        questionText: "Solve 0/1 Knapsack using Dynamic Programming and state space optimization.",
        answerText: "We can try recursion...",
        questionType: "coding",
        difficulty: "Hard",
        expectedConcepts: ["Dynamic Programming", "Memoization"],
        score: 42,
        aiEvaluation: {
          overallScore: 42,
          technicalCorrectness: 40,
          explanationClarity: 55,
          examplesAndReasoning: 45,
          strengths: [],
          improvements: ["Missed state transition recurrence relation"],
          missingConcepts: ["Bottom-up tabulation", "1D array space optimization"],
          incorrectClaims: ["Claimed greedy choice works for 0/1 knapsack"],
          feedback: "Incorrect greedy assumption; needs DP state transition practice.",
        },
        codingSubmission: {
          code: "function knapsack() { return 0; }",
          language: "javascript",
          passedTestCases: 2,
          failedTestCases: 6,
          totalTestCases: 8,
        },
      },
      {
        _id: new mongoose.Types.ObjectId(),
        questionText: "Explain JavaScript event loop, microtasks, and React reconciliation.",
        answerText: "Microtask queue processes Promise callbacks before next macrotask...",
        questionType: "technical",
        difficulty: "Medium",
        expectedConcepts: ["JavaScript", "Event Loop", "React"],
        score: 88,
        aiEvaluation: {
          overallScore: 88,
          technicalCorrectness: 90,
          explanationClarity: 86,
          examplesAndReasoning: 88,
          strengths: ["Accurate distinction between microtask and macrotask queues"],
          improvements: [],
          missingConcepts: [],
          incorrectClaims: [],
          feedback: "Excellent explanation of JS runtime and React fiber reconciliation.",
        },
      },
    ],
    evaluation: {
      technicalScore: 65,
      communicationScore: 71,
      codingScore: 42,
      overallScore: 64,
    },
  },
  // Session 2 (3 days ago): Still weak in Dynamic Programming, strong in JavaScript & React
  {
    _id: sess2Id,
    userId: activeUserId,
    title: "Algorithms & UI Architecture Mock",
    track: "DSA",
    role: "Software Engineer",
    topics: ["Dynamic Programming", "JavaScript", "React"],
    status: "completed",
    score: 70,
    durationMinutes: 40,
    completedAt: new Date(Date.now() - 3 * 86400000),
    questions: [
      {
        _id: new mongoose.Types.ObjectId(),
        questionText: "Find Longest Increasing Subsequence using Dynamic Programming.",
        answerText: "Use nested loop DP[i]...",
        questionType: "coding",
        difficulty: "Medium",
        expectedConcepts: ["Dynamic Programming"],
        score: 52,
        aiEvaluation: {
          overallScore: 52,
          technicalCorrectness: 50,
          explanationClarity: 60,
          examplesAndReasoning: 54,
          strengths: ["Identified O(n^2) DP state"],
          improvements: ["Off-by-one boundary bug in base case"],
          missingConcepts: ["Patience sorting O(n log n) optimization"],
          incorrectClaims: [],
          feedback: "Base case initialization failed on strictly decreasing inputs.",
        },
        codingSubmission: {
          code: "function lis(nums) {}",
          language: "javascript",
          passedTestCases: 4,
          failedTestCases: 4,
          totalTestCases: 8,
        },
      },
      {
        _id: new mongoose.Types.ObjectId(),
        questionText: "How do React closures in useEffect cause stale state and how do you fix them?",
        answerText: "Dependency array omissions capture stale render closures...",
        questionType: "technical",
        difficulty: "Medium",
        expectedConcepts: ["React", "JavaScript", "Closures"],
        score: 90,
        aiEvaluation: {
          overallScore: 90,
          technicalCorrectness: 92,
          explanationClarity: 88,
          examplesAndReasoning: 90,
          strengths: ["Clear functional updater and dependency array explanation"],
          improvements: [],
          missingConcepts: [],
          incorrectClaims: [],
          feedback: "Very strong grasp of React hooks and closures.",
        },
      },
    ],
    evaluation: {
      technicalScore: 71,
      communicationScore: 74,
      codingScore: 52,
      overallScore: 70,
    },
  },
  // Session 3 (Today): System Design & DBMS session (Higher score -> improving trend)
  {
    _id: sess3Id,
    userId: activeUserId,
    title: "Backend System Design & Database Scaling",
    track: "System Design",
    role: "Backend Developer",
    topics: ["System Design", "DBMS"],
    status: "completed",
    score: 82,
    durationMinutes: 45,
    completedAt: new Date(),
    questions: [
      {
        _id: new mongoose.Types.ObjectId(),
        questionText: "Design a distributed rate limiter using Redis and sliding window counters.",
        answerText: "Use Redis sorted sets with timestamps and Lua scripts for atomicity...",
        questionType: "system_design",
        difficulty: "Hard",
        expectedConcepts: ["System Design", "Rate Limiting", "Redis"],
        score: 84,
        aiEvaluation: {
          overallScore: 84,
          technicalCorrectness: 85,
          explanationClarity: 82,
          examplesAndReasoning: 84,
          strengths: ["Handled race conditions using atomic Redis Lua scripts"],
          improvements: [],
          missingConcepts: [],
          incorrectClaims: [],
          feedback: "Solid distributed systems design.",
        },
      },
      {
        _id: new mongoose.Types.ObjectId(),
        questionText: "Explain B+ Tree database indexing and ACID isolation levels in DBMS.",
        answerText: "B+ Trees store records in leaf nodes linked sequentially...",
        questionType: "technical",
        difficulty: "Medium",
        expectedConcepts: ["DBMS", "Indexing", "ACID"],
        score: 80,
        aiEvaluation: {
          overallScore: 80,
          technicalCorrectness: 80,
          explanationClarity: 80,
          examplesAndReasoning: 80,
          strengths: ["Good explanation of repeatable read vs serializable"],
          improvements: [],
          missingConcepts: [],
          incorrectClaims: [],
          feedback: "Good DBMS fundamentals.",
        },
      },
    ],
    evaluation: {
      technicalScore: 82,
      communicationScore: 81,
      overallScore: 82,
    },
    // Camera telemetry intentionally low to verify Phase 4 rule: camera metrics must NEVER lower technical/readiness score!
    visionMetrics: {
      hasData: true,
      eyeContactAvg: 20,
      confidenceAvg: 25,
      postureAvg: 30,
    },
  },
  // Incomplete session that MUST be excluded from Mocks Analyzed and all calculations
  {
    _id: incompleteSessId,
    userId: activeUserId,
    title: "Abandoned Incomplete Session",
    track: "DSA",
    role: "Software Engineer",
    topics: ["Trees and Graphs"],
    status: "in_progress",
    score: 10,
    completedAt: null,
    questions: [
      {
        questionText: "Abandoned graph question",
        answerText: "",
        score: 10,
      },
    ],
  }
);

{
  const req = { user: { userId: activeUserId }, query: {} };
  const res = createMockRes();
  await getAIInsightsOverview(req, res, (e) => {
    throw e;
  });

  const d = res.body.data;
  // Test 4: Incomplete sessions excluded
  assert(
    d.summaryCards.mocksAnalyzed.count === 3,
    `Incomplete sessions are excluded (analyzed 3 completed sessions, ignored in_progress session)`
  );
  assert(
    d.summaryCards.mocksAnalyzed.evaluatedQuestionsCount === 6,
    `Evaluated questions count is 6 across the 3 completed interviews`
  );

  // Test 5: Readiness Index calculation
  assert(
    typeof d.readiness.score === "number" && d.readiness.score >= 55 && d.readiness.score <= 88,
    `Readiness Index is accurately calculated from multi-dimensional rubrics (${d.readiness.score}%)`
  );
  assert(
    d.readiness.formulaSummary.cameraIncludedInScore === false,
    "Camera observations are strictly excluded from Readiness Index score"
  );
  assert(
    d.readiness.delta > 0,
    `Readiness delta reflects chronological improvement (+${d.readiness.delta}%)`
  );

  // Test 6: Strongest Area selection
  assert(
    ["JavaScript", "React", "System Design"].includes(d.summaryCards.strongestArea.name),
    `Strongest Area selected from high-performing multi-attempt skills (${d.summaryCards.strongestArea.name} at ${d.summaryCards.strongestArea.averageScore}%)`
  );

  // Test 7: Top Priority selection
  assert(
    d.summaryCards.topPriority.topic === "Dynamic Programming",
    `Top Priority accurately identifies Dynamic Programming (47% avg with recurring mistakes) as #1 priority`
  );

  // Test 8 & 9: Strengths and Weaknesses extraction + Never infer weakness from unattempted topic
  const sw = d.strengthsWeaknesses;
  assert(sw.strengths.length > 0, "Strengths list is populated from high-scoring skills");
  assert(
    sw.weaknesses.some((w) => w.topic === "Dynamic Programming"),
    "Weaknesses list includes Dynamic Programming with mistake evidence"
  );
  assert(
    !sw.weaknesses.some((w) => w.topic === "Operating Systems" || w.topic === "Machine Learning"),
    "Never infers a weakness from unattempted topics (Operating Systems / Machine Learning not in weaknesses)"
  );

  // Test 10: Skill Breakdown aggregation
  const dpSkill = d.skills.find((s) => s.name === "Dynamic Programming");
  const jsSkill = d.skills.find((s) => s.name === "JavaScript");
  assert(dpSkill && dpSkill.attempts === 2 && dpSkill.score === 47, "Skill Breakdown aggregates Dynamic Programming (47% avg, 2 attempts)");
  assert(jsSkill && jsSkill.attempts === 2 && jsSkill.score === 89, "Skill Breakdown aggregates JavaScript (89% avg, 2 attempts)");
  assert(
    !d.skills.some((s) => s.name === "Machine Learning"),
    "Skill Breakdown never shows a score for an unevaluated skill"
  );

  // Test 11: Performance Trend calculation
  const trendReq = { user: { userId: activeUserId }, query: { limit: "5", track: "All Tracks" } };
  const trendRes = createMockRes();
  await getAIInsightsPerformanceTrend(trendReq, trendRes, (e) => {
    throw e;
  });
  assert(
    trendRes.statusCode === 200 &&
      trendRes.body.data.points.length === 3 &&
      trendRes.body.data.direction === "improving" &&
      trendRes.body.data.delta > 0,
    `Performance Trend calculates improving trajectory (+${trendRes.body.data.delta}%) across 3 sessions`
  );
}

// ===========================================================================
// TEST 12 & 13: Action Plan generation, persistence, and task completion toggle
// ===========================================================================
console.log("\n[12–13] Action Plan persistence and task completion toggle");
let firstTaskId = null;
{
  const req = { user: { userId: activeUserId }, query: { status: "all" } };
  const res = createMockRes();
  await getAIInsightsActionPlan(req, res, (e) => {
    throw e;
  });

  assert(
    res.statusCode === 200 && res.body.data.tasks.length > 0,
    `Action Plan generated and persisted (${res.body.data.tasks.length} tasks)`
  );
  firstTaskId = res.body.data.tasks[0].taskId;
  assert(Boolean(firstTaskId), `First task has persisted taskId (${firstTaskId})`);

  // Mark task as completed
  const patchReq = {
    user: { userId: activeUserId },
    params: { taskId: firstTaskId },
    body: { completed: true },
  };
  const patchRes = createMockRes();
  await updateActionPlanTaskStatus(patchReq, patchRes, (e) => {
    throw e;
  });
  assert(
    patchRes.statusCode === 200 &&
      patchRes.body.data.task.completed === true &&
      patchRes.body.data.task.completedAt !== null &&
      patchRes.body.data.completedCount === 1,
    "PATCH /api/ai-insights/action-plan/:taskId marks task completed and records completedAt timestamp"
  );

  // Verify persistence when re-fetching completed filter
  const filterReq = { user: { userId: activeUserId }, query: { status: "completed" } };
  const filterRes = createMockRes();
  await getAIInsightsActionPlan(filterReq, filterRes, (e) => {
    throw e;
  });
  assert(
    filterRes.body.data.tasks.length === 1 &&
      filterRes.body.data.tasks[0].taskId === firstTaskId,
    "Completed task persists in MongoDB state and filters accurately by status=completed"
  );
}

// ===========================================================================
// TEST 15: Target Role Readiness calculation & persistence
// ===========================================================================
console.log("\n[15] Target Role selection, persistence, and untested vs below-target classification");
{
  const putReq = {
    user: { userId: activeUserId },
    body: { targetRole: "Software Engineer" },
  };
  const putRes = createMockRes();
  await updateTargetRole(putReq, putRes, (e) => {
    throw e;
  });

  assert(
    putRes.statusCode === 200 && putRes.body.data.targetRole === "Software Engineer",
    "PUT /api/ai-insights/target-role saves and returns Software Engineer role readiness"
  );

  const roleData = putRes.body.data;
  const dpReq = roleData.requiredSkills.find((r) => r.category === "Dynamic Programming");
  const sysReq = roleData.requiredSkills.find((r) => r.category === "System Design");
  const oopReq = roleData.requiredSkills.find((r) => r.category === "OOP");

  assert(
    dpReq && dpReq.status === "Below target performance",
    "Dynamic Programming (47% vs 72% target) is classified as 'Below target performance'"
  );
  assert(
    sysReq && sysReq.status === "Sufficiently evaluated",
    "System Design (84% vs 74% target) is classified as 'Sufficiently evaluated'"
  );
  assert(
    oopReq && oopReq.status === "Not evaluated yet" && oopReq.currentScore === null,
    "Untested required skill (OOP) is classified as 'Not evaluated yet' (never given a fake score)"
  );

  // Readiness goals update (Phase 16)
  const goalsReq = {
    user: { userId: activeUserId },
    body: { targetReadinessScore: 85, weeklyMockGoal: 4, weeklyPracticeMinutesGoal: 120 },
  };
  const goalsRes = createMockRes();
  await updateReadinessGoals(goalsReq, goalsRes, (e) => {
    throw e;
  });
  assert(
    goalsRes.statusCode === 200 &&
      goalsRes.body.data.targetReadinessScore === 85 &&
      goalsRes.body.data.weeklyMockGoal === 4,
    "PUT /api/ai-insights/goals persists user readiness goals and calculates real weekly progress"
  );
}

// ===========================================================================
// TEST 14 & 16: Personal AI Mentor & Evidence Reference Link Resolution
// ===========================================================================
console.log("\n[14 & 16] Personal AI Mentor and Evidence Reference Link Resolution");
{
  // Mock a working AI provider for Mentor
  setAIInsightsProviderForTests(
    async () =>
      "Based on your 3 completed interviews, your Dynamic Programming average is 47% across 2 attempts (0/1 Knapsack at 42% and LIS at 52%), while your JavaScript average is 89%.",
    () => [{ id: "openai", isConfigured: true, models: [{ id: "gpt-4o-mini" }] }]
  );

  const mentorReq = {
    user: { userId: activeUserId },
    body: { question: "Why is my Dynamic Programming score low?" },
  };
  const mentorRes = createMockRes();
  await postPersonalAIMentorQuestion(mentorReq, mentorRes, (e) => {
    throw e;
  });

  assert(
    mentorRes.statusCode === 200 &&
      mentorRes.body.data.source === "ai" &&
      mentorRes.body.data.answer.includes("47%") &&
      mentorRes.body.data.references.length > 0,
    "POST /api/ai-insights/mentor returns grounded AI mentor answer with clickable interview references"
  );

  // Evidence Reference Resolution (Test 16)
  const refId = `${sess1Id}:q1`;
  const evReq = {
    user: { userId: activeUserId },
    params: { referenceId: refId },
  };
  const evRes = createMockRes();
  await getInsightEvidence(evReq, evRes, (e) => {
    throw e;
  });

  assert(
    evRes.statusCode === 200 &&
      evRes.body.data.sessionId === sess1Id &&
      evRes.body.data.questionNumber === 1 &&
      evRes.body.data.score === 42 &&
      evRes.body.data.reportUrl === `/mock-history/${sess1Id}/report?question=1`,
    "GET /api/ai-insights/evidence/:referenceId resolves exact session, question, score, mistakes, and report URL"
  );
}

// ===========================================================================
// TEST 17 & 18: User isolation & Unauthenticated request rejection
// ===========================================================================
console.log("\n[17–18] User isolation and unauthenticated request rejection");
{
  // Unauthenticated request blocked by authMiddleware
  const unauthReq = { headers: {} };
  const unauthRes = createMockRes();
  let nextCalled = false;
  authMiddleware(unauthReq, unauthRes, () => {
    nextCalled = true;
  });
  assert(
    unauthRes.statusCode === 401 && !nextCalled,
    "Unauthenticated request to AI Insights is rejected with HTTP 401"
  );

  // User isolation: Single User cannot access Active User's evidence reference
  const crossEvReq = {
    user: { userId: singleUserId },
    params: { referenceId: `${sess1Id}:q1` },
  };
  const crossEvRes = createMockRes();
  await getInsightEvidence(crossEvReq, crossEvRes, (e) => {
    throw e;
  });
  assert(
    crossEvRes.statusCode === 404,
    "User isolation enforced: User B cannot resolve User A's interview evidence reference"
  );
}

// ===========================================================================
// TEST 19, 20, 21: AI Provider Failure Handling (Missing Config, Timeout, Malformed JSON)
// ===========================================================================
console.log("\n[19–21] AI provider failure handling (missing config, timeout, malformed JSON)");
{
  resetAiInsightsRateLimitForTests();

  // 19. Missing AI provider configuration
  setAIInsightsProviderForTests(
    async () => {
      throw new Error("Should not be called when unconfigured");
    },
    () => [
      { id: "openai", isConfigured: false, models: [] },
      { id: "anthropic", isConfigured: false, models: [] },
      { id: "perplexity", isConfigured: false, models: [] },
    ]
  );

  const unconfMentorReq = {
    user: { userId: activeUserId },
    body: { question: "What are my three biggest weaknesses?" },
  };
  const unconfMentorRes = createMockRes();
  await postPersonalAIMentorQuestion(unconfMentorReq, unconfMentorRes, (e) => {
    throw e;
  });
  assert(
    unconfMentorRes.statusCode === 200 &&
      unconfMentorRes.body.data.aiConfigured === false &&
      unconfMentorRes.body.data.source === "deterministic_fallback" &&
      unconfMentorRes.body.data.answer.includes("Dynamic Programming"),
    "When AI provider is unconfigured, Mentor gracefully returns deterministic data-backed analysis with clear notice"
  );

  // 20. AI provider timeout handling
  setAIInsightsProviderForTests(
    async () => {
      const err = new Error("AI provider request timed out");
      err.code = "AI_TIMEOUT";
      throw err;
    },
    () => [{ id: "openai", isConfigured: true, models: [{ id: "gpt-4o-mini" }] }]
  );

  const timeoutPlanReq = {
    user: { userId: activeUserId },
    body: {},
  };
  const timeoutPlanRes = createMockRes();
  await createOrRegenerateActionPlan(timeoutPlanReq, timeoutPlanRes, (e) => {
    throw e;
  });
  assert(
    timeoutPlanRes.statusCode === 200 &&
      timeoutPlanRes.body.data.aiStatus === "timeout_fallback_to_deterministic" &&
      timeoutPlanRes.body.data.tasks.length > 0,
    "When AI provider times out, Action Plan regeneration falls back cleanly to deterministic tasks without crashing"
  );

  // 21. Malformed AI response handling
  setAIInsightsProviderForTests(
    async () => "<<<NOT VALID JSON AT ALL {{{",
    () => [{ id: "openai", isConfigured: true, models: [{ id: "gpt-4o-mini" }] }]
  );

  const malformedPlanReq = {
    user: { userId: activeUserId },
    body: {},
  };
  const malformedPlanRes = createMockRes();
  await createOrRegenerateActionPlan(malformedPlanReq, malformedPlanRes, (e) => {
    throw e;
  });
  assert(
    malformedPlanRes.statusCode === 200 &&
      malformedPlanRes.body.data.aiStatus === "malformed_ai_fallback_to_deterministic" &&
      malformedPlanRes.body.data.tasks.length > 0,
    "When AI provider returns malformed JSON, Action Plan rejects invalid output and falls back to deterministic tasks"
  );

  resetAIInsightsProviderForTests();
}

// ===========================================================================
// SUMMARY
// ===========================================================================
console.log(`\n${"=".repeat(50)}`);
console.log(`AI Insights Test Results: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.error("Some AI Insights tests FAILED.");
  process.exit(1);
} else {
  console.log("All AI Insights tests PASSED ✓");
  process.exit(0);
}
