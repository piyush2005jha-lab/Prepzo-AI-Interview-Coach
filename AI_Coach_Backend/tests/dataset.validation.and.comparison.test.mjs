import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateTestCaseOutput,
  resolveEvaluationStrategy,
} from "../src/services/outputEvaluator.service.js";
import { runPublicTestCases } from "../src/services/codeExecution.service.js";
import {
  generateInputOutputFormatsFromMetadata,
  htmlToCleanProblemMarkdown,
  hasMissingConditionBullets,
  isTruncatedInputFormat,
  validateQuestionRecord,
} from "../src/services/datasetValidation.service.js";
import { buildDsaSafeMongoFilter } from "../src/services/dsaQuestionValidator.service.js";
import { analyzeSubmissionIntegrity } from "../src/services/evaluation/behavioralIntegrity.service.js";
import { evaluateSubmission } from "../src/services/evaluation/centralEvaluationPipeline.service.js";
import {
  getPacificDayKey,
  isModelAvailable,
  recordModelTokenUsage,
  resetGeminiQuotaState,
} from "../src/services/ai/geminiModelRegistry.service.js";

const LC336_QUESTION = {
  externalId: "DSA-LC-336",
  questionKey: "dsa_lc_336",
  questionText: "Palindrome Pairs",
  category: "Data Structures & Algorithms",
  questionType: "coding",
  difficulty: "Hard",
  evaluationStrategy: "unordered_outer_ordered_inner",
  orderInsensitive: true,
  description:
    "You are given a 0-indexed array of unique strings words.\nA palindrome pair is a pair of integers (i, j) such that:\n- 0 <= i, j < words.length,\n- i != j, and\n- words[i] + words[j] is a palindrome.\nReturn an array of all the palindrome pairs of words.",
  functionSignatures: {
    java: "public List<List<Integer>> palindromePairs(String[] words)",
    python: "def palindromePairs(self, words: List[str]) -> List[List[int]]:",
  },
  starterCode: {
    java: "class Solution {\n    public List<List<Integer>> palindromePairs(String[] words) {\n        return new ArrayList<>();\n    }\n}",
    cpp: "class Solution {\npublic:\n    vector<vector<int>> palindromePairs(vector<string>& words) {\n        return {};\n    }\n};",
    python: "class Solution:\n    def palindromePairs(self, words: List[str]) -> List[List[int]]:\n        pass\n",
    javascript: "var palindromePairs = function(words) {\n    return [];\n};",
  },
  testCases: [
    {
      id: "sample-1",
      input: 'words = ["abcd","dcba","lls","s","sssll"]',
      expectedOutput: "[[0,1],[1,0],[3,2],[2,4]]",
      isHidden: false,
    },
    {
      id: "sample-2",
      input: 'words = ["bat","tab","cat"]',
      expectedOutput: "[[0,1],[1,0]]",
      isHidden: false,
    },
    {
      id: "sample-3",
      input: 'words = ["a",""]',
      expectedOutput: "[[0,1],[1,0]]",
      isHidden: false,
    },
  ],
};

describe("Platform-Wide Dataset Validation, Metadata Formatting & Output Comparison", () => {
  it("1. LC 336 Palindrome Pairs: unordered_outer_ordered_inner accepts different outer order but rejects swapped inner pair", () => {
    const strat = resolveEvaluationStrategy(LC336_QUESTION, { returnType: "nested_array" });
    assert.equal(strat.strategy, "unordered_outer_ordered_inner");

    // Different outer order of valid pairs -> MUST PASS
    const passRes = evaluateTestCaseOutput({
      rawActual: "[[1,0],[0,1],[3,2],[2,4]]",
      rawExpected: "[[0,1],[1,0],[3,2],[2,4]]",
      rawInput: LC336_QUESTION.testCases[0].input,
      question: LC336_QUESTION,
      language: "java",
    });
    assert.equal(passRes.passed, true);
    assert.equal(passRes.strategy, "unordered_outer_ordered_inner");

    // Swapped inner pair [2,3] instead of [3,2] -> MUST FAIL (inner order matters!)
    const failInnerRes = evaluateTestCaseOutput({
      rawActual: "[[1,0],[0,1],[2,3],[2,4]]",
      rawExpected: "[[0,1],[1,0],[3,2],[2,4]]",
      rawInput: LC336_QUESTION.testCases[0].input,
      question: LC336_QUESTION,
      language: "java",
    });
    assert.equal(failInnerRes.passed, false);
  });

  it("2. End-to-end Python execution of LC 336 returning reversed outer order passes, and wrong solution fails", async () => {
    const validPythonDiffOrder = `class Solution:
    def palindromePairs(self, words):
        res = []
        n = len(words)
        for i in range(n - 1, -1, -1):
            for j in range(n - 1, -1, -1):
                if i != j:
                    s = words[i] + words[j]
                    if s == s[::-1]:
                        res.append([i, j])
        return res
`;
    const runPass = await runPublicTestCases({
      code: validPythonDiffOrder,
      language: "python",
      question: LC336_QUESTION,
    });
    assert.equal(runPass.success, true);
    assert.equal(runPass.allPassed, true);
    assert.equal(runPass.passedTestCases, 3);

    const wrongPython = `class Solution:
    def palindromePairs(self, words):
        return [[0, 0]]
`;
    const runFail = await runPublicTestCases({
      code: wrongPython,
      language: "python",
      question: LC336_QUESTION,
    });
    assert.equal(runFail.allPassed, false);
    assert.equal(runFail.passedTestCases, 0);
  });

  it("3. Strict-order problems (level order / lexicographical) are NOT sorted and reject wrong ordering", () => {
    const levelOrderQ = {
      questionText: "Binary Tree Level Order Traversal",
      description: "Given the root of a binary tree, return the level order traversal of its nodes' values.",
      functionSignatures: { java: "public List<List<Integer>> levelOrder(TreeNode root)" },
    };
    const strat = resolveEvaluationStrategy(levelOrderQ, { returnType: "nested_array" });
    assert.equal(strat.strategy, "ordered_collection");

    const wrongOrder = evaluateTestCaseOutput({
      rawActual: "[[15,7],[9,20],[3]]",
      rawExpected: "[[3],[9,20],[15,7]]",
      question: levelOrderQ,
      language: "java",
    });
    assert.equal(wrongOrder.passed, false);
  });

  it("4. Metadata-driven input/output format generator eliminates comma-split truncation for arrays, trees, and multi-params", () => {
    const jobSchedIo = generateInputOutputFormatsFromMetadata({
      functionSignatures: {
        java: "public int jobScheduling(int[] startTime, int[] endTime, int[] profit)",
      },
    });
    assert.equal(isTruncatedInputFormat(jobSchedIo.inputFormat), false);
    assert.match(jobSchedIo.inputFormat, /startTime/);
    assert.match(jobSchedIo.inputFormat, /endTime/);
    assert.match(jobSchedIo.inputFormat, /profit/);
    assert.equal(jobSchedIo.outputFormat, "Returns: integer");

    const treeIo = generateInputOutputFormatsFromMetadata({
      functionSignatures: {
        java: "public List<Integer> largestValues(TreeNode root)",
      },
    });
    assert.match(treeIo.inputFormat, /TreeNode/);
    assert.match(treeIo.outputFormat, /List<Integer>/);

    assert.equal(isTruncatedInputFormat("Input: root = [1"), true);
    assert.equal(isTruncatedInputFormat("Input: startTime = [1"), true);
  });

  it("5. HTML-to-Markdown preserves <ul><li> conditions and validator quarantines broken/misclassified questions", () => {
    const html = "<p>A pair (i, j) such that:</p><ul><li><code>0 &lt;= i &lt; n</code></li><li><code>i != j</code></li></ul>";
    const md = htmlToCleanProblemMarkdown(html);
    assert.ok(md.includes("- `0 <= i < n`"));
    assert.ok(md.includes("- `i != j`"));
    assert.equal(hasMissingConditionBullets(md), false);

    const brokenDesc = "A palindrome pair is a pair of integers (i, j) such that:\nReturn an array of all pairs.";
    assert.equal(hasMissingConditionBullets(brokenDesc), true);

    const validRes = validateQuestionRecord({
      ...LC336_QUESTION,
      inputFormat: "Parameters: words (array of strings (String[]))",
      outputFormat: "Returns: nested list of integers (List<List<Integer>>)",
    });
    assert.equal(validRes.validationStatus, "validated");

    const quarantinedRes = validateQuestionRecord({
      ...LC336_QUESTION,
      description: brokenDesc,
      inputFormat: "Input: words = [\"abcd\"",
    });
    assert.equal(quarantinedRes.validationStatus, "quarantined");
    assert.ok(quarantinedRes.issues.length >= 2);
  });

  it("6. buildDsaSafeMongoFilter permanently enforces validated-only selection", () => {
    const filter = buildDsaSafeMongoFilter();
    assert.equal(filter.validationStatus, "validated");
  });

  it("7. Multi-method stateful class-design harness executes LRUCache constructor + sequential methods with state persistence", async () => {
    const lruQuestion = {
      externalId: "DSA-LC-146",
      questionKey: "dsa_lc_146_lru",
      questionText: "LRU Cache",
      category: "Data Structures & Algorithms",
      questionType: "coding",
      evaluationStrategy: "ordered_collection",
      starterCode: {
        python: "class LRUCache:\n    def __init__(self, capacity: int):\n        pass\n",
      },
      testCases: [
        {
          id: "lru-1",
          input: '["LRUCache","put","put","get","put","get","put","get","get","get"]\n[[2],[1,1],[2,2],[1],[3,3],[2],[4,4],[1],[3],[4]]',
          expectedOutput: "[null,null,null,1,null,-1,null,-1,3,4]",
          isHidden: false,
        },
      ],
    };

    const lruCode = `class LRUCache:
    def __init__(self, capacity: int):
        self.cap = capacity
        self.cache = OrderedDict()

    def get(self, key: int) -> int:
        if key not in self.cache:
            return -1
        self.cache.move_to_end(key)
        return self.cache[key]

    def put(self, key: int, value: int) -> None:
        if key in self.cache:
            self.cache.move_to_end(key)
        self.cache[key] = value
        if len(self.cache) > self.cap:
            self.cache.popitem(last=False)
`;
    const res = await runPublicTestCases({
      code: lruCode,
      language: "python",
      question: lruQuestion,
    });
    assert.equal(res.success, true);
    assert.equal(res.allPassed, true);
    assert.equal(res.passedTestCases, 1);
  });

  it("8. In-place void modification (Rotate Image) and in-place 'k, nums = [...]' expected output deserialize & pass", async () => {
    const rotateQ = {
      externalId: "DSA-LC-48",
      questionText: "Rotate Image",
      category: "Data Structures & Algorithms",
      questionType: "coding",
      evaluationStrategy: "in_place",
      functionSignatures: { python: "def rotate(self, matrix: List[List[int]]) -> None:" },
      testCases: [
        {
          id: "rot-1",
          input: "matrix = [[1,2,3],[4,5,6],[7,8,9]]",
          expectedOutput: "[[7,4,1],[8,5,2],[9,6,3]]",
          isHidden: false,
        },
      ],
    };
    const rotateCode = `class Solution:
    def rotate(self, matrix: List[List[int]]) -> None:
        matrix[:] = [list(row) for row in zip(*matrix[::-1])]
`;
    const rotRes = await runPublicTestCases({ code: rotateCode, language: "python", question: rotateQ });
    assert.equal(rotRes.success, true);
    assert.equal(rotRes.allPassed, true);

    // LeetCode in-place integer return format "2, nums = [1,2,_]"
    const kRes = evaluateTestCaseOutput({
      rawActual: "2",
      rawExpected: "2, nums = [1,2,_]",
      question: { functionSignatures: { java: "public int removeDuplicates(int[] nums)" } },
      language: "java",
    });
    assert.equal(kRes.passed, true);
  });

  it("9. Execution infrastructure error (OS_POLICY_RESTRICTED) fails explicitly without assigning a candidate score", async () => {
    const out = await evaluateSubmission({
      answerType: "coding",
      language: "cpp",
      question: LC336_QUESTION,
      code: "class Solution { public: int solve() { return 1; } };",
      executionResult: {
        success: false,
        isOsBlocked: true,
        executionStatus: "OS_POLICY_RESTRICTED",
        message: "Host OS blocked native C++ binary execution.",
        passedTestCases: 0,
        failedTestCases: 2,
        totalTestCases: 2,
      },
      skipSandboxExecution: true,
    });
    assert.equal(out.ok, false);
    assert.equal(out.errorCategory, "execution_infrastructure_error");
    assert.equal(out.evaluation, null);
  });

  it("10. Gemini quota uses America/Los_Angeles midnight (PST & PDT DST-aware) and enforces TPM limits", () => {
    resetGeminiQuotaState();
    // 2026-07-15T06:30:00Z is 2026-07-14 23:30 PDT (America/Los_Angeles) -> still July 14!
    assert.equal(getPacificDayKey(Date.parse("2026-07-15T06:30:00Z")), "2026-07-14");
    // 2026-07-15T07:30:00Z is 2026-07-15 00:30 PDT -> rolled over to July 15!
    assert.equal(getPacificDayKey(Date.parse("2026-07-15T07:30:00Z")), "2026-07-15");
    // 2026-01-15T07:30:00Z is 2026-01-14 23:30 PST (standard time, UTC-8) -> still Jan 14!
    assert.equal(getPacificDayKey(Date.parse("2026-01-15T07:30:00Z")), "2026-01-14");
    // 2026-01-15T08:30:00Z is 2026-01-15 00:30 PST -> rolled over to Jan 15!
    assert.equal(getPacificDayKey(Date.parse("2026-01-15T08:30:00Z")), "2026-01-15");

    // TPM limit enforcement (250K TPM default on gemini-3.5-flash-lite)
    assert.equal(isModelAvailable("gemini-3.5-flash-lite", Date.now(), 2000), true);
    recordModelTokenUsage("gemini-3.5-flash-lite", { promptTokenCount: 200000, candidatesTokenCount: 49500, totalTokenCount: 249500 });
    assert.equal(isModelAvailable("gemini-3.5-flash-lite", Date.now(), 2000), false);
    resetGeminiQuotaState();
  });

  it("11. Plagiarism engine automatically uses persisted language-specific referenceSolutions (Java exact + renamed copy)", async () => {
    const javaRef = `class Solution {
    public List<List<Integer>> palindromePairs(String[] words) {
        List<List<Integer>> ans = new ArrayList<>();
        Map<String, Integer> map = new HashMap<>();
        for (int i = 0; i < words.length; ++i)
            map.put(new StringBuilder(words[i]).reverse().toString(), i);
        for (int i = 0; i < words.length; ++i) {
            String word = words[i];
            if (map.containsKey("") && map.get("") != i && isPalindrome(word))
                ans.add(Arrays.asList(i, map.get("")));
            for (int j = 1; j <= word.length(); ++j) {
                String l = word.substring(0, j);
                String r = word.substring(j);
                if (map.containsKey(l) && map.get(l) != i && isPalindrome(r))
                    ans.add(Arrays.asList(i, map.get(l)));
                if (map.containsKey(r) && map.get(r) != i && isPalindrome(l))
                    ans.add(Arrays.asList(map.get(r), i));
            }
        }
        return ans;
    }
    private boolean isPalindrome(String s) {
        int l = 0, r = s.length() - 1;
        while (l < r) if (s.charAt(l++) != s.charAt(r--)) return false;
        return true;
    }
}`;
    const renamedJava = javaRef.replace(/\bans\b/g, "resultList").replace(/\bmap\b/g, "revLookup").replace(/\bword\b/g, "currStr");
    const qWithRef = {
      ...LC336_QUESTION,
      referenceSolutions: { java: javaRef },
    };

    const integ = await analyzeSubmissionIntegrity({
      answerType: "coding",
      code: renamedJava,
      language: "java",
      question: qWithRef,
      telemetry: { consentGiven: true, pasteEvents: 1, manualTypedChars: 10, pastePercentage: 95 },
      registerInStore: false,
    });
    assert.equal(integ.integrityRiskLevel, "HIGH");
    assert.equal(integ.measuredPlagiarismSimilarity, 100);
    assert.equal(integ.similarityBreakdown.exactHashMatch, true);
    assert.equal(integ.similarityBreakdown.matchedReference.sourceProvenance, "verified_reference_corpus");
  });
});
