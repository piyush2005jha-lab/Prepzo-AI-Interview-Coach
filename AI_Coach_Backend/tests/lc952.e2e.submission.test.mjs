import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Submission, { extractSubmissionContent } from "../src/models/Submission.js";
import Interview from "../src/models/Interview.js";
import { executeEvaluationJob } from "../src/services/evaluation/evaluationQueue.service.js";
import { isUnimplementedStarterCode } from "../src/services/codeExecution.service.js";

const LC_952_JAVA_SOLUTION = `import java.util.*;

class Solution {
    private int find(int[] parent, int x) {
        while (parent[x] != x) {
            parent[x] = parent[parent[x]];
            x = parent[x];
        }
        return x;
    }

    private void union(int[] parent, int[] size, int a, int b) {
        int ra = find(parent, a);
        int rb = find(parent, b);
        if (ra == rb) return;
        if (size[ra] < size[rb]) {
            parent[ra] = rb;
            size[rb] += size[ra];
        } else {
            parent[rb] = ra;
            size[ra] += size[rb];
        }
    }

    public int largestComponentSize(int[] nums) {
        int maxVal = 0;
        for (int n : nums) maxVal = Math.max(maxVal, n);
        int[] parent = new int[maxVal + 1];
        int[] size = new int[maxVal + 1];
        for (int i = 0; i <= maxVal; i++) {
            parent[i] = i;
            size[i] = 1;
        }
        for (int n : nums) {
            for (int f = 2; f * f <= n; f++) {
                if (n % f == 0) {
                    union(parent, size, n, f);
                    union(parent, size, n, n / f);
                }
            }
        }
        Map<Integer, Integer> counts = new HashMap<>();
        int best = 0;
        for (int n : nums) {
            int root = find(parent, n);
            int c = counts.getOrDefault(root, 0) + 1;
            counts.put(root, c);
            if (c > best) best = c;
        }
        return best;
    }
}`;

const LC_952_QUESTION = {
  questionKey: "dsa_lc_952_largest_component_size",
  externalId: "DSA-LC-952",
  questionText: "Largest Component Size by Common Factor",
  category: "Data Structures & Algorithms",
  topic: "Array, Hash Table, Math, Union Find, Number Theory",
  difficulty: "Hard",
  questionType: "coding",
  description:
    "You are given an integer array of unique positive integers nums. Consider the following graph: There are nums.length nodes, labeled nums[0] to nums[nums.length - 1]. There is an undirected edge between nums[i] and nums[j] if nums[i] and nums[j] share a common factor greater than 1. Return the size of the largest connected component in the graph.",
  constraints: ["1 <= nums.length <= 2 * 10^4", "1 <= nums[i] <= 10^5", "All the values of nums are unique."],
  functionSignatures: {
    java: "public int largestComponentSize(int[] nums)",
    python: "def largestComponentSize(self, nums: List[int]) -> int:",
    javascript: "var largestComponentSize = function(nums)",
    cpp: "int largestComponentSize(vector<int>& nums)",
  },
  starterCode: {
    java: "class Solution {\n    public int largestComponentSize(int[] nums) {\n        return 0;\n    }\n}",
  },
  testCases: [
    { id: "sample-1", input: "nums = [4,6,15,35]", expectedOutput: "4", isHidden: false },
    { id: "sample-2", input: "nums = [20,50,9,63]", expectedOutput: "2", isHidden: false },
  ],
  hiddenTestCases: [
    { id: "hidden-1", input: "nums = [2,3,6,7,4,12,21,39]", expectedOutput: "8", isHidden: true },
  ],
};

describe("Mandatory E2E Verification — LeetCode 952 (Java) + Unified Submission Pipeline", () => {
  it("validates Unified Submission schema and never classifies CODE as empty when textAnswer is empty", async () => {
    const subDoc = new Submission({
      submissionId: "sub_lc952_test_1",
      sessionId: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      questionId: LC_952_QUESTION.questionKey,
      questionIndex: 0,
      answerType: "CODE",
      sourceCode: LC_952_JAVA_SOLUTION,
      programmingLanguage: "java",
      textAnswer: "",
      voiceTranscript: "",
      evaluationStatus: "SUBMITTED",
      evaluationResult: null,
    });
    await assert.doesNotReject(() => subDoc.validate());

    const extracted = extractSubmissionContent(subDoc);
    assert.equal(extracted, LC_952_JAVA_SOLUTION);
    assert.equal(isUnimplementedStarterCode(LC_952_JAVA_SOLUTION, "java", LC_952_QUESTION.starterCode.java), false);
  });

  it("executes LeetCode 952 Java DSU solution end-to-end: sandbox + plagiarism + Gemini + modality-aware scoring + Mock History", async () => {
    const interview = new Interview({
      userId: new mongoose.Types.ObjectId(),
      title: "DSA Coding Mock Session — LC 952",
      role: "DSA",
      category: "Data Structures & Algorithms",
      topics: ["Union Find", "Number Theory"],
      status: "in_progress",
      startedAt: new Date(Date.now() - 300000),
      questions: [
        {
          ...LC_952_QUESTION,
          answerText: "", // Explicitly empty textAnswer — must NOT cause empty classification!
          codingSubmission: {
            code: LC_952_JAVA_SOLUTION,
            language: "java",
          },
        },
      ],
    });
    interview.save = async () => interview;

    const job = {
      evaluationId: "eval_lc952_e2e",
      submissionId: "sub_lc952_e2e",
      interviewId: interview._id,
      userId: interview.userId,
      questionIndex: 0,
      answerType: "coding",
      submissionHash: "hash_lc952",
      status: "active",
      stage: "QUEUED",
      stageHistory: [
        { stage: "SUBMISSION_RECEIVED", startedAt: new Date(), completedAt: new Date(), durationMs: 0, status: "completed", message: "" },
        { stage: "QUEUED", startedAt: new Date(), completedAt: null, durationMs: null, status: "running", message: "" },
      ],
      stageTimingsMs: {},
      submission: {
        code: LC_952_JAVA_SOLUTION,
        sourceCode: LC_952_JAVA_SOLUTION,
        language: "java",
        programmingLanguage: "java",
        answerText: "",
        textAnswer: "",
        voiceTranscript: "",
        telemetry: { pasteEvents: 0, pastePercentage: 0, tabSwitches: 0, consentGiven: true },
      },
      preservedArtifacts: { executionResult: null, integrityEvaluation: null },
      result: null,
      failure: {},
      retryCount: 0,
      markModified() {},
      async save() {
        return this;
      },
    };

    let geminiReceivedPrompt = "";
    await executeEvaluationJob(job, {
      interviewLoader: async () => interview,
      geminiCaller: async ({ userPrompt }) => {
        geminiReceivedPrompt = userPrompt;
        return JSON.stringify({
          evaluationStatus: "completed",
          answerType: "coding",
          technicalScore: 97,
          metricScores: {
            functionalCorrectness: 30,
            edgeCaseHandling: 15,
            timeComplexity: 15,
            spaceComplexity: 10,
            algorithmAndApproach: 10,
            codeQualityAndReadability: 9,
            questionRelevance: 10,
          },
          correctnessAssessment: "Union-Find by prime/integer factors passes all public and hidden test cases.",
          completenessScore: 98,
          relevanceScore: 100,
          complexityAnalysis: {
            timeComplexity: "O(N * sqrt(M) * alpha(M))",
            spaceComplexity: "O(M)",
            reasoning: "Factorizes each number up to sqrt(n) and performs path-compressed DSU unions.",
          },
          originalityAssessment: "Clean manually written Java Union-Find solution with low integrity risk.",
          measuredPlagiarismSimilarity: null,
          integrityRiskLevel: "LOW",
          integrityEvidence: ["0% clipboard paste telemetry; 0 tab switches."],
          analysisConfidence: 85,
          strengths: [
            "Optimal Union-Find with path compression and union by size",
            "Passed 3/3 public and hidden test cases cleanly",
          ],
          weaknesses: ["Could use a smallest-prime-factor sieve for repeated queries"],
          mistakes: [],
          missingConcepts: [],
          improvementSuggestions: ["Consider SPF sieve optimization for larger upper bounds"],
          recommendedApproach: "Union each number with its factors using DSU and count component roots.",
          idealAnswer: "Disjoint Set Union over prime factors.",
          finalInterviewerFeedback: "Strong, clean Java implementation of Union-Find for Largest Component Size by Common Factor.",
        });
      },
      onAchievementsSync: async () => {},
    });

    // 1. Complete source code was sent to Gemini
    assert.ok(geminiReceivedPrompt.includes("largestComponentSize"), "Gemini prompt must include candidate Java source code");
    assert.ok(geminiReceivedPrompt.includes("union(parent, size"), "Gemini prompt must include full helper methods");

    // 2. Real Java sandbox executed all public test cases cleanly
    assert.equal(job.status, "completed");
    assert.equal(job.result.executionResult.allPassed, true);
    assert.equal(job.result.executionResult.passedTestCases, 2);
    assert.equal(job.result.executionResult.totalTestCases, 2);

    // 3. Final score calculated accurately (NOT 0%!), modality-aware (no voice/communication penalty!)
    assert.equal(interview.score, 99);
    assert.equal(interview.evaluation.communicationScore, null);
    assert.equal(interview.questions[0].relevanceEvaluation.status, "relevant");
    assert.equal(interview.questions[0].integrityEvaluation.integrityRiskLevel, "LOW");
    assert.equal(interview.questions[0].codingSubmission.code, LC_952_JAVA_SOLUTION);

    // 4. Mock History Interview document validates cleanly for persistence
    await assert.doesNotReject(() => interview.validate());
  });

  it("keeps score as null (never 0%) when Gemini times out, preserving LC 952 Java code for retry", async () => {
    const interview = new Interview({
      userId: new mongoose.Types.ObjectId(),
      title: "DSA Coding Mock Session — Timeout Test",
      role: "DSA",
      topics: ["Union Find"],
      status: "in_progress",
      score: null,
      questions: [
        {
          ...LC_952_QUESTION,
          score: null,
          codingSubmission: { code: LC_952_JAVA_SOLUTION, language: "java" },
        },
      ],
    });
    interview.save = async () => interview;

    const job = {
      evaluationId: "eval_lc952_timeout",
      submissionId: "sub_lc952_timeout",
      interviewId: interview._id,
      userId: interview.userId,
      questionIndex: 0,
      answerType: "coding",
      submissionHash: "hash_lc952_t",
      status: "active",
      stage: "QUEUED",
      stageHistory: [{ stage: "QUEUED", startedAt: new Date(), status: "running", message: "" }],
      stageTimingsMs: {},
      submission: { sourceCode: LC_952_JAVA_SOLUTION, programmingLanguage: "java" },
      preservedArtifacts: { executionResult: null, integrityEvaluation: null },
      result: null,
      failure: {},
      retryCount: 0,
      markModified() {},
      async save() {
        return this;
      },
    };

    await executeEvaluationJob(job, {
      interviewLoader: async () => interview,
      geminiCaller: async () => {
        const err = new Error("Gemini evaluation timed out after 25000ms");
        err.errorCategory = "timeout";
        err.retryable = false;
        throw err;
      },
    });

    assert.equal(job.status, "failed");
    assert.equal(interview.score, null); // NEVER coerced to 0%!
    assert.equal(interview.questions[0].score, null);
    assert.equal(interview.questions[0].codingSubmission.code, LC_952_JAVA_SOLUTION);
    assert.equal(job.preservedArtifacts.executionResult.allPassed, true);
    assert.equal(job.preservedArtifacts.executionResult.passedTestCases, 2);
  });
});
