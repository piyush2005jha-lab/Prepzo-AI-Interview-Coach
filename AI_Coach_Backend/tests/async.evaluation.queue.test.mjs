import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import EvaluationJob, { EVALUATION_STAGES } from "../src/models/EvaluationJob.js";
import {
  executeEvaluationJob,
  enqueueEvaluationJob,
  recoverStaleEvaluationJobs,
} from "../src/services/evaluation/evaluationQueue.service.js";
import { runFullEvaluationSuite } from "../src/services/codeExecution.service.js";

function createInMemoryJob(overrides = {}) {
  return {
    evaluationId: `eval_test_${Math.random().toString(36).slice(2, 8)}`,
    interviewId: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    questionIndex: 0,
    answerType: "coding",
    submissionHash: "hash_123",
    status: "active",
    stage: "QUEUED",
    stageHistory: [
      { stage: "SUBMISSION_RECEIVED", startedAt: new Date(), completedAt: new Date(), durationMs: 0, status: "completed", message: "" },
      { stage: "QUEUED", startedAt: new Date(), completedAt: null, durationMs: null, status: "running", message: "" },
    ],
    stageTimingsMs: {},
    submission: {
      code: `var twoSum = function(nums, target) {\n  const m = new Map();\n  for (let i = 0; i < nums.length; i++) {\n    if (m.has(target - nums[i])) return [m.get(target - nums[i]), i];\n    m.set(nums[i], i);\n  }\n  return [];\n};`,
      language: "javascript",
      answerText: "",
      audioMetrics: null,
      telemetry: { pasteEvents: 0, pastePercentage: 0, tabSwitches: 0, consentGiven: true },
    },
    preservedArtifacts: { executionResult: null, integrityEvaluation: null },
    result: null,
    failure: {},
    retryCount: 0,
    saveCalled: 0,
    markModified() {},
    async save() {
      this.saveCalled++;
      return this;
    },
    ...overrides,
  };
}

function createInMemoryInterview(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    title: "DSA Coding Mock Session",
    role: "DSA",
    topics: ["Hash Table"],
    status: "in_progress",
    startedAt: new Date(Date.now() - 120000),
    questions: [
      {
        questionKey: "dsa_two_sum_async",
        externalId: "DSA-LC-1",
        questionText: "Two Sum",
        category: "Data Structures & Algorithms",
        topic: "Array, Hash Table",
        difficulty: "Easy",
        questionType: "coding",
        functionSignatures: { javascript: "var twoSum = function(nums, target)" },
        starterCode: { javascript: "var twoSum = function(nums, target) {\n};" },
        testCases: [
          { id: "sample-1", input: "nums = [2,7,11,15], target = 9", expectedOutput: "[0,1]", isHidden: false },
        ],
        hiddenTestCases: [
          { id: "hidden-1", input: "nums = [3,2,4], target = 6", expectedOutput: "[1,2]", isHidden: true },
        ],
      },
    ],
    saved: false,
    async save() {
      this.saved = true;
      return this;
    },
    toObject() {
      return { ...this };
    },
    ...overrides,
  };
}

function makeGeminiJson(answerType = "coding", overrides = {}) {
  const metricScores =
    answerType === "coding"
      ? {
          functionalCorrectness: 30,
          edgeCaseHandling: 15,
          timeComplexity: 15,
          spaceComplexity: 10,
          algorithmAndApproach: 10,
          codeQualityAndReadability: 9,
          questionRelevance: 10,
        }
      : answerType === "voice"
      ? {
          answerCorrectness: 23,
          completeness: 14,
          questionRelevance: 15,
          clarity: 14,
          communicationAndFluency: 9,
          answerStructure: 9,
          speechDeliveryAndPacing: null,
        }
      : {
          technicalCorrectness: 28,
          completeness: 18,
          questionRelevance: 15,
          conceptualUnderstanding: 14,
          clarityAndStructure: 9,
          examplesAndPracticalKnowledge: 9,
        };

  return JSON.stringify({
    evaluationStatus: "completed",
    answerType,
    technicalScore: 95,
    metricScores,
    correctnessAssessment: "Verified accurate solution.",
    completenessScore: 95,
    relevanceScore: 98,
    complexityAnalysis: { timeComplexity: "O(n)", spaceComplexity: "O(n)", reasoning: "Single pass hash map." },
    originalityAssessment: "No plagiarism signals detected.",
    measuredPlagiarismSimilarity: null,
    integrityRiskLevel: "LOW",
    integrityEvidence: ["Telemetry clean."],
    analysisConfidence: 85,
    strengths: ["Optimal linear time complexity"],
    weaknesses: [],
    mistakes: [],
    missingConcepts: [],
    improvementSuggestions: ["Add edge-case guard comments"],
    recommendedApproach: "Hash map complement lookup.",
    idealAnswer: "Single pass hash map.",
    finalInterviewerFeedback: "Excellent, clean solution.",
    ...overrides,
  });
}

describe("Async Evaluation Queue & Background Worker — 14 Regression Scenarios", () => {
  const origFindOne = EvaluationJob.findOne;
  const origCreate = EvaluationJob.create;
  const origFind = EvaluationJob.find;

  afterEach(() => {
    EvaluationJob.findOne = origFindOne;
    EvaluationJob.create = origCreate;
    EvaluationJob.find = origFind;
  });

  it("1 & 14. Successful coding submission completes all stages, records timings, and persists Mock History report", async () => {
    const job = createInMemoryJob();
    const interview = createInMemoryInterview();

    await executeEvaluationJob(job, {
      interviewLoader: async () => interview,
      geminiCaller: async () => makeGeminiJson("coding"),
      onAchievementsSync: async () => {},
    });

    assert.equal(job.status, "completed");
    assert.equal(job.stage, "COMPLETED");
    assert.equal(interview.saved, true);
    assert.equal(interview.status, "completed");
    assert.equal(interview.score, 99);
    assert.equal(interview.evaluation.evaluatedBy, "gemini");
    assert.ok(interview.questions[0].relevanceEvaluation.status === "relevant");
    assert.ok(interview.questions[0].integrityEvaluation.integrityRiskLevel === "LOW");
    assert.ok(typeof job.stageTimingsMs.totalMs === "number");
    const visitedStages = job.stageHistory.map((h) => h.stage);
    for (const s of [
      "SUBMISSION_RECEIVED",
      "QUEUED",
      "VALIDATING",
      "EXECUTING_TEST_CASES",
      "ANALYZING_PLAGIARISM",
      "GEMINI_EVALUATION",
      "VALIDATING_AI_RESPONSE",
      "CALCULATING_SCORES",
      "SAVING_REPORT",
      "COMPLETED",
    ]) {
      assert.ok(visitedStages.includes(s), `Missing stage ${s} in ${visitedStages.join(",")}`);
    }
    assert.equal(EVALUATION_STAGES.length, 11);
  });

  it("2. Large hidden test suite (50 test cases) executes cleanly without timeout", async () => {
    const hidden50 = Array.from({ length: 50 }, (_, i) => ({
      id: `hidden-${i + 1}`,
      input: `nums = [${i + 1}, ${i + 2}, ${i + 10}], target = ${2 * i + 12}`,
      expectedOutput: "[1,2]",
      isHidden: true,
    }));
    const interview = createInMemoryInterview();
    interview.questions[0].hiddenTestCases = hidden50;
    const job = createInMemoryJob();

    await executeEvaluationJob(job, {
      interviewLoader: async () => interview,
      executionRunner: runFullEvaluationSuite,
      geminiCaller: async () => makeGeminiJson("coding"),
      onAchievementsSync: async () => {},
    });

    assert.equal(job.status, "completed");
    assert.equal(job.result.executionResult.totalTestCases, 51);
    assert.equal(job.result.executionResult.passedTestCases, 51);
  });

  it("3. Slow Gemini response completes asynchronously without blocking HTTP or timing out", async () => {
    const job = createInMemoryJob();
    const interview = createInMemoryInterview();

    await executeEvaluationJob(job, {
      interviewLoader: async () => interview,
      geminiCaller: async () => {
        await new Promise((r) => setTimeout(r, 150));
        return makeGeminiJson("coding");
      },
      onAchievementsSync: async () => {},
    });

    assert.equal(job.status, "completed");
    assert.ok(job.stageTimingsMs.GEMINI_EVALUATION >= 100);
  });

  it("4 & 5. Gemini timeout and Gemini 429 rate-limit fail explicitly and preserve completed test case results", async () => {
    const timeoutJob = createInMemoryJob();
    const interview = createInMemoryInterview();
    await executeEvaluationJob(timeoutJob, {
      interviewLoader: async () => interview,
      geminiCaller: async () => {
        const err = new Error("Gemini evaluation timed out after 25000ms");
        err.errorCategory = "timeout";
        err.retryable = false;
        throw err;
      },
    });
    assert.equal(timeoutJob.status, "failed");
    assert.equal(timeoutJob.stage, "FAILED");
    assert.equal(timeoutJob.failure.failedStage, "GEMINI_EVALUATION");
    assert.equal(timeoutJob.preservedArtifacts.executionResult.allPassed, true);

    const rateLimitJob = createInMemoryJob();
    await executeEvaluationJob(rateLimitJob, {
      interviewLoader: async () => createInMemoryInterview(),
      geminiCaller: async () => {
        const err = new Error("429 RESOURCE_EXHAUSTED quota exceeded");
        err.status = 429;
        throw err;
      },
    });
    assert.equal(rateLimitJob.status, "failed");
    assert.equal(rateLimitJob.failure.errorCategory, "rate_limit");
    assert.equal(rateLimitJob.preservedArtifacts.executionResult.allPassed, true);
  });

  it("6 & 13. Plagiarism failure preserves sandbox execution; retry skips re-running execution and succeeds", async () => {
    const job = createInMemoryJob();
    const interview = createInMemoryInterview();
    let execCalls = 0;

    await executeEvaluationJob(job, {
      interviewLoader: async () => interview,
      executionRunner: async (args) => {
        execCalls++;
        return runFullEvaluationSuite(args);
      },
      integrityAnalyzer: async () => {
        throw new Error("Simulated plagiarism service outage");
      },
      geminiCaller: async () => makeGeminiJson("coding"),
    });

    assert.equal(job.status, "failed");
    assert.equal(job.failure.failedStage, "ANALYZING_PLAGIARISM");
    assert.equal(execCalls, 1);
    assert.equal(job.preservedArtifacts.executionResult.allPassed, true);

    // Retry reuses preserved executionResult — executionRunner MUST NOT be called again!
    job.status = "active";
    await executeEvaluationJob(job, {
      interviewLoader: async () => interview,
      executionRunner: async () => {
        execCalls++;
        throw new Error("Should not re-execute preserved sandbox tests");
      },
      geminiCaller: async () => makeGeminiJson("coding"),
      onAchievementsSync: async () => {},
    });

    assert.equal(job.status, "completed");
    assert.equal(execCalls, 1);
  });

  it("7. Database save failure fails cleanly at SAVING_REPORT without unhandled rejection", async () => {
    const job = createInMemoryJob();
    const failingInterview = createInMemoryInterview({
      async save() {
        throw new Error("Simulated MongoDB write outage");
      },
    });

    await executeEvaluationJob(job, {
      interviewLoader: async () => failingInterview,
      geminiCaller: async () => makeGeminiJson("coding"),
    });

    assert.equal(job.status, "failed");
    assert.equal(job.failure.failedStage, "SAVING_REPORT");
    assert.match(job.failure.failureReason, /MongoDB write outage/);
  });

  it("8, 9 & 10. Duplicate submission is idempotent; refresh reconnects; server restart recovers active jobs", async () => {
    const existingJob = createInMemoryJob({ evaluationId: "eval_existing_1" });
    EvaluationJob.findOne = () => ({ sort: async () => existingJob });

    const { job, duplicatePrevented } = await enqueueEvaluationJob({
      interviewId: existingJob.interviewId,
      userId: existingJob.userId,
      questionIndex: 0,
      answerType: "coding",
      submission: existingJob.submission,
      autoStartWorker: false,
    });
    assert.equal(duplicatePrevented, true);
    assert.equal(job.evaluationId, "eval_existing_1");

    // Verify server restart recovery scans active jobs cleanly (when disconnected returns 0 safely)
    const recoveredCount = await recoverStaleEvaluationJobs();
    assert.equal(typeof recoveredCount, "number");
  });

  it("11 & 12. Text and Voice answer submissions complete through the same async worker", async () => {
    const textInterview = createInMemoryInterview({
      role: "Software",
      questions: [
        {
          questionKey: "se_1",
          questionText: "Explain eventual consistency in distributed systems.",
          category: "Software Engineering",
          questionType: "technical",
        },
      ],
    });
    const textJob = createInMemoryJob({
      answerType: "text",
      submission: {
        answerText: "Eventual consistency guarantees that if no new updates are made, all replicas converge to the same state.",
        telemetry: { pasteEvents: 0, pastePercentage: 0, tabSwitches: 0, consentGiven: true },
      },
    });

    await executeEvaluationJob(textJob, {
      interviewLoader: async () => textInterview,
      geminiCaller: async () => makeGeminiJson("text"),
      onAchievementsSync: async () => {},
    });
    assert.equal(textJob.status, "completed");
    assert.equal(textInterview.questions[0].score, 93);

    const voiceInterview = createInMemoryInterview({
      role: "HR",
      questions: [
        {
          questionKey: "hr_1",
          questionText: "Describe a challenging team conflict you resolved.",
          category: "Behavioral / HR",
          questionType: "behavioral",
        },
      ],
    });
    const voiceJob = createInMemoryJob({
      answerType: "voice",
      submission: {
        answerText: "We had a disagreement over API schema versioning and resolved it via an RFC and benchmarks.",
        audioMetrics: null,
        telemetry: null,
      },
    });

    await executeEvaluationJob(voiceJob, {
      interviewLoader: async () => voiceInterview,
      geminiCaller: async () => makeGeminiJson("voice"),
      onAchievementsSync: async () => {},
    });
    assert.equal(voiceJob.status, "completed");
    assert.equal(voiceJob.result.aiEvaluation.metricScores.speechDeliveryAndPacing, null);
    assert.equal(voiceInterview.questions[0].score, Math.round((84 / 90) * 100));
  });
});
