/**
 * Prepzo AI Interview Coach — Extended Backend Test Suite
 * Run: node test-interview-system.mjs
 * No external test runner or paid AI API calls required.
 */

import process from "node:process";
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

function assertThrows(fn, label) {
  try {
    fn();
    console.error(`  ✗ FAIL: ${label} (expected throw)`);
    failed++;
  } catch {
    console.log(`  ✓ ${label}`);
    passed++;
  }
}

// ===========================================================================
// Import modules under test
// ===========================================================================

const { SUPPORTED_PROVIDERS, getProviderConfigStatus, validateProviderAndModel } =
  await import("./src/services/ai/providers.js");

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
  filterAndSortInterviews,
  serializeInterviewSummary,
  buildSessionReport,
  getInterviews,
  getMockHistoryStats,
  getInterviewById,
  getInterviewReport,
  getInterviewReportStatus,
  recordInterview,
} = await import("./src/controllers/interview.controller.js");

const Interview = (await import("./src/models/Interview.js")).default;
const authMiddleware = (await import("./src/middleware/auth.middleware.js")).default;

// ===========================================================================
// TEST GROUP 1 — Provider definitions
// ===========================================================================
console.log("\n[Group 1] AI provider definitions");

assert(typeof SUPPORTED_PROVIDERS === "object", "SUPPORTED_PROVIDERS is exported");
assert("gemini" in SUPPORTED_PROVIDERS, "gemini provider exists");
assert("openai" in SUPPORTED_PROVIDERS, "openai provider exists");
assert("anthropic" in SUPPORTED_PROVIDERS, "anthropic provider exists");
assert("perplexity" in SUPPORTED_PROVIDERS, "perplexity provider exists");

for (const [key, p] of Object.entries(SUPPORTED_PROVIDERS)) {
  assert(Array.isArray(p.models) && p.models.length > 0, `${key} has at least one model`);
  assert(typeof p.defaultModel === "string", `${key} has a defaultModel`);
  assert(typeof p.envKey === "string", `${key} has an envKey`);
}

// ===========================================================================
// TEST GROUP 2 — Provider config status
// ===========================================================================
console.log("\n[Group 2] Provider config status API");

const providers = getProviderConfigStatus();
assert(Array.isArray(providers), "getProviderConfigStatus returns an array");
assert(providers.length === 4, "Returns exactly 4 providers (gemini, openai, anthropic, perplexity)");
providers.forEach((p) => {
  assert(typeof p.isConfigured === "boolean", `${p.id}.isConfigured is boolean`);
  assert(Array.isArray(p.models), `${p.id}.models is array`);
});

// ===========================================================================
// TEST GROUP 3 — Provider/model allowlisting
// ===========================================================================
console.log("\n[Group 3] Provider/model allowlisting");

const validResult = validateProviderAndModel("openai", "gpt-4o");
assert(validResult.valid === true, "openai/gpt-4o is valid");

const badProvider = validateProviderAndModel("groq", "llama-3");
assert(badProvider.valid === false, "Unknown provider returns invalid");
assert(typeof badProvider.error === "string", "Invalid provider has error message");

const badModel = validateProviderAndModel("anthropic", "gpt-4o");
assert(badModel.valid === false, "Cross-provider model contamination rejected");

const allOpenAIModels = SUPPORTED_PROVIDERS.openai.models.map((m) => m.id);
for (const m of allOpenAIModels) {
  const r = validateProviderAndModel("openai", m);
  assert(r.valid === true, `openai/${m} is allowlisted`);
}

const geminiFlash = validateProviderAndModel("gemini", "gemini-3-flash-preview");
assert(geminiFlash.valid === true, "gemini/gemini-3-flash-preview is valid");
const allGeminiModels = SUPPORTED_PROVIDERS.gemini.models.map((m) => m.id);
for (const m of allGeminiModels) {
  const r = validateProviderAndModel("gemini", m);
  assert(r.valid === true, `gemini/${m} is allowlisted`);
}

// ===========================================================================
// TEST GROUP 4 — Evaluation rubric selection
// ===========================================================================
console.log("\n[Group 4] Evaluation rubric selection");

const techRubric = getRubric("technical");
assert(Array.isArray(techRubric.dimensions), "Technical rubric has dimensions");
const techWeightSum = techRubric.dimensions.reduce((s, d) => s + d.weight, 0);
assert(Math.abs(techWeightSum - 1.0) < 0.001, "Technical rubric weights sum to 1.0");

const behRubric = getRubric("behavioral");
const behWeightSum = behRubric.dimensions.reduce((s, d) => s + d.weight, 0);
assert(Math.abs(behWeightSum - 1.0) < 0.001, "Behavioral rubric weights sum to 1.0");

const sdRubric = getRubric("system_design");
const sdWeightSum = sdRubric.dimensions.reduce((s, d) => s + d.weight, 0);
assert(Math.abs(sdWeightSum - 1.0) < 0.001, "System design rubric weights sum to 1.0");

const codingRubric = getRubric("coding");
const codingWeightSum = codingRubric.dimensions.reduce((s, d) => s + d.weight, 0);
assert(Math.abs(codingWeightSum - 1.0) < 0.001, "Coding rubric weights sum to 1.0");

assert(getRubric("hr") === behRubric, "'hr' maps to behavioral rubric");
assert(getRubric("design") === sdRubric, "'design' maps to system_design rubric");
assert(getRubric("dsa") === codingRubric, "'dsa' maps to coding rubric");
assert(getRubric("unknown") === techRubric, "Unknown type defaults to technical rubric");

// ===========================================================================
// TEST GROUP 5 — Evaluation prompt builder
// ===========================================================================
console.log("\n[Group 5] Evaluation prompt builder");

const { systemPrompt, userPrompt, rubric } = buildEvaluationPrompt({
  questionText: "How does consistent hashing work?",
  answerText: "Consistent hashing uses a ring to distribute keys to nodes.",
  questionType: "technical",
  difficulty: "Medium",
  expectedConcepts: ["Consistent Hashing", "Ring", "Virtual Nodes"],
});

assert(typeof systemPrompt === "string" && systemPrompt.length > 20, "systemPrompt is a non-empty string");
assert(typeof userPrompt === "string" && userPrompt.includes("consistent hashing"), "userPrompt includes the question");
assert(userPrompt.includes("CANDIDATE'S ANSWER"), "userPrompt includes answer section");
assert(userPrompt.includes("RUBRIC DIMENSIONS"), "userPrompt includes rubric section");
assert(userPrompt.includes('"overallScore"'), "userPrompt includes JSON schema spec");
assert(rubric === techRubric, "Technical question uses technical rubric");

const { userPrompt: emptyPrompt } = buildEvaluationPrompt({
  questionText: "What is Docker?",
  answerText: "",
  questionType: "technical",
});
assert(
  emptyPrompt.includes("No answer provided"),
  "Empty answer shows skip placeholder in prompt"
);

const { rubric: sdRubricResult } = buildEvaluationPrompt({
  questionText: "Design Twitter.",
  answerText: "Use microservices.",
  questionType: "system_design",
});
assert(sdRubricResult === sdRubric, "system_design type selects system_design rubric");

// ===========================================================================
// TEST GROUP 6 — JSON parser
// ===========================================================================
console.log("\n[Group 6] LLM JSON response parser");

const cleanJson = '{"overallScore": 75, "strengths": ["Good"], "improvements": ["More detail"]}';
const parsed = parseLLMJson(cleanJson);
assert(parsed.overallScore === 75, "Parses clean JSON correctly");

const fencedJson = '```json\n{"overallScore": 80}\n```';
const parsedFenced = parseLLMJson(fencedJson);
assert(parsedFenced.overallScore === 80, "Strips markdown fences before parsing");

const prefixedJson = 'Here is the evaluation:\n{"overallScore": 65}\nEnd.';
const parsedPrefixed = parseLLMJson(prefixedJson);
assert(parsedPrefixed.overallScore === 65, "Extracts JSON object from surrounding text");

assertThrows(() => parseLLMJson("This is not JSON at all"), "Throws on completely invalid JSON");
assertThrows(() => parseLLMJson(""), "Throws on empty string");
assertThrows(() => parseLLMJson(null), "Throws on null input");

// ===========================================================================
// TEST GROUP 7 — Evaluation response validator
// ===========================================================================
console.log("\n[Group 7] Evaluation response validator");

const goodResponse = {
  rubricType: "technical",
  dimensionScores: {
    technicalAccuracy: 80,
    depthAndDetail: 70,
    problemSolvingLogic: 75,
    communication: 85,
    practicalRelevance: 60,
  },
  overallScore: 75,
  strengths: ["Clear explanation"],
  improvements: ["Add more depth"],
  missingConcepts: ["Virtual Nodes"],
  suggestedApproach: "Cover the ring abstraction in detail.",
  followUpQuestion: "How do you handle node failures?",
  feedback: "Good understanding demonstrated.",
};

const validated = validateEvaluationResponse(goodResponse, techRubric);
assert(validated.overallScore >= 0 && validated.overallScore <= 100, "overallScore clamped to 0-100");
assert(Array.isArray(validated.strengths), "strengths is an array");
assert(Array.isArray(validated.improvements), "improvements is an array");
assert(typeof validated.suggestedApproach === "string", "suggestedApproach is a string");
assert(typeof validated.followUpQuestion === "string", "followUpQuestion is a string");

const malformedResponse = {
  overallScore: 999,
  strengths: "not an array",
};
const validatedMalformed = validateEvaluationResponse(malformedResponse, techRubric);
assert(validatedMalformed.overallScore === 100, "Score clamped to 100 when 999 given");
assert(Array.isArray(validatedMalformed.strengths), "Malformed strengths converted to array with default");

const noScores = { overallScore: 60 };
const validatedNoScores = validateEvaluationResponse(noScores, techRubric);
for (const d of techRubric.dimensions) {
  assert(
    typeof validatedNoScores.dimensionScores[d.key] === "number",
    `Missing dimension '${d.key}' gets default value`
  );
}

// ===========================================================================
// TEST GROUP 8 — Session aggregation
// ===========================================================================
console.log("\n[Group 8] Session-level evaluation aggregation");

const q1Eval = { overallScore: 90, strengths: ["Clear"], improvements: ["More depth"], missingConcepts: [] };
const q2Eval = { overallScore: 70, strengths: ["Structured"], improvements: ["Add metrics"], missingConcepts: ["CAP"] };
const q3Eval = { overallScore: 50, strengths: [], improvements: ["Scope first"], missingConcepts: ["SLA"] };

const aggregate = aggregateSessionEvaluation([q1Eval, q2Eval, q3Eval]);
assert(aggregate !== null, "aggregateSessionEvaluation returns a non-null result");
assert(aggregate.overallScore === Math.round((90 + 70 + 50) / 3), "Overall score is correct average");
assert(aggregate.rating === "Good", "Rating correctly derived from score");
assert(Array.isArray(aggregate.strengths), "Aggregate strengths is array");
assert(Array.isArray(aggregate.improvements), "Aggregate improvements is array");
assert(Array.isArray(aggregate.missingConcepts), "Aggregate missingConcepts is array");

const excellentAggregate = aggregateSessionEvaluation([
  { overallScore: 92, strengths: [], improvements: [], missingConcepts: [] },
  { overallScore: 88, strengths: [], improvements: [], missingConcepts: [] },
]);
assert(excellentAggregate.rating === "Excellent", "Score >= 85 yields Excellent rating");

const poorAggregate = aggregateSessionEvaluation([
  { overallScore: 40, strengths: [], improvements: [], missingConcepts: [] },
]);
assert(poorAggregate.rating === "Poor", "Score < 50 yields Poor rating");

const nullAggregate = aggregateSessionEvaluation([]);
assert(nullAggregate === null, "Empty evaluation array returns null");

const mixedAggregate = aggregateSessionEvaluation([null, undefined, { overallScore: 80, strengths: [], improvements: [], missingConcepts: [] }]);
assert(mixedAggregate !== null, "Null/undefined entries are filtered before aggregation");
assert(mixedAggregate.overallScore === 80, "Only valid entry contributes to average");

// ===========================================================================
// TEST GROUP 9 — Mock History Summary Statistics (0, 1, Multiple, Unevaluated, Missing Duration)
// ===========================================================================
console.log("\n[Group 9] Mock History summary statistics (0, 1, multiple, unevaluated, missing duration)");

// 1. User with zero completed interviews
const zeroStats = computeHistoryStats([]);
assert(zeroStats.interviewsDone === 0, "Zero completed interviews -> interviewsDone = 0");
assert(zeroStats.averageScore === null, "Zero completed interviews -> averageScore = null (not 0)");
assert(zeroStats.strongestTrack === null, "Zero completed interviews -> strongestTrack = null");
assert(zeroStats.totalTime === "0m", "Zero completed interviews -> totalTime = '0m'");

// Incomplete sessions ignored
const incompleteOnlyStats = computeHistoryStats([
  { _id: "1", title: "In Progress Mock", role: "Frontend", status: "in_progress", score: 90, durationMinutes: 30 },
  { _id: "2", title: "No Completed Date", role: "Backend", completedAt: null, score: 85, durationMinutes: 40 },
]);
assert(incompleteOnlyStats.interviewsDone === 0, "Incomplete sessions are excluded from completed count");

// 2. User with one completed interview
const oneInterviewStats = computeHistoryStats([
  {
    _id: "s1",
    title: "System Design Mock",
    role: "System Design",
    track: "System Design",
    score: 88,
    rating: "Excellent",
    durationMinutes: 45,
    completedAt: new Date(),
  },
]);
assert(oneInterviewStats.interviewsDone === 1, "One completed interview -> interviewsDone = 1");
assert(oneInterviewStats.averageScore === 88, "One completed interview -> averageScore = 88");
assert(oneInterviewStats.strongestTrack === "System Design", "One completed interview -> strongestTrack = 'System Design'");
assert(oneInterviewStats.totalTime === "45m", "One completed interview -> totalTime = '45m'");

// 3. User with multiple completed interviews + Strongest Track by highest avg score (NOT count!)
// + Unevaluated interview + Interview with missing duration
const multiInterviews = [
  // 3 DSA interviews averaging 65%
  { _id: "m1", title: "DSA Mock 1", role: "DSA", score: 60, rating: "Average", durationMinutes: 30, completedAt: new Date("2026-10-25T10:00:00Z") },
  { _id: "m2", title: "DSA Mock 2", role: "DSA", score: 65, rating: "Average", durationMinutes: 40, completedAt: new Date("2026-10-26T10:00:00Z") },
  { _id: "m3", title: "DSA Mock 3", role: "DSA", score: 70, rating: "Good", durationMinutes: 50, completedAt: new Date("2026-10-27T10:00:00Z") },
  // 1 System Design interview with 92%
  { _id: "m4", title: "System Design Mock", role: "System Design", score: 92, rating: "Excellent", durationMinutes: 60, completedAt: new Date("2026-10-28T10:00:00Z") },
  // 1 Unevaluated interview (score: null, rating: Pending) & missing duration
  { _id: "m5", title: "Unevaluated Frontend Mock", role: "Frontend", score: null, rating: "Pending", durationMinutes: null, completedAt: new Date("2026-10-29T10:00:00Z") },
];

const multiStats = computeHistoryStats(multiInterviews);
assert(multiStats.interviewsDone === 5, "Counts all 5 completed interviews");
assert(multiStats.evaluatedCount === 4, "Counts only 4 evaluated interviews for score calculation");
assert(
  multiStats.averageScore === Math.round((60 + 65 + 70 + 92) / 4),
  "Average score excludes unevaluated interview (72%, not diluted by 0)"
);
assert(
  multiStats.strongestTrack === "System Design",
  "Strongest track selected by highest average score (System Design 92%), not highest interview count (DSA)"
);
assert(
  multiStats.totalMinutes === 180 && multiStats.totalTime === "3h",
  "Time practiced sums validated durations (30+40+50+60 = 180m = 3h) without inventing missing duration"
);

// Duration fallback from startedAt & completedAt timestamps
const timestampDuration = getValidatedDurationMinutes({
  durationMinutes: null,
  startedAt: "2026-10-30T10:00:00Z",
  completedAt: "2026-10-30T10:35:00Z",
});
assert(timestampDuration === 35, "Computes duration from actual start and completion timestamps when durationMinutes is null");

const missingDuration = getValidatedDurationMinutes({
  durationMinutes: null,
  startedAt: null,
  completedAt: "2026-10-30T10:35:00Z",
});
assert(missingDuration === null, "Returns null when duration and start timestamp are missing (does not invent duration)");

// ===========================================================================
// TEST GROUP 10 — Filter Tabs & Search Functionality
// ===========================================================================
console.log("\n[Group 10] Filter tabs (All Mocks, Recent, High Score, Low Score) & Search");

const allMocksResult = filterAndSortInterviews(multiInterviews, { tab: "All Mocks" });
assert(allMocksResult.length === 5, "All Mocks returns all 5 completed interviews");
assert(allMocksResult[0]._id === "m5", "All Mocks sorts most recent first");

const recentResult = filterAndSortInterviews(multiInterviews, { tab: "Recent" });
assert(recentResult.length === 5 && recentResult[0]._id === "m5", "Recent tab shows most recent completed interviews first");

const highScoreResult = filterAndSortInterviews(multiInterviews, { tab: "High Score" });
assert(highScoreResult.length === 4, "High Score tab excludes unevaluated interview");
assert(
  highScoreResult[0]._id === "m4" && highScoreResult[0].score === 92,
  "High Score tab sorts highest score (92) first"
);
assert(
  highScoreResult[3]._id === "m1" && highScoreResult[3].score === 60,
  "High Score tab places lowest evaluated score (60) last"
);

const lowScoreResult = filterAndSortInterviews(multiInterviews, { tab: "Low Score" });
assert(lowScoreResult.length === 4, "Low Score tab excludes unevaluated interview (missing score is NOT treated as zero)");
assert(
  lowScoreResult[0]._id === "m1" && lowScoreResult[0].score === 60,
  "Low Score tab sorts lowest evaluated score (60) first"
);
assert(
  lowScoreResult[3]._id === "m4" && lowScoreResult[3].score === 92,
  "Low Score tab places highest score (92) last"
);

// Search by interview title
const searchTitle = filterAndSortInterviews(multiInterviews, { search: "System Design Mock" });
assert(searchTitle.length === 1 && searchTitle[0]._id === "m4", "Search by interview title returns matching session");

// Search by track / role
const searchTrack = filterAndSortInterviews(multiInterviews, { search: "DSA" });
assert(searchTrack.length === 3, "Search by track 'DSA' returns all 3 DSA sessions");

// Search combined with High Score filter
const searchCombined = filterAndSortInterviews(multiInterviews, {
  search: "DSA",
  tab: "High Score",
});
assert(
  searchCombined.length === 3 && searchCombined[0].score === 70 && searchCombined[2].score === 60,
  "Search combined with High Score tab filters to DSA and sorts 70 -> 65 -> 60"
);

// Search with no matches
const searchNoMatch = filterAndSortInterviews(multiInterviews, { search: "KubernetesRustGraphQL" });
assert(searchNoMatch.length === 0, "Search with no matches returns empty array");

// ===========================================================================
// TEST GROUP 11 — Report Builder (Overview, Performance, Questions, Coding, Camera, Final Feedback)
// ===========================================================================
console.log("\n[Group 11] Individual Interview Report builder");

const fullInterviewDoc = {
  _id: new mongoose.Types.ObjectId(),
  userId: new mongoose.Types.ObjectId(),
  title: "System Design & Coding Mock",
  track: "System Design",
  role: "Backend",
  category: "Technical Round",
  topics: ["Consistent Hashing", "Rate Limiting", "LRU Cache"],
  status: "completed",
  score: 84,
  rating: "Good",
  durationMinutes: 50,
  startedAt: new Date("2026-10-30T14:00:00Z"),
  completedAt: new Date("2026-10-30T14:50:00Z"),
  questions: [
    {
      questionText: "Design a distributed rate limiter.",
      answerText: "Use Redis token bucket with Lua scripts for atomic checks.",
      questionType: "system_design",
      difficulty: "Hard",
      expectedConcepts: ["Token Bucket", "Redis", "Lua Scripts"],
      score: 88,
      feedback: "Strong distributed rate limiting architecture.",
      aiEvaluation: {
        rubricType: "system_design",
        dimensionScores: {
          requirementsScope: 85,
          highLevelDesign: 90,
          dataModelStorage: 88,
          scalabilityResilience: 92,
          tradeOffs: 85,
        },
        overallScore: 88,
        strengths: ["Mentioned atomic Lua scripts", "Clear token bucket trade-offs"],
        improvements: ["Quantify memory footprint per million active users"],
        missingConcepts: ["Fail-open vs Fail-closed policy"],
        incorrectClaims: [],
        suggestedApproach: "Define SLA first, then compare sliding window vs token bucket.",
        followUpQuestion: "What happens if the Redis cluster experiences a network partition?",
        feedback: "Strong distributed rate limiting architecture.",
      },
    },
    {
      questionText: "Implement an LRU Cache with O(1) get and put.",
      answerText: "class LRUCache { constructor(cap) { this.cap = cap; this.map = new Map(); } }",
      questionType: "coding",
      difficulty: "Medium",
      expectedConcepts: ["Hash Map", "Doubly Linked List", "O(1) Time"],
      score: 80,
      feedback: "Good implementation using Map.",
      codingSubmission: {
        code: "class LRUCache {\n  constructor(cap) { this.cap = cap; this.map = new Map(); }\n}",
        language: "JavaScript",
        executionVerified: false,
        timeComplexity: "O(1)",
        spaceComplexity: "O(capacity)",
        codeQualitySuggestions: ["Handle capacity <= 0 edge case"],
      },
    },
  ],
  evaluation: {
    technicalScore: 86,
    communicationScore: 82,
    overallScore: 84,
    strengths: ["Strong distributed systems fundamentals", "Clean code structure"],
    improvements: ["State capacity estimates earlier"],
    summary: "Strong backend and system design performance across 2 questions.",
    recommendations: ["Practice failure mode analysis for distributed caches."],
    evaluatedBy: "ai",
  },
  visionMetrics: {
    hasData: true,
    eyeContactAvg: 81,
    postureAvg: 86,
    attentionAvg: 79,
    faceVisibilityAvg: 94,
    confidenceAvg: 80,
  },
};

const builtReport = buildSessionReport(fullInterviewDoc);
assert(builtReport.reportStatus === "ready", "Report status is 'ready' for evaluated session");
assert(builtReport.overview.title === "System Design & Coding Mock", "Report overview includes title");
assert(builtReport.overview.finalScore === 84, "Report overview includes finalScore 84");
assert(builtReport.overview.questionsAttempted === 2, "Report overview counts 2 attempted questions");
assert(builtReport.overallPerformance.technicalPerformance === 86, "Overall performance includes technical score");
assert(builtReport.overallPerformance.communicationPerformance === 82, "Overall performance includes communication score");
assert(builtReport.questionEvaluations.length === 2, "Report contains 2 question evaluations");
assert(
  builtReport.questionEvaluations[0].followUpQuestion.includes("Redis cluster"),
  "Question evaluation preserves follow-up question"
);
assert(
  builtReport.questionEvaluations[0].suggestedAnswer.includes("Define SLA"),
  "Question evaluation preserves suggested improved answer"
);
assert(
  builtReport.codingReports.length === 1 &&
    builtReport.codingReports[0].executionVerified === false &&
    builtReport.codingReports[0].passedTestCases === null,
  "Coding report never claims passed test cases when executionVerified is false"
);
assert(
  builtReport.cameraAnalysis.available === true &&
    builtReport.cameraAnalysis.faceVisibility === 94 &&
    builtReport.cameraAnalysis.eyeContactProxy === 81,
  "Camera analysis includes actual persisted metrics"
);
assert(
  builtReport.finalAiFeedback.available === true &&
    builtReport.finalAiFeedback.overallStrengths.length === 2 &&
    builtReport.finalAiFeedback.recommendedNextMock !== null,
  "Final AI feedback includes strengths, improvements, and recommended next mock"
);

// Unevaluated session report
const unevaluatedReport = buildSessionReport({
  _id: new mongoose.Types.ObjectId(),
  title: "Unevaluated Session",
  role: "Frontend",
  score: null,
  rating: "Pending",
  durationMinutes: null,
  completedAt: new Date(),
  questions: [],
});
assert(
  unevaluatedReport.reportStatus === "unavailable",
  "Session without evaluation has reportStatus = 'unavailable'"
);
assert(
  unevaluatedReport.overview.finalScore === null &&
    unevaluatedReport.overallPerformance.technicalPerformance === null,
  "Unevaluated session report returns null for unmeasured metrics (never fake 0)"
);
assert(
  unevaluatedReport.cameraAnalysis.available === false,
  "Camera analysis is marked unavailable when visionMetrics are absent"
);

// ===========================================================================
// TEST GROUP 12 — Controller Endpoints: Auth, Pagination, Report Security & Cross-User Isolation
// ===========================================================================
console.log("\n[Group 12] Controller HTTP handlers: pagination, report security, cross-user rejection");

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

const userAId = new mongoose.Types.ObjectId().toString();
const userBId = new mongoose.Types.ObjectId().toString();
const session1Id = new mongoose.Types.ObjectId().toString();
const session2Id = new mongoose.Types.ObjectId().toString();

const mockDbRecords = [
  {
    _id: session1Id,
    userId: userAId,
    title: "User A Frontend Mock",
    track: "Frontend",
    role: "Frontend",
    topics: ["React", "Hooks"],
    status: "completed",
    score: 91,
    rating: "Excellent",
    durationMinutes: 42,
    completedAt: new Date("2026-10-30T12:00:00Z"),
    questions: [
      {
        questionText: "Explain React Fiber.",
        answerText: "React Fiber is the reconciliation engine.",
        expectedConcepts: ["Reconciliation", "Scheduling"],
        score: 91,
        feedback: "Clear explanation of Fiber.",
      },
    ],
    evaluation: {
      overallScore: 91,
      technicalScore: 92,
      communicationScore: 89,
      strengths: ["Strong React internals knowledge"],
      improvements: ["Discuss priority lanes"],
      summary: "Excellent Frontend session.",
    },
  },
  {
    _id: session2Id,
    userId: userBId,
    title: "User B Secret Mock",
    track: "Backend",
    role: "Backend",
    topics: ["Node.js"],
    status: "completed",
    score: 77,
    rating: "Good",
    durationMinutes: 35,
    completedAt: new Date("2026-10-30T15:00:00Z"),
    questions: [],
  },
];

// Stub Interview.find & Interview.findById for deterministic controller tests
const origFind = Interview.find;
const origFindById = Interview.findById;

Interview.find = (filter = {}) => {
  const targetUser = String(filter.userId || "");
  const matching = mockDbRecords.filter((r) => String(r.userId) === targetUser);
  return {
    select() {
      return this;
    },
    sort() {
      return this;
    },
    lean: async () => matching,
  };
};

Interview.findById = (id) => {
  const found = mockDbRecords.find((r) => String(r._id) === String(id)) || null;
  const doc = found
    ? {
        ...found,
        toObject: () => ({ ...found }),
        save: async () => doc,
      }
    : null;
  return {
    select() {
      return this;
    },
    lean: async () => found,
    then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
  };
};

// 15. Invalid session ID -> 400
{
  const req = { user: { userId: userAId }, params: { id: "not-a-valid-objectid" } };
  const res = createMockRes();
  await getInterviewReport(req, res, (err) => {
    throw err;
  });
  assert(res.statusCode === 400, "Invalid session ID returns HTTP 400");
}

// 16. Unauthorized report access -> 401
{
  const req = { user: null, params: { id: session1Id } };
  const res = createMockRes();
  await getInterviewReport(req, res, (err) => {
    throw err;
  });
  assert(res.statusCode === 401, "Unauthenticated report access returns HTTP 401");
}

// Auth middleware rejects missing Bearer token -> 401
{
  const req = { headers: {} };
  const res = createMockRes();
  let nextCalled = false;
  authMiddleware(req, res, () => {
    nextCalled = true;
  });
  assert(res.statusCode === 401 && !nextCalled, "authMiddleware rejects request without Bearer token (401)");
}

// 17. Cross-user report access rejection -> 403
{
  const req = { user: { userId: userAId }, params: { id: session2Id } };
  const res = createMockRes();
  await getInterviewReport(req, res, (err) => {
    throw err;
  });
  assert(
    res.statusCode === 403 && res.body.success === false,
    "Cross-user report access (User A requesting User B's report) is rejected with HTTP 403"
  );
}

// Non-existent session ID -> 404
{
  const nonExistentId = new mongoose.Types.ObjectId().toString();
  const req = { user: { userId: userAId }, params: { id: nonExistentId } };
  const res = createMockRes();
  await getInterviewReport(req, res, (err) => {
    throw err;
  });
  assert(res.statusCode === 404, "Non-existent session ID returns HTTP 404");
}

// 13 & 14. Authorized user opens their own session report -> 200 with exact session report
{
  const req = { user: { userId: userAId }, params: { id: session1Id } };
  const res = createMockRes();
  await getInterviewReport(req, res, (err) => {
    throw err;
  });
  assert(
    res.statusCode === 200 &&
      res.body.success === true &&
      res.body.sessionId === session1Id &&
      res.body.report.overview.title === "User A Frontend Mock" &&
      res.body.report.overview.finalScore === 91,
    "Authorized user receives complete, session-specific report for session1Id"
  );
}

// User isolation in GET /api/mock-history (User A never sees User B's interviews)
{
  const req = {
    user: { userId: userAId },
    query: { page: "1", limit: "7", tab: "All Mocks", search: "" },
  };
  const res = createMockRes();
  await getInterviews(req, res, (err) => {
    throw err;
  });
  assert(
    res.statusCode === 200 &&
      res.body.interviews.length === 1 &&
      res.body.interviews[0].id === session1Id,
    "GET /api/mock-history enforces strict user isolation (User A only sees User A's records)"
  );
}

// Restore originals
Interview.find = origFind;
Interview.findById = origFindById;

// ===========================================================================
// SUMMARY
// ===========================================================================
console.log(`\n${"=".repeat(50)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.error("Some tests FAILED.");
  process.exit(1);
} else {
  console.log("All tests PASSED ✓");
  process.exit(0);
}
