import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeHybridCodeSimilarity,
  buildReferenceSolutionRecord,
  stripStarterTemplate,
} from "../src/services/evaluation/codePlagiarismEngine.service.js";
import { analyzeSubmissionIntegrity } from "../src/services/evaluation/behavioralIntegrity.service.js";
import {
  generateDynamicFollowUpQuestions,
  evaluateFollowUpVerification,
} from "../src/services/evaluation/followUpVerification.service.js";
import { evaluateSubmission } from "../src/services/evaluation/centralEvaluationPipeline.service.js";

// Realistic ChatGPT-style Java Merge Sort solution for LeetCode 315 (Count of Smaller Numbers After Self)
const LC315_CHATGPT_JAVA = `import java.util.*;

/**
 * Approach: Merge Sort with Index Tracking
 * Time Complexity: O(n log n)
 * Space Complexity: O(n)
 */
class Solution {
    private int[] counts;
    private int[] indices;
    private int[] tempIndices;

    public List<Integer> countSmaller(int[] nums) {
        int n = nums.length;
        counts = new int[n];
        indices = new int[n];
        tempIndices = new int[n];
        for (int i = 0; i < n; i++) {
            indices[i] = i;
        }
        mergeSort(nums, 0, n - 1);
        List<Integer> result = new ArrayList<>(n);
        for (int c : counts) result.add(c);
        return result;
    }

    // Step 1: Divide array recursively
    private void mergeSort(int[] nums, int left, int right) {
        if (left >= right) return;
        int mid = left + (right - left) / 2;
        mergeSort(nums, left, mid);
        mergeSort(nums, mid + 1, right);
        merge(nums, left, mid, right);
    }

    // Step 2: Merge halves and count right-side smaller elements
    private void merge(int[] nums, int left, int mid, int right) {
        int i = left, j = mid + 1, k = left, rightCount = 0;
        while (i <= mid && j <= right) {
            if (nums[indices[j]] < nums[indices[i]]) {
                rightCount++;
                tempIndices[k++] = indices[j++];
            } else {
                counts[indices[i]] += rightCount;
                tempIndices[k++] = indices[i++];
            }
        }
        while (i <= mid) {
            counts[indices[i]] += rightCount;
            tempIndices[k++] = indices[i++];
        }
        while (j <= right) {
            tempIndices[k++] = indices[j++];
        }
        for (int p = left; p <= right; p++) {
            indices[p] = tempIndices[p];
        }
    }
}`;

// Realistic Gemini-style Fenwick Tree (BIT) Java solution for LeetCode 315
const LC315_GEMINI_JAVA = `import java.util.*;

class Solution {
    // Helper function for Fenwick Tree update
    private void update(int[] bit, int idx, int delta) {
        while (idx < bit.length) {
            bit[idx] += delta;
            idx += idx & (-idx);
        }
    }

    private int query(int[] bit, int idx) {
        int sum = 0;
        while (idx > 0) {
            sum += bit[idx];
            idx -= idx & (-idx);
        }
        return sum;
    }

    public List<Integer> countSmaller(int[] nums) {
        int offset = 10001;
        int size = 20002;
        int[] bit = new int[size + 1];
        LinkedList<Integer> ans = new LinkedList<>();
        for (int i = nums.length - 1; i >= 0; i--) {
            int shifted = nums[i] + offset;
            ans.addFirst(query(bit, shifted - 1));
            update(bit, shifted, 1);
        }
        return ans;
    }
}`;

const LC315_RENAMED_VARS_JAVA = LC315_CHATGPT_JAVA
  .replace(/\bcounts\b/g, "ansArr")
  .replace(/\bindices\b/g, "posArr")
  .replace(/\btempIndices\b/g, "bufPos")
  .replace(/\brightCount\b/g, "smallerRight")
  .replace(/\bmergeSort\b/g, "divideAndCount")
  .replace(/\bmerge\b/g, "combineHalves");

const LC315_REFORMATTED_JAVA = LC315_CHATGPT_JAVA
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\/\/.*/g, "")
  .replace(/\s+/g, " ");

const LC315_QUESTION = {
  questionKey: "dsa_lc_315_count_smaller",
  externalId: "DSA-LC-315",
  questionText: "Count of Smaller Numbers After Self",
  category: "Data Structures & Algorithms",
  topic: "Binary Indexed Tree, Segment Tree, Merge Sort",
  difficulty: "Hard",
  questionType: "coding",
  starterCode: {
    java: "class Solution {\n    public List<Integer> countSmaller(int[] nums) {\n        return new ArrayList<>();\n    }\n}",
  },
};

const REFERENCE_CORPUS_LC315 = [
  { sourceId: "ref-chatgpt-315", sourceProvenance: "ai_chatgpt", code: LC315_CHATGPT_JAVA, language: "java" },
  { sourceId: "ref-gemini-315", sourceProvenance: "ai_gemini", code: LC315_GEMINI_JAVA, language: "java" },
];

describe("Hybrid AI Plagiarism Detection & Interview Integrity Verification (15 Scenarios)", () => {
  it("1 & 2. Detects pasted ChatGPT and Gemini LC 315 Java solutions with HIGH risk + concrete evidence", async () => {
    const chatGptIntegrity = await analyzeSubmissionIntegrity({
      answerType: "coding",
      code: LC315_CHATGPT_JAVA,
      language: "java",
      question: LC315_QUESTION,
      comparisonCorpus: REFERENCE_CORPUS_LC315,
      telemetry: {
        consentGiven: true,
        pasteEvents: 1,
        pastedChars: LC315_CHATGPT_JAVA.length,
        manualTypedChars: 0,
        pastePercentage: 100,
        unusualInsertions: 1,
        tabSwitches: 2,
        codeHistorySnapshots: 1,
      },
      registerInStore: false,
    });

    assert.equal(chatGptIntegrity.integrityRiskLevel, "HIGH");
    assert.equal(chatGptIntegrity.measuredPlagiarismSimilarity, 100);
    assert.equal(chatGptIntegrity.similarityBreakdown.exactHashMatch, true);
    assert.equal(chatGptIntegrity.retainedPastedCodePercentage, 100);
    assert.ok(chatGptIntegrity.aiAuthorshipAssessment.indicatorScore >= 50);
    assert.ok(chatGptIntegrity.supportingEvidence.length >= 2);
    assert.equal(chatGptIntegrity.independentProblemSolvingScore, null); // Pending follow-up!

    const geminiIntegrity = await analyzeSubmissionIntegrity({
      answerType: "coding",
      code: LC315_GEMINI_JAVA,
      language: "java",
      question: LC315_QUESTION,
      comparisonCorpus: REFERENCE_CORPUS_LC315,
      telemetry: { consentGiven: true, pasteEvents: 1, pastePercentage: 98, unusualInsertions: 1, tabSwitches: 1 },
      registerInStore: false,
    });
    assert.equal(geminiIntegrity.integrityRiskLevel, "HIGH");
    assert.equal(geminiIntegrity.measuredPlagiarismSimilarity, 100);
    assert.equal(geminiIntegrity.similarityBreakdown.matchedReference.sourceProvenance, "ai_gemini");
  });

  it("3 & 4. Detects copied code with renamed variables AND modified formatting/stripped comments", async () => {
    const renamedSim = await analyzeHybridCodeSimilarity({
      code: LC315_RENAMED_VARS_JAVA,
      starterCode: LC315_QUESTION.starterCode.java,
      language: "java",
      comparisonCorpus: REFERENCE_CORPUS_LC315,
    });
    assert.equal(renamedSim.exactHashMatch, true, "Identifier-normalized SHA-256 hash should match renamed variables!");
    assert.equal(renamedSim.overallSimilarity, 100);

    const reformattedSim = await analyzeHybridCodeSimilarity({
      code: LC315_REFORMATTED_JAVA,
      starterCode: LC315_QUESTION.starterCode.java,
      language: "java",
      comparisonCorpus: REFERENCE_CORPUS_LC315,
    });
    assert.equal(reformattedSim.exactHashMatch, true, "Whitespace/comment normalization should catch reformatted copy!");
    assert.equal(reformattedSim.overallSimilarity, 100);
  });

  it("5, 6 & 7. Distinguishes partially pasted code (MODERATE) from independently typed correct & incorrect code (LOW)", async () => {
    const partial = await analyzeSubmissionIntegrity({
      answerType: "coding",
      code: `class Solution {\n  public List<Integer> countSmaller(int[] nums) {\n    List<Integer> res = new ArrayList<>();\n    for (int i = 0; i < nums.length; i++) {\n      int cnt = 0;\n      for (int j = i + 1; j < nums.length; j++) if (nums[j] < nums[i]) cnt++;\n      res.add(cnt);\n    }\n    return res;\n  }\n}`,
      language: "java",
      question: LC315_QUESTION,
      comparisonCorpus: REFERENCE_CORPUS_LC315,
      telemetry: { consentGiven: true, pasteEvents: 2, pastePercentage: 48, manualTypedChars: 140, tabSwitches: 2 },
      registerInStore: false,
    });
    assert.equal(partial.integrityRiskLevel, "MODERATE");

    const independentCorrect = await analyzeSubmissionIntegrity({
      answerType: "coding",
      code: `class Solution {\n  public List<Integer> countSmaller(int[] nums) {\n    List<Integer> res = new ArrayList<>();\n    for (int i = 0; i < nums.length; i++) {\n      int cnt = 0;\n      for (int j = i + 1; j < nums.length; j++) if (nums[j] < nums[i]) cnt++;\n      res.add(cnt);\n    }\n    return res;\n  }\n}`,
      language: "java",
      question: LC315_QUESTION,
      comparisonCorpus: REFERENCE_CORPUS_LC315,
      telemetry: { consentGiven: true, pasteEvents: 0, pastePercentage: 0, manualTypedChars: 280, tabSwitches: 0, codeHistorySnapshots: 25 },
      registerInStore: false,
    });
    assert.equal(independentCorrect.integrityRiskLevel, "LOW");
    assert.ok(independentCorrect.measuredPlagiarismSimilarity < 65);

    const independentIncorrect = await analyzeSubmissionIntegrity({
      answerType: "coding",
      code: `class Solution { public List<Integer> countSmaller(int[] nums) { return Arrays.asList(0); } }`,
      language: "java",
      question: LC315_QUESTION,
      comparisonCorpus: REFERENCE_CORPUS_LC315,
      telemetry: { consentGiven: true, pasteEvents: 0, pastePercentage: 0, manualTypedChars: 80, tabSwitches: 0 },
      registerInStore: false,
    });
    assert.equal(independentIncorrect.integrityRiskLevel, "LOW");
  });

  it("8. Reduces false positives on common standard short algorithms & strips starter boilerplate", async () => {
    const starter = "class Solution {\n    public int search(int[] nums, int target) {\n        return -1;\n    }\n}";
    const stripped = stripStarterTemplate(
      "class Solution {\n    public int search(int[] nums, int target) {\n        int l = 0, r = nums.length - 1;\n        while (l <= r) { int m = l + (r - l) / 2; if (nums[m] == target) return m; if (nums[m] < target) l = m + 1; else r = m - 1; }\n        return -1;\n    }\n}",
      starter
    );
    assert.ok(stripped.includes("while (l <= r)"));

    const refRec = buildReferenceSolutionRecord({
      questionId: "dsa_binary_search",
      language: "java",
      sourceProvenance: "human_reference",
      datasetSplit: "reference",
      originalCode: stripped,
      executionVerified: true,
    });
    assert.ok(refRec.codeHash.length === 64);
    assert.equal(refRec.datasetSplit, "reference");
  });

  it("9 & 10. Dynamic AI follow-ups distinguish candidate unable to explain pasted code vs able to explain", async () => {
    const gen = await generateDynamicFollowUpQuestions({
      question: LC315_QUESTION,
      answerType: "coding",
      submissionText: LC315_CHATGPT_JAVA,
      language: "java",
      geminiCaller: async () =>
        JSON.stringify({
          questions: [
            { id: "fq-1", focus: "implementation", prompt: "Why does merge() track rightCount before copying left-half elements?" },
            { id: "fq-2", focus: "complexity", prompt: "What is the time and space complexity of your index-tracking merge sort?" },
            { id: "fq-3", focus: "dry_run", prompt: "Dry-run countSmaller([5, 2, 6, 1]) through the final merge step." },
          ],
        }),
    });
    assert.equal(gen.ok, true);
    assert.equal(gen.questions.length, 3);

    // Candidate pasted solution and CANNOT explain it
    const unableEval = await evaluateFollowUpVerification({
      question: LC315_QUESTION,
      submissionText: LC315_CHATGPT_JAVA,
      followUpQuestions: gen.questions,
      candidateResponses: ["I don't remember why rightCount is there", "Maybe O(n^2)", "Not sure"],
      integrityEvaluation: { pastePercentage: 100 },
      geminiCaller: async () =>
        JSON.stringify({
          conceptualUnderstandingScore: 15,
          followUpAssessmentScore: 10,
          demonstratesOwnership: false,
          feedback: "Candidate could not explain core invariant or complexity of the submitted code.",
          perQuestionAssessment: [],
        }),
    });
    assert.equal(unableEval.ok, true);
    assert.equal(unableEval.demonstratesOwnership, false);
    assert.ok(unableEval.independentProblemSolvingScore <= 20);

    // Candidate CAN thoroughly explain their code
    const ableEval = await evaluateFollowUpVerification({
      question: LC315_QUESTION,
      submissionText: LC315_CHATGPT_JAVA,
      followUpQuestions: gen.questions,
      candidateResponses: [
        "rightCount tracks how many right-half elements moved ahead of the current left element during merge.",
        "O(n log n) time across log n merge levels and O(n) auxiliary space for index arrays.",
        "During final merge of [2,5] and [1,6], 1 moves first (rightCount=1), so 2 gets +1 and 5 gets +1.",
      ],
      integrityEvaluation: { pastePercentage: 0 },
      geminiCaller: async () =>
        JSON.stringify({
          conceptualUnderstandingScore: 95,
          followUpAssessmentScore: 94,
          demonstratesOwnership: true,
          feedback: "Candidate clearly demonstrated full ownership and algorithmic understanding.",
          perQuestionAssessment: [],
        }),
    });
    assert.equal(ableEval.ok, true);
    assert.equal(ableEval.demonstratesOwnership, true);
    assert.ok(ableEval.independentProblemSolvingScore >= 90);
  });

  it("11, 12, 13, 14 & 15. Missing telemetry/refs explain missingEvidence; Gemini failure is explicit; text copy & voice work", async () => {
    // 11 & 12: Missing telemetry AND missing reference solutions -> INCONCLUSIVE with explicit missingEvidence
    const missingBoth = await analyzeSubmissionIntegrity({
      answerType: "coding",
      code: LC315_CHATGPT_JAVA,
      language: "java",
      question: LC315_QUESTION,
      comparisonCorpus: [],
      telemetry: null,
      registerInStore: false,
    });
    assert.equal(missingBoth.integrityRiskLevel, "INCONCLUSIVE");
    assert.equal(missingBoth.measuredPlagiarismSimilarity, null);
    assert.equal(missingBoth.missingEvidence.length, 2);

    // 13: Gemini failure fails explicitly
    const failEval = await evaluateSubmission({
      answerType: "text",
      question: { questionText: "Explain MVCC in PostgreSQL." },
      answerText: "MVCC keeps multiple row versions so readers do not block writers.",
      geminiCaller: async () => {
        const err = new Error("503 Service Unavailable");
        err.status = 503;
        throw err;
      },
    });
    assert.equal(failEval.ok, false);
    assert.equal(failEval.evaluationStatus, "failed");

    // 14: Copied text answer detected
    const refText = "Consistent hashing maps both servers and keys onto a circular hash ring so adding or removing a node only remaps O(K/N) keys.";
    const textCopy = await analyzeSubmissionIntegrity({
      answerType: "text",
      answerText: refText,
      question: { questionText: "Explain consistent hashing." },
      comparisonCorpus: [{ sourceId: "ref-ch", sourceType: "reference", text: refText }],
      telemetry: { consentGiven: true, pasteEvents: 1, pastePercentage: 100, tabSwitches: 2 },
      registerInStore: false,
    });
    assert.equal(textCopy.integrityRiskLevel, "HIGH");
    assert.ok(textCopy.measuredPlagiarismSimilarity >= 85);

    // 15: Voice transcript evaluation does not falsely accuse from speech fluency
    const voiceOrig = await analyzeSubmissionIntegrity({
      answerType: "voice",
      answerText: "In my previous role I led a database sharding migration using consistent hashing and dual-writes to achieve zero downtime.",
      question: { questionText: "Tell me about a complex migration you led." },
      comparisonCorpus: [],
      telemetry: { consentGiven: true, pasteEvents: 0, pastePercentage: 0, tabSwitches: 0 },
      registerInStore: false,
    });
    assert.equal(voiceOrig.integrityRiskLevel, "LOW");
  });
});
