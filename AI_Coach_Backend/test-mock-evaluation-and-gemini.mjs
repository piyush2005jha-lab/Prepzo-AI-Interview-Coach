/**
 * Prepzo AI Interview Coach — Mock Evaluation Bug Fix & Gemini Integration Test Suite
 * Run: node test-mock-evaluation-and-gemini.mjs
 */

import mongoose from "mongoose";
import jwt from "jsonwebtoken";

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

// ===========================================================================
// Import modules under test
// ===========================================================================

const {
  SUPPORTED_PROVIDERS,
  getProviderConfigStatus,
  validateProviderAndModel,
  isRetryableNetworkError,
  classifyGeminiError,
} = await import("./src/services/ai/providers.js");

const {
  buildEvaluationPrompt,
  validateEvaluationResponse,
  parseLLMJson,
  aggregateSessionEvaluation,
  getRubric,
} = await import("./src/services/evaluationRubrics.js");

const {
  getRatingFromScore,
  getValidScore,
  getValidatedDurationMinutes,
  formatDurationMinutes,
  computeHistoryStats,
  serializeInterviewSummary,
  buildSessionReport,
  resolveEvalProviderAndModel,
} = await import("./src/controllers/interview.controller.js");

const {
  getCanonicalCompletedInterviews,
  isCompletedSession,
} = await import("./src/services/canonicalInterview.service.js");

const { getDashboardSummary } = await import("./src/controllers/dashboard.controller.js");
const { getProviders } = await import("./src/controllers/ai.controller.js");

console.log("=================================================================");
console.log("TEST SUITE: PREPZO MOCK EVALUATION FIX & GEMINI INTEGRATION");
console.log("=================================================================");

// ===========================================================================
// [TEST GROUP 1] Gemini AI Provider Architecture & Configuration
// ===========================================================================
console.log("\n[Group 1] Gemini Provider Architecture & Configuration");

assert("gemini" in SUPPORTED_PROVIDERS, "gemini is registered in SUPPORTED_PROVIDERS");
const geminiDef = SUPPORTED_PROVIDERS.gemini;
assert(geminiDef.id === "gemini", "Gemini ID is 'gemini'");
assert(geminiDef.envKey === "GEMINI_API_KEY", "Gemini envKey is GEMINI_API_KEY (backend only)");
assert(typeof geminiDef.defaultModel === "string" && geminiDef.defaultModel.includes("gemini"), "Gemini has a defaultModel");
assert(Array.isArray(geminiDef.models) && geminiDef.models.length >= 3, "Gemini defines at least 3 models");

const freeTierModels = ["gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-3.8-flash"];
for (const mId of freeTierModels) {
  const found = geminiDef.models.find((m) => m.id === mId);
  assert(Boolean(found), `Free tier model ${mId} is available in Gemini model list`);
}

// Config status honest reporting: when env var is absent/empty, isConfigured must be false
const originalGeminiKey = process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_KEY;
let statusList = getProviderConfigStatus();
let geminiStatus = statusList.find((p) => p.id === "gemini");
assert(geminiStatus.isConfigured === false, "Gemini isConfigured is false when GEMINI_API_KEY is unset");

// When key is provided, isConfigured must be true
process.env.GEMINI_API_KEY = "test_gemini_api_key_mock_value";
statusList = getProviderConfigStatus();
geminiStatus = statusList.find((p) => p.id === "gemini");
assert(geminiStatus.isConfigured === true, "Gemini isConfigured is true when GEMINI_API_KEY is present");

// Restore key
if (originalGeminiKey) {
  process.env.GEMINI_API_KEY = originalGeminiKey;
} else {
  delete process.env.GEMINI_API_KEY;
}

// ===========================================================================
// [TEST GROUP 2] Provider Selection & Allowlisting
// ===========================================================================
console.log("\n[Group 2] Provider Selection & Validation");

const validGemini = validateProviderAndModel("gemini", "gemini-3-flash-preview");
assert(validGemini.valid === true, "gemini/gemini-3-flash-preview is valid and allowlisted");

const crossContamination = validateProviderAndModel("gemini", "gpt-4o");
assert(crossContamination.valid === false, "Cross-provider model rejection works (gemini cannot use gpt-4o)");

const invalidGeminiModel = validateProviderAndModel("gemini", "gemini-non-existent-model");
assert(invalidGeminiModel.valid === false, "Unknown model for gemini is rejected");

// ===========================================================================
// [TEST GROUP 3] Gemini Error Classification & Safe Retry Handling
// ===========================================================================
console.log("\n[Group 3] Gemini Error Handling & Retry Logic");

// 1. Quota / Rate limit error (429 / RESOURCE_EXHAUSTED) must NEVER be retried
const quotaErr = new Error("RESOURCE_EXHAUSTED: Quota exceeded for quota metric 'GenerateContent'");
quotaErr.status = 429;
assert(isRetryableNetworkError(quotaErr) === false, "Quota/rate limit errors (429) are NEVER retried");
const classifiedQuota = classifyGeminiError(quotaErr, "gemini-2.5-flash");
assert(classifiedQuota.statusCode === 429, "Classified quota error has status 429");
assert(classifiedQuota.isQuotaError === true, "Quota error flagged with isQuotaError");
assert(classifiedQuota.message.includes("quota or rate limit"), "Quota error contains clear explanation");

// 2. Auth error (401 / API_KEY_INVALID) must NEVER be retried
const authErr = new Error("API_KEY_INVALID: API key not valid");
authErr.status = 400;
assert(isRetryableNetworkError(authErr) === false, "Invalid API key errors are NEVER retried");
const classifiedAuth = classifyGeminiError(authErr, "gemini-2.5-flash");
assert(classifiedAuth.statusCode === 401, "Classified auth error has status 401");
assert(classifiedAuth.message.includes("GEMINI_API_KEY"), "Auth error references GEMINI_API_KEY");

// 3. Unavailable model error (404) must NEVER be retried
const notFoundErr = new Error("NOT_FOUND: Model not found");
notFoundErr.status = 404;
assert(isRetryableNetworkError(notFoundErr) === false, "Model not found errors (404) are NEVER retried");
const classifiedNotFound = classifyGeminiError(notFoundErr, "gemini-unknown");
assert(classifiedNotFound.statusCode === 404, "Not found error has status 404");
assert(classifiedNotFound.message.includes("gemini-unknown"), "Error mentions requested model");

// 4. Transient network error (fetch failed / 503 / timeout) CAN be retried
const networkErr = new Error("fetch failed: ECONNRESET");
assert(isRetryableNetworkError(networkErr) === true, "Transient network socket errors are retryable");

const timeoutErr = new Error("ETIMEDOUT: Connection timed out");
assert(isRetryableNetworkError(timeoutErr) === true, "Connection timeouts are retryable");

const svcUnavailableErr = new Error("Service Unavailable");
svcUnavailableErr.status = 503;
assert(isRetryableNetworkError(svcUnavailableErr) === true, "HTTP 503 Service Unavailable is retryable");

// ===========================================================================
// [TEST GROUP 4] Mock Answer Sets: Strong, Weak, and Partially Correct
// ===========================================================================
console.log("\n[Group 4] Mock Answer Evaluation Sets (Strong vs Weak vs Partially Correct)");

// Simulated rubrics for testing evaluation accuracy
const testRubric = getRubric("technical");

// Set A: Strong Answers (detailed, concepts covered, high quality)
const strongEvaluationQ1 = {
  dimensionScores: {
    technicalAccuracy: 95,
    depthAndDetail: 90,
    problemSolvingLogic: 90,
    communication: 90,
    practicalRelevance: 95,
  },
  overallScore: 92,
  strengths: ["Clear breakdown of Token Bucket vs Sliding Window", "Identified Redis Lua atomic script for race conditions"],
  improvements: ["Quantify memory usage per active rate-limited client"],
  missingConcepts: [],
  feedback: "Exceptional architecture design covering distributed counters, atomic operations, and fail-open/fail-closed trade-offs.",
};

const strongEvaluationQ2 = {
  dimensionScores: {
    technicalAccuracy: 90,
    depthAndDetail: 88,
    problemSolvingLogic: 85,
    communication: 88,
    practicalRelevance: 90,
  },
  overallScore: 89,
  strengths: ["Base62 encoding with distributed Snowflake ID generation", "Consistent hashing cache tier"],
  improvements: ["Consider custom alias collisions and database index impact"],
  missingConcepts: [],
  feedback: "Solid end-to-end design addressing scale, hot-keys, and storage tier sharding.",
};

// Set B: Weak Answers (vague, short, incorrect claims, missing concepts)
const weakEvaluationQ1 = {
  dimensionScores: {
    technicalAccuracy: 30,
    depthAndDetail: 20,
    problemSolvingLogic: 25,
    communication: 35,
    practicalRelevance: 25,
  },
  overallScore: 28,
  strengths: ["Mentioned using Redis"],
  improvements: ["Explain how Redis counts requests", "Address race conditions and distributed multi-node synchronization"],
  missingConcepts: ["Token Bucket", "Sliding Window", "Race Conditions", "Lua Scripting"],
  feedback: "Superficial answer. Lacked specific rate-limiting algorithms, counter synchronisation, and HTTP response headers.",
};

const weakEvaluationQ2 = {
  dimensionScores: {
    technicalAccuracy: 25,
    depthAndDetail: 20,
    problemSolvingLogic: 20,
    communication: 30,
    practicalRelevance: 20,
  },
  overallScore: 23,
  strengths: ["Mentioned URL shortening"],
  improvements: ["Explain hashing algorithms and collision resolution", "Discuss database choice and scalability"],
  missingConcepts: ["Base62 Encoding", "Distributed ID Generator", "Consistent Hashing"],
  feedback: "Very brief description with no architectural depth, collision strategy, or scale calculations.",
};

// Set C: Partially Correct Answers (some concepts present, missing edge cases/depth)
const partialEvaluationQ1 = {
  dimensionScores: {
    technicalAccuracy: 65,
    depthAndDetail: 60,
    problemSolvingLogic: 65,
    communication: 70,
    practicalRelevance: 60,
  },
  overallScore: 64,
  strengths: ["Understood sliding window concept", "Good high-level HTTP status code choice (429)"],
  improvements: ["Detail atomic increment mechanisms in Redis", "Explain downstream buffer queues"],
  missingConcepts: ["Race Conditions", "Lua Scripting"],
  feedback: "Good foundational answer covering basic mechanics, but needs more depth on concurrency and race conditions.",
};

const partialEvaluationQ2 = {
  dimensionScores: {
    technicalAccuracy: 68,
    depthAndDetail: 62,
    problemSolvingLogic: 65,
    communication: 70,
    practicalRelevance: 65,
  },
  overallScore: 66,
  strengths: ["Identified MD5 hash truncation and Base62 encoding"],
  improvements: ["Address hash collisions proactively", "Detail database sharding strategy"],
  missingConcepts: ["Consistent Hashing", "DB Sharding"],
  feedback: "Decent approach using Base62, but collision handling and horizontal database scaling were omitted.",
};

// Aggregate evaluations for each set
const strongSession = aggregateSessionEvaluation([strongEvaluationQ1, strongEvaluationQ2]);
const weakSession = aggregateSessionEvaluation([weakEvaluationQ1, weakEvaluationQ2]);
const partialSession = aggregateSessionEvaluation([partialEvaluationQ1, partialEvaluationQ2]);

assert(strongSession !== null, "Strong session aggregated successfully");
assert(strongSession.overallScore >= 85, `Strong session scored >= 85% (actual: ${strongSession.overallScore}%)`);
assert(strongSession.rating === "Excellent", `Strong session rating is 'Excellent' (actual: ${strongSession.rating})`);

assert(weakSession !== null, "Weak session aggregated successfully");
assert(weakSession.overallScore <= 35, `Weak session scored <= 35% (actual: ${weakSession.overallScore}%)`);
assert(weakSession.rating === "Poor", `Weak session rating is 'Poor' (actual: ${weakSession.rating})`);
assert(weakSession.overallScore !== 30, `Weak session is NOT artificially clamped to 30% (actual: ${weakSession.overallScore}%)`);

assert(partialSession !== null, "Partial session aggregated successfully");
assert(partialSession.overallScore >= 55 && partialSession.overallScore <= 75, `Partial session scored between 55% and 75% (actual: ${partialSession.overallScore}%)`);
assert(partialSession.rating === "Average" || partialSession.rating === "Good", `Partial session rating is Average or Good (actual: ${partialSession.rating})`);

// Score ordering reflects quality
assert(
  strongSession.overallScore > partialSession.overallScore &&
  partialSession.overallScore > weakSession.overallScore,
  `Score hierarchy holds: Strong (${strongSession.overallScore}%) > Partial (${partialSession.overallScore}%) > Weak (${weakSession.overallScore}%)`
);

// ===========================================================================
// [TEST GROUP 5] Unanswered / Skipped Questions & Honest Status Handling
// ===========================================================================
console.log("\n[Group 5] Handling Unanswered / Skipped Sessions & Honest Statuses");

// 1. Session where candidate skipped all questions (like Mock 1 from the user problem)
const zeroAnswerSession = {
  _id: new mongoose.Types.ObjectId(),
  title: "Software Assessment Mock",
  track: "Software Assessment",
  role: "Software",
  durationMinutes: 2,
  status: "completed",
  score: null,
  rating: "Not Evaluated",
  questions: [
    { questionText: "Q1", answerText: "No response submitted", score: 0, feedback: "Question was skipped." },
    { questionText: "Q2", answerText: "No response submitted", score: 0, feedback: "Question was skipped." },
    { questionText: "Q3", answerText: "No response submitted", score: 0, feedback: "Question was skipped." },
    { questionText: "Q4", answerText: "No response submitted", score: 0, feedback: "Question was skipped." },
    { questionText: "Q5", answerText: "No response submitted", score: 0, feedback: "Question was skipped." },
  ],
  evaluation: {
    status: "not_evaluated",
    overallScore: null,
    summary: "No answers were submitted during this interview session.",
    evaluatedBy: "none",
  },
  completedAt: new Date(),
};

const zeroSummary = serializeInterviewSummary(zeroAnswerSession);
assert(zeroSummary.score === null, "Zero-answer session serialized score is null (never fake 30%)");
assert(zeroSummary.hasScore === false, "Zero-answer session hasScore is false");
assert(zeroSummary.rating === "Not Evaluated", "Zero-answer session rating displays 'Not Evaluated'");

const zeroReport = buildSessionReport(zeroAnswerSession);
assert(zeroReport.overview.finalScore === null, "Zero-answer report finalScore is null");
assert(zeroReport.overview.questionsAttempted === 0, "Zero-answer report counts 0 questions attempted");
assert(zeroReport.overview.performanceLabel === "Not Evaluated", "Zero-answer report label is 'Not Evaluated'");

// 2. Session with 1 answer and 4 skipped (like Mock 2 from user problem)
// Q1 scored 40%, Q2..Q5 scored 0%. Overall: (40 + 0 + 0 + 0 + 0) / 5 = 8% (NOT 30%!)
const oneAnswerSession = {
  _id: new mongoose.Types.ObjectId(),
  title: "Software Assessment Mock",
  track: "Software Assessment",
  role: "Software",
  durationMinutes: 1,
  status: "completed",
  score: 8,
  rating: "Poor",
  questions: [
    { questionText: "Q1", answerText: "my name is Candidate", score: 40, feedback: "Brief answer." },
    { questionText: "Q2", answerText: "No response submitted", score: 0, feedback: "Question was skipped." },
    { questionText: "Q3", answerText: "No response submitted", score: 0, feedback: "Question was skipped." },
    { questionText: "Q4", answerText: "No response submitted", score: 0, feedback: "Question was skipped." },
    { questionText: "Q5", answerText: "No response submitted", score: 0, feedback: "Question was skipped." },
  ],
  evaluation: {
    overallScore: 8,
    summary: "Candidate answered 1 of 5 questions.",
    evaluatedBy: "ai",
  },
  completedAt: new Date(),
};

const oneSummary = serializeInterviewSummary(oneAnswerSession);
assert(oneSummary.score === 8, "One-answer session receives genuine 8% (NOT clamped to 30%)");
assert(oneSummary.rating === "Poor", "One-answer session rating is 'Poor'");

// ===========================================================================
// [TEST GROUP 6] Unique ID & Separate Session Isolation
// ===========================================================================
console.log("\n[Group 6] Session Uniqueness and Isolation");

const mock1Id = new mongoose.Types.ObjectId();
const mock2Id = new mongoose.Types.ObjectId();
const mock3Id = new mongoose.Types.ObjectId();

assert(mock1Id.toString() !== mock2Id.toString(), "Mock 1 and Mock 2 have unique IDs");
assert(mock2Id.toString() !== mock3Id.toString(), "Mock 2 and Mock 3 have unique IDs");

const mock1 = {
  _id: mock1Id,
  title: "Mock 1 - Behavioral",
  questions: [{ questionText: "Tell me about a tricky bug", answerText: "Detailed RCA of memory leak..." }],
  score: 85,
  completedAt: new Date(Date.now() - 3600000),
};

const mock2 = {
  _id: mock2Id,
  title: "Mock 2 - System Design",
  questions: [{ questionText: "Design a Rate Limiter", answerText: "Token bucket in Redis..." }],
  score: 75,
  completedAt: new Date(Date.now() - 1800000),
};

const mock3 = {
  _id: mock3Id,
  title: "Mock 3 - Quick Practice",
  questions: [{ questionText: "Scale a chat app", answerText: "WebSockets with Redis pub/sub..." }],
  score: 90,
  completedAt: new Date(),
};

const summary1 = serializeInterviewSummary(mock1);
const summary2 = serializeInterviewSummary(mock2);
const summary3 = serializeInterviewSummary(mock3);

assert(summary1.id === mock1Id.toString(), "Summary 1 preserves unique mock1 ID");
assert(summary2.id === mock2Id.toString(), "Summary 2 preserves unique mock2 ID");
assert(summary3.id === mock3Id.toString(), "Summary 3 preserves unique mock3 ID");

assert(summary1.score === 85, "Mock 1 retains its own score (85)");
assert(summary2.score === 75, "Mock 2 retains its own score (75)");
assert(summary3.score === 90, "Mock 3 retains its own score (90)");
assert(
  summary1.score !== summary2.score && summary2.score !== summary3.score,
  "All 3 mock sessions retain independent, distinct scores"
);

// ===========================================================================
// [TEST GROUP 7] Dashboard and Mock History Consistency
// ===========================================================================
console.log("\n[Group 7] Dashboard and Mock History Consistency");

const userSessions = [mock3, mock2, mock1]; // Sorted by most recent

// 1. Mock History computation
const historyStats = computeHistoryStats(userSessions);
assert(historyStats.interviewsDone === 3, "Mock History counts 3 completed interviews");
const expectedAvg = Math.round((90 + 75 + 85) / 3);
assert(historyStats.averageScore === expectedAvg, `Mock History average score matches (${expectedAvg}%)`);

// 2. Both read the same scores through getValidScore
for (const s of userSessions) {
  const vScore = getValidScore(s);
  assert(typeof vScore === "number", `Session ${s.title} has valid numeric score`);
}

// 3. Serialized summaries agree
const summaries = userSessions.map(serializeInterviewSummary);
assert(summaries[0].score === 90, "First session has 90% score");
assert(summaries[1].score === 75, "Second session has 75% score");
assert(summaries[2].score === 85, "Third session has 85% score");

// Unevaluated session consistency check
const mixedSessions = [...userSessions, zeroAnswerSession];
const mixedStats = computeHistoryStats(mixedSessions);
assert(mixedStats.interviewsDone === 4, "Mock history counts all 4 completed sessions");
assert(mixedStats.evaluatedCount === 3, "Only the 3 evaluated sessions contribute to average score");
assert(mixedStats.averageScore === expectedAvg, "Unevaluated session does not dilute the average score");

console.log("\n=================================================================");
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log("=================================================================");

if (failed > 0) {
  process.exit(1);
} else {
  console.log("ALL MOCK EVALUATION & GEMINI TESTS PASSED SUCCESSFULLY! ✓\n");
  process.exit(0);
}
