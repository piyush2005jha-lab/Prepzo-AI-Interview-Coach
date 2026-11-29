import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  inferReturnType,
  deserializeOutput,
  evaluateTestCaseOutput,
  reEvaluateWorkerResults,
} from "../src/services/outputEvaluator.service.js";
import {
  runPublicTestCases,
  runFullEvaluationSuite,
  evaluateCodingSubmission,
} from "../src/services/codeExecution.service.js";

const REORGANIZE_STRING_QUESTION = {
  questionKey: "dsa_lc_767_reorganize_string",
  externalId: "DSA-LC-767",
  questionText: "Reorganize String",
  category: "Data Structures & Algorithms",
  topic: "Hash Table, String, Greedy, Heap (Priority Queue)",
  difficulty: "Medium",
  questionType: "coding",
  description:
    "Given a string s, rearrange the characters of s so that any two adjacent characters are not the same. Return any possible rearrangement of s or return \"\" if not possible.",
  constraints: ["1 <= s.length <= 500", "s consists of lowercase English letters."],
  functionSignatures: {
    java: "public String reorganizeString(String s)",
    cpp: "string reorganizeString(string s)",
    python: "def reorganizeString(self, s: str) -> str:",
    javascript: "var reorganizeString = function(s)",
  },
  starterCode: {
    java: "class Solution {\n    public String reorganizeString(String s) {\n        return \"\";\n    }\n}",
    cpp: "class Solution {\npublic:\n    string reorganizeString(string s) {\n        return \"\";\n    }\n};",
    python: "class Solution:\n    def reorganizeString(self, s: str) -> str:\n        pass\n",
    javascript: "var reorganizeString = function(s) {\n};",
  },
  testCases: [
    { id: "sample-1", input: 's = "aab"', expectedOutput: '"aba"', isHidden: false },
    { id: "sample-2", input: 's = "aaab"', expectedOutput: '""', isHidden: false },
  ],
  hiddenTestCases: [
    { id: "hidden-1", input: 's = "vvvlo"', expectedOutput: '"vlvov"', isHidden: true },
  ],
};

describe("Type-Aware Deserialization & Meaningful Whitespace / Quote Preservation", () => {
  it("matches raw string 'aba' against JSON-quoted '\"aba\"' and empty strings", () => {
    const res1 = evaluateTestCaseOutput({
      rawActual: "aba",
      rawExpected: '"aba"',
      question: { functionSignatures: { java: "public String fn(String s)" } },
    });
    assert.equal(res1.passed, true);
    assert.equal(res1.returnType, "string");

    const resEmpty = evaluateTestCaseOutput({
      rawActual: "",
      rawExpected: '""',
      question: { functionSignatures: { java: "public String fn(String s)" } },
    });
    assert.equal(resEmpty.passed, true);
  });

  it("preserves meaningful leading/trailing whitespace and internal quotation marks", () => {
    const strQ = { functionSignatures: { java: "public String fn(String s)" } };

    // Leading/trailing whitespace is meaningful and must NOT be stripped
    const mismatchWs = evaluateTestCaseOutput({
      rawActual: '"  hello  "',
      rawExpected: '"hello"',
      question: strQ,
    });
    assert.equal(mismatchWs.passed, false);

    const exactWs = evaluateTestCaseOutput({
      rawActual: "  hello  ",
      rawExpected: '"  hello  "',
      question: strQ,
    });
    assert.equal(exactWs.passed, true);

    // Internal quotation marks must NOT be stripped
    const internalQuotes = evaluateTestCaseOutput({
      rawActual: 'He said "hi"',
      rawExpected: '"He said \\"hi\\""',
      question: strQ,
    });
    assert.equal(internalQuotes.passed, true);

    const wrongQuotes = evaluateTestCaseOutput({
      rawActual: "He said hi",
      rawExpected: '"He said \\"hi\\""',
      question: strQ,
    });
    assert.equal(wrongQuotes.passed, false);
  });

  it("deserializes ints, floats, booleans, null, arrays, matrices, trees, and linked lists", () => {
    assert.equal(deserializeOutput("-42", "int").value, -42);
    assert.equal(deserializeOutput("3.14159", "float").value, 3.14159);
    assert.equal(deserializeOutput("True", "boolean").value, true);
    assert.equal(deserializeOutput("None", "null").value, null);
    assert.deepEqual(deserializeOutput("[[1,2],[3,4]]", "matrix").value, [[1, 2], [3, 4]]);
    assert.deepEqual(deserializeOutput("[1,2,3,None,4]", "tree").value, [1, 2, 3, null, 4]);
    assert.deepEqual(deserializeOutput("[1,2,3]", "linked_list").value, [1, 2, 3]);
    assert.equal(inferReturnType({ functionSignatures: { java: "public TreeNode invertTree(TreeNode root)" } }), "tree");
    assert.equal(inferReturnType({ functionSignatures: { java: "public ListNode reverseList(ListNode head)" } }), "linked_list");
  });
});

describe("Five Evaluation Strategies", () => {
  it("Strategy 1 & 2: exact & ordered_collection (including tree trailing-null normalization)", () => {
    const arrQ = { functionSignatures: { java: "public int[] fn(int[] a)" } };
    assert.equal(
      evaluateTestCaseOutput({ rawActual: "[1, 2, 3]", rawExpected: "[1,2,3]", question: arrQ }).passed,
      true
    );
    assert.equal(
      evaluateTestCaseOutput({ rawActual: "[3, 2, 1]", rawExpected: "[1,2,3]", question: arrQ }).passed,
      false
    );

    const treeQ = { functionSignatures: { java: "public TreeNode fn(TreeNode root)" } };
    assert.equal(
      evaluateTestCaseOutput({
        rawActual: "[1,2,3,null,null]",
        rawExpected: "[1,2,3]",
        question: treeQ,
      }).passed,
      true
    );
  });

  it("Strategy 3: unordered_collection (outer and deep-nested Group Anagrams)", () => {
    const groupAnagramsQ = {
      questionText: "Group Anagrams",
      description: "You can return the answer in any order.",
      functionSignatures: { java: "public List<List<String>> groupAnagrams(String[] strs)" },
    };
    const res = evaluateTestCaseOutput({
      rawActual: '[["tea","eat","ate"],["tan","nat"],["bat"]]',
      rawExpected: '[["bat"],["nat","tan"],["ate","eat","tea"]]',
      question: groupAnagramsQ,
    });
    assert.equal(res.passed, true);
    assert.equal(res.strategy, "unordered_nested");
  });

  it("Strategy 4: float_tolerance (within 1e-5)", () => {
    const floatQ = {
      questionText: "Median of Two Sorted Arrays",
      description: "Answers within 10^-5 of the actual answer will be accepted.",
      functionSignatures: { java: "public double findMedianSortedArrays(int[] a, int[] b)" },
    };
    assert.equal(
      evaluateTestCaseOutput({ rawActual: "2.500004", rawExpected: "2.50000", question: floatQ }).passed,
      true
    );
    assert.equal(
      evaluateTestCaseOutput({ rawActual: "2.501", rawExpected: "2.50000", question: floatQ }).passed,
      false
    );
  });

  it("Strategy 5: custom_validator for Reorganize String (LC 767) and other multi-output problems", () => {
    // Valid exact & alternative rearrangements
    assert.equal(
      evaluateTestCaseOutput({
        rawActual: "aba",
        rawExpected: '"aba"',
        rawInput: 's = "aab"',
        question: REORGANIZE_STRING_QUESTION,
      }).passed,
      true
    );
    assert.equal(
      evaluateTestCaseOutput({
        rawActual: '"vovlv"',
        rawExpected: '"vlvov"',
        rawInput: 's = "vvvlo"',
        question: REORGANIZE_STRING_QUESTION,
      }).passed,
      true
    );
    // Impossible rearrangement accepts empty string ""
    assert.equal(
      evaluateTestCaseOutput({
        rawActual: '""',
        rawExpected: '""',
        rawInput: 's = "aaab"',
        question: REORGANIZE_STRING_QUESTION,
      }).passed,
      true
    );
    // Empty string rejected when valid rearrangement exists
    assert.equal(
      evaluateTestCaseOutput({
        rawActual: '""',
        rawExpected: '"aba"',
        rawInput: 's = "aab"',
        question: REORGANIZE_STRING_QUESTION,
      }).passed,
      false
    );
    // Adjacent duplicates rejected
    assert.equal(
      evaluateTestCaseOutput({
        rawActual: '"baa"',
        rawExpected: '"aba"',
        rawInput: 's = "aab"',
        question: REORGANIZE_STRING_QUESTION,
      }).passed,
      false
    );
    // Wrong character frequencies rejected
    assert.equal(
      evaluateTestCaseOutput({
        rawActual: '"abc"',
        rawExpected: '"aba"',
        rawInput: 's = "aab"',
        question: REORGANIZE_STRING_QUESTION,
      }).passed,
      false
    );

    // Other custom validators: Two Sum, Sort Characters By Frequency, Longest Palindromic Substring
    assert.equal(
      evaluateTestCaseOutput({
        rawActual: "[1,0]",
        rawExpected: "[0,1]",
        rawInput: "nums = [2,7,11,15], target = 9",
        question: { externalId: "DSA-LC-1", questionText: "Two Sum", functionSignatures: { java: "public int[] twoSum(int[] nums, int target)" } },
      }).passed,
      true
    );
    assert.equal(
      evaluateTestCaseOutput({
        rawActual: '"eetr"',
        rawExpected: '"eert"',
        rawInput: 's = "tree"',
        question: { externalId: "DSA-LC-451", questionText: "Sort Characters By Frequency", functionSignatures: { java: "public String frequencySort(String s)" } },
      }).passed,
      true
    );
    assert.equal(
      evaluateTestCaseOutput({
        rawActual: '"aba"',
        rawExpected: '"bab"',
        rawInput: 's = "babad"',
        question: { externalId: "DSA-LC-5", questionText: "Longest Palindromic Substring", functionSignatures: { java: "public String longestPalindrome(String s)" } },
      }).passed,
      true
    );
  });

  it("reEvaluateWorkerResults strips hidden test case internals while preserving accurate verdicts", () => {
    const workerOut = {
      success: true,
      compilationError: null,
      results: [
        { id: "sample-1", passed: false, runtimeMs: 5, isHidden: false, _rawActualOutput: "aba" },
        { id: "hidden-1", passed: false, runtimeMs: 6, isHidden: true, _rawActualOutput: '"vovlv"' },
      ],
    };
    const evaluated = reEvaluateWorkerResults(workerOut, {
      testCases: [REORGANIZE_STRING_QUESTION.testCases[0], REORGANIZE_STRING_QUESTION.hiddenTestCases[0]],
      question: REORGANIZE_STRING_QUESTION,
      language: "java",
    });
    assert.equal(evaluated.allPassed, true);
    assert.equal(evaluated.passedTestCases, 2);
    assert.equal(evaluated.results[0].actualOutput, '"aba"');
    assert.equal(evaluated.results[1]._rawActualOutput, undefined);
    assert.equal(evaluated.results[1].actualOutput, undefined);
    assert.equal(evaluated.results[1].expectedOutput, undefined);
  });
});

describe("End-to-End LeetCode 767 (Reorganize String) — Run Code, Submit Solution & AI Evaluation", () => {
  const javaReorganizeSolution = `import java.util.*;
class Solution {
    public String reorganizeString(String s) {
        int[] freq = new int[26];
        for (char c : s.toCharArray()) freq[c - 'a']++;
        PriorityQueue<Integer> pq = new PriorityQueue<>((a, b) -> freq[b] - freq[a]);
        for (int i = 0; i < 26; i++) {
            if (freq[i] > 0) pq.offer(i);
        }
        StringBuilder ans = new StringBuilder();
        while (pq.size() >= 2) {
            int first = pq.poll();
            int second = pq.poll();
            ans.append((char) (first + 'a'));
            ans.append((char) (second + 'a'));
            if (--freq[first] > 0) pq.offer(first);
            if (--freq[second] > 0) pq.offer(second);
        }
        if (!pq.isEmpty()) {
            int last = pq.poll();
            if (freq[last] > 1) return "";
            ans.append((char) (last + 'a'));
        }
        return ans.toString();
    }
}`;

  const pyReorganizeSolution = `import heapq
from collections import Counter
class Solution:
    def reorganizeString(self, s: str) -> str:
        counts = Counter(s)
        heap = [(-cnt, ch) for ch, cnt in counts.items()]
        heapq.heapify(heap)
        res = []
        while len(heap) >= 2:
            c1, ch1 = heapq.heappop(heap)
            c2, ch2 = heapq.heappop(heap)
            res.extend([ch1, ch2])
            if c1 + 1 < 0: heapq.heappush(heap, (c1 + 1, ch1))
            if c2 + 1 < 0: heapq.heappush(heap, (c2 + 1, ch2))
        if heap:
            c, ch = heapq.heappop(heap)
            if -c > 1: return ""
            res.append(ch)
        return "".join(res)
`;

  it("Run Code (Java & Python), Submit Solution (Java), and AI Evaluation all pass on Reorganize String", async () => {
    const javaRun = await runPublicTestCases({
      code: javaReorganizeSolution,
      language: "java",
      question: REORGANIZE_STRING_QUESTION,
    });
    assert.equal(javaRun.allPassed, true, `Java Run Code failed: ${JSON.stringify(javaRun)}`);
    assert.equal(javaRun.passedTestCases, 2);
    assert.equal(javaRun.executionStatus, "Accepted");

    const pyRun = await runPublicTestCases({
      code: pyReorganizeSolution,
      language: "python",
      question: REORGANIZE_STRING_QUESTION,
    });
    assert.equal(pyRun.allPassed, true, `Python Run Code failed: ${JSON.stringify(pyRun)}`);
    assert.equal(pyRun.passedTestCases, 2);

    const javaSubmit = await runFullEvaluationSuite({
      code: javaReorganizeSolution,
      language: "java",
      questionKey: REORGANIZE_STRING_QUESTION.questionKey,
      sessionQuestion: REORGANIZE_STRING_QUESTION,
    });
    assert.equal(javaSubmit.allPassed, true, `Java Submit failed: ${JSON.stringify(javaSubmit)}`);
    assert.equal(javaSubmit.totalTestCases, 3);
    assert.equal(javaSubmit.passedTestCases, 3);

    const aiEval = await evaluateCodingSubmission({
      question: REORGANIZE_STRING_QUESTION,
      code: javaReorganizeSolution,
      language: "java",
      executionResult: javaSubmit,
    });
    assert.equal(aiEval.correctnessScore, 40);
    assert.ok((aiEval.overallScore ?? 0) >= 70);
  });
});
