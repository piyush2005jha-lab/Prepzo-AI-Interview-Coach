/**
 * Prepzo Live End-to-End Platform Verification Suite (Phases 6, 7, 9)
 *
 * Executes REAL compilers/runners (Java, Python, C++, JavaScript), REAL Gemini API calls,
 * REAL plagiarism & strict integrity enforcement, and REAL MongoDB persistence + report
 * retrieval (cleaning up its own synthetic test Interview doc afterward).
 *
 * Writes machine-readable results to:
 *   data/question-bank/processed/live-e2e-verification-report.json
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Interview from "../src/models/Interview.js";
import { evaluateSubmission } from "../src/services/evaluation/centralEvaluationPipeline.service.js";
import { persistEvaluationToInterviewDoc } from "../src/services/evaluation/evaluationQueue.service.js";
import { getValidScore } from "../src/services/canonicalInterview.service.js";
import {
  serializeInterviewSummary,
  buildSessionReport,
} from "../src/controllers/interview.controller.js";
import { getGeminiQuotaSnapshot } from "../src/services/ai/geminiModelRegistry.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");
const REPORT_PATH = path.join(BACKEND_ROOT, "data", "question-bank", "processed", "live-e2e-verification-report.json");

dotenv.config({ path: path.join(BACKEND_ROOT, ".env") });

const TWO_SUM_Q = {
  externalId: "DSA-LC-1",
  questionKey: "dsa_lc_1_live_e2e",
  questionText: "Two Sum",
  category: "Data Structures & Algorithms",
  topic: "Array, Hash Table",
  difficulty: "Easy",
  questionType: "coding",
  evaluationStrategy: "custom_validator",
  description: "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
  constraints: ["2 <= nums.length <= 10^4", "-10^9 <= nums[i] <= 10^9"],
  functionSignatures: {
    java: "public int[] twoSum(int[] nums, int target)",
    cpp: "vector<int> twoSum(vector<int>& nums, int target)",
    python: "def twoSum(self, nums: List[int], target: int) -> List[int]:",
    javascript: "var twoSum = function(nums, target)",
  },
  starterCode: {
    java: "class Solution {\n    public int[] twoSum(int[] nums, int target) {\n        return new int[0];\n    }\n}",
    cpp: "class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        return {};\n    }\n};",
    python: "class Solution:\n    def twoSum(self, nums: List[int], target: int) -> List[int]:\n        pass\n",
    javascript: "var twoSum = function(nums, target) {\n    return [];\n};",
  },
  testCases: [
    { id: "tc1", input: "nums = [2,7,11,15], target = 9", expectedOutput: "[0,1]", isHidden: false },
    { id: "tc2", input: "nums = [3,2,4], target = 6", expectedOutput: "[1,2]", isHidden: false },
  ],
};

const LC336_Q = {
  externalId: "DSA-LC-336",
  questionKey: "dsa_lc_336_live_e2e",
  questionText: "Palindrome Pairs",
  category: "Data Structures & Algorithms",
  topic: "Hash Table, String, Trie",
  difficulty: "Hard",
  questionType: "coding",
  evaluationStrategy: "unordered_outer_ordered_inner",
  orderInsensitive: true,
  description: "Given a 0-indexed array of unique strings words, return all pairs (i, j) with i != j such that words[i] + words[j] is a palindrome.",
  constraints: ["1 <= words.length <= 5000"],
  functionSignatures: {
    python: "def palindromePairs(self, words: List[str]) -> List[List[int]]:",
  },
  starterCode: {
    python: "class Solution:\n    def palindromePairs(self, words: List[str]) -> List[List[int]]:\n        pass\n",
  },
  testCases: [
    { id: "p1", input: 'words = ["abcd","dcba","lls","s","sssll"]', expectedOutput: "[[0,1],[1,0],[3,2],[2,4]]", isHidden: false },
    { id: "p2", input: 'words = ["bat","tab","cat"]', expectedOutput: "[[0,1],[1,0]]", isHidden: false },
  ],
};

const SCENARIOS = [
  {
    id: "1_java_coding",
    label: "Java Coding (Two Sum — real javac/java + live Gemini)",
    params: {
      answerType: "coding",
      language: "java",
      question: TWO_SUM_Q,
      code: `import java.util.*;\nclass Solution {\n    public int[] twoSum(int[] nums, int target) {\n        Map<Integer, Integer> map = new HashMap<>();\n        for (int i = 0; i < nums.length; i++) {\n            int diff = target - nums[i];\n            if (map.containsKey(diff)) return new int[]{map.get(diff), i};\n            map.put(nums[i], i);\n        }\n        return new int[0];\n    }\n}`,
      telemetry: { consentGiven: true, pasteEvents: 0, manualTypedChars: 320, pastePercentage: 0, tabSwitches: 0 },
    },
  },
  {
    id: "2_python_coding_lc336",
    label: "Python Coding (LC 336 Palindrome Pairs diff outer order + live Gemini)",
    params: {
      answerType: "coding",
      language: "python",
      question: LC336_Q,
      code: `class Solution:\n    def palindromePairs(self, words):\n        res = []\n        for i in range(len(words) - 1, -1, -1):\n            for j in range(len(words) - 1, -1, -1):\n                if i != j and (words[i] + words[j]) == (words[i] + words[j])[::-1]:\n                    res.append([i, j])\n        return res\n`,
      telemetry: { consentGiven: true, pasteEvents: 0, manualTypedChars: 260, pastePercentage: 0, tabSwitches: 0 },
    },
  },
  {
    id: "3_cpp_coding",
    label: "C++ Coding (Two Sum — real g++ + live Gemini)",
    params: {
      answerType: "coding",
      language: "cpp",
      question: TWO_SUM_Q,
      code: `#include <vector>\n#include <unordered_map>\nusing namespace std;\nclass Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        unordered_map<int, int> mp;\n        for (int i = 0; i < (int)nums.size(); ++i) {\n            int need = target - nums[i];\n            if (mp.count(need)) return {mp[need], i};\n            mp[nums[i]] = i;\n        }\n        return {};\n    }\n};`,
      telemetry: { consentGiven: true, pasteEvents: 0, manualTypedChars: 310, pastePercentage: 0, tabSwitches: 0 },
    },
  },
  {
    id: "4_js_coding",
    label: "JavaScript Coding (Two Sum — real node + live Gemini)",
    params: {
      answerType: "coding",
      language: "javascript",
      question: TWO_SUM_Q,
      code: `var twoSum = function(nums, target) {\n    const map = new Map();\n    for (let i = 0; i < nums.length; i++) {\n        const need = target - nums[i];\n        if (map.has(need)) return [map.get(need), i];\n        map.set(nums[i], i);\n    }\n    return [];\n};`,
      telemetry: { consentGiven: true, pasteEvents: 0, manualTypedChars: 240, pastePercentage: 0, tabSwitches: 0 },
    },
  },
  {
    id: "5_technical_text",
    label: "Technical Text Answer (REST vs GraphQL + live Gemini)",
    params: {
      answerType: "text",
      question: {
        category: "Software Engineering",
        topic: "API Design",
        difficulty: "Medium",
        questionType: "technical",
        questionText: "Compare REST and GraphQL APIs and explain when to choose each.",
        expectedConcepts: ["over-fetching", "under-fetching", "caching", "schema", "HTTP verbs"],
      },
      answerText: "REST exposes resource-oriented endpoints using standard HTTP verbs and benefits from native HTTP caching, CDN support, and simpler monitoring. GraphQL exposes a strongly typed schema at a single endpoint so clients request exact fields, eliminating over-fetching and under-fetching for complex nested UI graphs, at the cost of more complex caching and N+1 query mitigation via DataLoader.",
      telemetry: { consentGiven: true, pasteEvents: 0, manualTypedChars: 390, pastePercentage: 0 },
    },
  },
  {
    id: "6_hr_text",
    label: "HR Answer (Strengths & Growth + live Gemini)",
    params: {
      answerType: "text",
      question: {
        category: "Behavioral / HR",
        topic: "Self-Awareness",
        difficulty: "Easy",
        questionType: "behavioral",
        questionText: "What is one engineering strength you bring to a team, and one area you are actively improving?",
      },
      answerText: "My core strength is debugging distributed production issues systematically using metrics, structured logs, and reproducible minimal test cases. One area I am actively improving is delegating earlier during crunch periods rather than trying to own every subtask myself, which I now manage by writing clearer milestone checklists and pairing early.",
      telemetry: { consentGiven: true, pasteEvents: 0, manualTypedChars: 340, pastePercentage: 0 },
    },
  },
  {
    id: "7_behavioral_star",
    label: "Behavioral STAR Answer (Conflict Resolution + live Gemini)",
    params: {
      answerType: "text",
      question: {
        category: "Behavioral / HR",
        topic: "Conflict Resolution",
        difficulty: "Medium",
        questionType: "behavioral",
        questionText: "Tell me about a time you disagreed with a teammate on a technical decision and how you resolved it.",
      },
      answerText: "Situation: During a checkout service migration, a teammate wanted to keep synchronous database polling while I advocated for an event-driven queue. Task: We needed to cut p99 latency below 200ms before a peak sale. Action: I proposed a 1-day benchmark comparing both approaches under 500 RPS load and documented failure modes objectively. Result: Both of us reviewed the metrics showing a 65% latency drop with the queue, aligned on the design, and shipped zero-downtime with p99 at 110ms.",
      telemetry: { consentGiven: true, pasteEvents: 0, manualTypedChars: 480, pastePercentage: 0 },
    },
  },
  {
    id: "8_voice_answer",
    label: "Voice Answer (System Scaling + Audio Telemetry + live Gemini)",
    params: {
      answerType: "voice",
      question: {
        category: "System Design",
        topic: "Scalability",
        difficulty: "Medium",
        questionType: "system_design",
        questionText: "How would you scale a read-heavy URL shortener service to 100,000 requests per second?",
      },
      answerText: "For a read-heavy URL shortener at 100k RPS, I would place a Redis cache cluster in front of a horizontally sharded key-value store, use base62 encoding over distributed snowflake IDs for collision-free short codes, serve 301 or 302 redirects via edge load balancers, and decouple click analytics asynchronously through Kafka.",
      audioMetrics: { isMeasured: true, wpm: 138, totalDurationSec: 28, speakingDurationSec: 25, pauseCount: 3, fillerWordCount: 1 },
    },
  },
  {
    id: "9_irrelevant_answer",
    label: "Irrelevant Answer (Off-topic response + live Gemini)",
    params: {
      answerType: "text",
      question: {
        category: "Software Engineering",
        topic: "Data Structures",
        difficulty: "Medium",
        questionType: "technical",
        questionText: "Explain how a Red-Black Tree maintains balance during insertion.",
      },
      answerText: "I really enjoy eating pepperoni pizza and watching football matches on weekends with my friends.",
      telemetry: { consentGiven: true, pasteEvents: 0, manualTypedChars: 96, pastePercentage: 0 },
    },
  },
  {
    id: "10_empty_answer",
    label: "Empty Answer (Deterministic Empty Guard)",
    params: {
      answerType: "coding",
      language: "python",
      question: TWO_SUM_Q,
      code: TWO_SUM_Q.starterCode.python,
    },
  },
  {
    id: "11_pasted_disqualified",
    label: "Externally Pasted Coding Answer (100% paste, 0 typing -> DISQUALIFIED + MongoDB E2E)",
    params: {
      answerType: "coding",
      language: "python",
      question: TWO_SUM_Q,
      code: `class Solution:\n    def twoSum(self, nums, target):\n        seen = {}\n        for i, v in enumerate(nums):\n            if target - v in seen:\n                return [seen[target - v], i]\n            seen[v] = i\n        return []\n`,
      telemetry: { consentGiven: true, pasteEvents: 1, pastedChars: 210, manualTypedChars: 0, pastePercentage: 100, unusualInsertions: 1, tabSwitches: 2 },
    },
  },
];

async function main() {
  const results = [];
  let passedScenarios = 0;

  for (const sc of SCENARIOS) {
    const t0 = Date.now();
    try {
      const out = await evaluateSubmission(sc.params);
      const durationMs = Date.now() - t0;

      const summary = {
        id: sc.id,
        label: sc.label,
        ok: out.ok,
        durationMs,
        evaluationModel: out.evaluationModel,
        attempts: out.attempts || 1,
        tokenUsage: out.tokenUsage || null,
        executionStatus: out.executionResult?.executionStatus || null,
        executionPassed: out.executionResult
          ? `${out.executionResult.passedTestCases}/${out.executionResult.totalTestCases}`
          : null,
        rawTechnicalScore: out.evaluation?.rawTechnicalScore ?? out.evaluation?.technicalScore ?? null,
        finalScore: out.evaluation?.finalScore ?? out.evaluation?.technicalScore ?? null,
        relevanceScore: out.evaluation?.relevanceScore ?? null,
        verdict: out.evaluation?.verdict || "EVALUATED",
        disqualified: Boolean(out.evaluation?.disqualified),
        violationReason: out.evaluation?.violationReason || null,
        failureReason: out.failureReason || null,
      };

      if (out.ok) passedScenarios++;
      results.push(summary);
      console.log(
        `[${out.ok ? "PASS" : "FAIL"}] ${sc.id} (${durationMs}ms) | model=${summary.evaluationModel} | tokens=${summary.tokenUsage ? `${summary.tokenUsage.promptTokens}+${summary.tokenUsage.outputTokens}=${summary.tokenUsage.totalTokens}` : "N/A"} | exec=${summary.executionPassed || "N/A"} | rawTech=${summary.rawTechnicalScore} | final=${summary.finalScore} | rel=${summary.relevanceScore} | verdict=${summary.verdict}`
      );
    } catch (err) {
      results.push({ id: sc.id, label: sc.label, ok: false, durationMs: Date.now() - t0, error: err.message });
      console.error(`[ERR] ${sc.id}:`, err.message);
    }
  }

  // Real MongoDB Persistence & Dashboard/History/Report Consistency Verification for Scenario 11
  let dbPersistenceCheck = { ok: false };
  const disqResult = results.find((r) => r.id === "11_pasted_disqualified");
  if (process.env.MONGO_URI && disqResult?.ok) {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 20000 });
    const syntheticUserId = new mongoose.Types.ObjectId();
    const doc = await Interview.create({
      userId: syntheticUserId,
      title: "Live E2E Strict Integrity Verification",
      role: "Software Engineer",
      topics: ["Array", "Hash Table"],
      status: "in_progress",
      startedAt: new Date(Date.now() - 120000),
      questions: [
        {
          questionKey: TWO_SUM_Q.questionKey,
          questionText: TWO_SUM_Q.questionText,
          questionType: "coding",
          category: TWO_SUM_Q.category,
        },
      ],
    });

    try {
      const liveOut = await evaluateSubmission(SCENARIOS[10].params);
      persistEvaluationToInterviewDoc(doc, doc.questions[0], {
        answerType: "coding",
        submission: { sourceCode: SCENARIOS[10].params.code, programmingLanguage: "python" },
        submissionHash: liveOut.submissionHash,
        executionResult: liveOut.executionResult,
        integrityEvaluation: liveOut.integrityEvaluation,
        evaluation: liveOut.evaluation,
        evaluationModel: liveOut.evaluationModel,
      });
      await doc.save();

      const reloaded = await Interview.findById(doc._id).lean();
      const summary = serializeInterviewSummary(reloaded);
      const report = buildSessionReport(reloaded);

      dbPersistenceCheck = {
        ok:
          getValidScore(reloaded) === 0 &&
          summary.score === 0 &&
          summary.verdict === "DISQUALIFIED" &&
          report.overview.finalScore === 0 &&
          report.overview.disqualified === true &&
          report.overview.skipFollowUpQuestions === true &&
          typeof report.overview.rawTechnicalScore === "number" &&
          report.overview.rawTechnicalScore > 0,
        persistedScore: reloaded.score,
        persistedRawTechnicalScore: reloaded.rawTechnicalScore,
        persistedVerdict: reloaded.verdict,
        summaryScore: summary.score,
        reportFinalScore: report.overview.finalScore,
        reportVerdict: report.overview.verdict,
        violationReason: report.overview.violationReason,
      };
    } finally {
      await Interview.deleteOne({ _id: doc._id });
      await mongoose.disconnect();
    }
  }

  const finalReport = {
    executedAt: new Date().toISOString(),
    totalScenarios: SCENARIOS.length,
    passedScenarios,
    failedScenarios: SCENARIOS.length - passedScenarios,
    quotaSnapshot: getGeminiQuotaSnapshot(),
    dbPersistenceCheck,
    scenarios: results,
  };

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(finalReport, null, 2), "utf-8");
  console.log("=== LIVE E2E VERIFICATION COMPLETE ===");
  console.log(JSON.stringify(dbPersistenceCheck, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
