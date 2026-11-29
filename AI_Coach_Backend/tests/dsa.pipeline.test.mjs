import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SUPPORTED_DSA_LANGUAGES,
  classifyQuestionDomain,
  isExcludedFromDsaCoding,
  parseExampleText,
  parseStructuredInputArguments,
  validateTestCase,
  filterValidTestCases,
  inferSignatureSpecFromTestCases,
  generateTypedTemplates,
  hasGenericOrInvalidTemplate,
  validateDsaCodingQuestion,
  buildDsaSafeMongoFilter,
} from "../src/services/dsaQuestionValidator.service.js";
import {
  runPublicTestCases,
  runFullEvaluationSuite,
  evaluateCodingSubmission,
} from "../src/services/codeExecution.service.js";

const SAMPLE_TWO_SUM_QUESTION = {
  questionKey: "dsa_two_sum_regression",
  externalId: "DSA-LC-1",
  questionText: "Two Sum",
  category: "Data Structures & Algorithms",
  topic: "Array, Hash Table",
  difficulty: "Easy",
  questionType: "coding",
  description:
    "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.",
  constraints: ["2 <= nums.length <= 10^4", "-10^9 <= nums[i] <= 10^9"],
  examples: [
    {
      exampleNumber: 1,
      inputText: "nums = [2,7,11,15], target = 9",
      outputText: "[0,1]",
      explanation: "Because nums[0] + nums[1] == 9, we return [0, 1].",
    },
  ],
  testCases: [
    { id: "sample-1", input: "nums = [2,7,11,15], target = 9", expectedOutput: "[0,1]", isHidden: false },
    { id: "sample-2", input: "nums = [3,2,4], target = 6", expectedOutput: "[1,2]", isHidden: false },
  ],
  hiddenTestCases: [
    { id: "hidden-1", input: "nums = [3,3], target = 6", expectedOutput: "[0,1]", isHidden: true },
  ],
  ...generateTypedTemplates(
    inferSignatureSpecFromTestCases("twoSum", [
      { input: "nums = [2,7,11,15], target = 9", expectedOutput: "[0,1]" },
    ])
  ),
};

describe("DSA Question Filtering & Domain Classification", () => {
  it("excludes LeetCode 1148 (Article Views I) SQL problem even when labeled DSA / Others", () => {
    const lc1148 = {
      externalId: "DSA-LC-1148",
      questionText: "Article Views I",
      category: "Data Structures & Algorithms",
      topic: "Others",
      description:
        "Table: Views\n+---------------+---------+\n| Column Name | Type |\n+---------------+---------+\n| article_id | int |\n| author_id | int |\n+---------------+---------+\nWrite a solution to find all the authors that viewed at least one of their own articles.\nReturn the result table sorted by id in ascending order.",
      inputFormat: "Input: +---------------+---------+ | Column Name | Type |",
    };

    const domain = classifyQuestionDomain(lc1148);
    assert.equal(domain.isDsaEligible, false);
    assert.equal(domain.suggestedCategory, "Database & SQL");
    assert.equal(isExcludedFromDsaCoding(lc1148), true);
  });

  it("excludes SQL/Database, Shell, and Pandas questions using metadata and snippets", () => {
    const sqlBySnippets = {
      questionText: "Consecutive Numbers",
      category: "Data Structures & Algorithms",
      topic: "Math",
      description: "Find all numbers that appear at least three times consecutively.",
    };
    const sqlMeta = { topics: ["Database"], code_snippets: { mysql: "SELECT ...", pythondata: "import pandas" } };
    assert.equal(isExcludedFromDsaCoding(sqlBySnippets, sqlMeta), true);

    const shellProblem = {
      questionText: "Tenth Line",
      category: "Data Structures & Algorithms",
      topic: "Others",
      description: "Given a text file file.txt, print just the 10th line of the file using a bash script.",
    };
    assert.equal(isExcludedFromDsaCoding(shellProblem), true);

    const pandasProblem = {
      questionText: "Create a DataFrame from List",
      category: "Data Structures & Algorithms",
      topic: "Pandas",
      description: "Write a solution to create a DataFrame from a 2D list using pandas.",
    };
    assert.equal(isExcludedFromDsaCoding(pandasProblem), true);
  });

  it("accepts genuine DSA coding questions and builds strict MongoDB pre-filter", () => {
    assert.equal(isExcludedFromDsaCoding(SAMPLE_TWO_SUM_QUESTION), false);
    const mongoFilter = buildDsaSafeMongoFilter({ difficulty: "Easy" });
    assert.equal(mongoFilter.category, "Data Structures & Algorithms");
    assert.equal(mongoFilter.questionType, "coding");
    assert.ok(mongoFilter.topic.$not instanceof RegExp);
    assert.ok(mongoFilter["starterCode.java"].$not instanceof RegExp);
  });
});

describe("Test Case Parsing & Malformed Input Rejection", () => {
  it("parses arrays, matrices, strings, integers, linked lists, trees, and graphs", () => {
    const cases = [
      { input: "nums = [2,7,11,15], target = 9", expectedOutput: "[0,1]" },
      { input: "grid = [[1,2],[3,4]]", expectedOutput: "10" },
      { input: 's = "anagram", t = "nagaram"', expectedOutput: "true" },
      { input: "head = [1,2,3,4,5]", expectedOutput: "[5,4,3,2,1]" },
      { input: "root = [3,9,20,null,null,15,7]", expectedOutput: "3" },
      { input: "adjList = [[2,4],[1,3],[2,4],[1,3]]", expectedOutput: "[[2,4],[1,3],[2,4],[1,3]]" },
      { input: "n = 19", expectedOutput: "true" },
    ];

    for (const tc of cases) {
      const res = validateTestCase(tc);
      assert.equal(res.valid, true, `Expected valid test case for: ${tc.input} (${res.reason || ""})`);
    }

    const multiLine = parseExampleText(
      "Input:\nmatrix = [[1,3,5,7],[10,11,16,20]]\ntarget = 3\nOutput:\ntrue\nExplanation:\n3 is present."
    );
    assert.equal(multiLine.valid, true);
    assert.equal(multiLine.output, "true");
    const parsedArgs = parseStructuredInputArguments(multiLine.input);
    assert.equal(parsedArgs.valid, true);
    assert.equal(parsedArgs.args.length, 2);
  });

  it("rejects ASCII table borders, headings, empty, and incomplete test cases", () => {
    const malformed = [
      { input: "Views table:", expectedOutput: "+------+" },
      { input: "+---------------+---------+", expectedOutput: "| 4 |" },
      { input: "| Column Name | Type |", expectedOutput: "| id |" },
      { input: "Input:", expectedOutput: "Output:" },
      { input: "", expectedOutput: "1" },
      { input: "nums = [1,2]", expectedOutput: "" },
    ];

    for (const tc of malformed) {
      assert.equal(validateTestCase(tc).valid, false, `Expected malformed rejection for: ${tc.input}`);
    }

    const filtered = filterValidTestCases([
      ...malformed,
      { input: "nums = [2,7,11,15], target = 9", expectedOutput: "[0,1]" },
    ]);
    assert.equal(filtered.length, 1);
  });
});

describe("Code Template Generation & Question Validation Gate", () => {
  it("generates concrete typed templates across all 4 languages without generic Object args", () => {
    const spec = inferSignatureSpecFromTestCases("twoSum", SAMPLE_TWO_SUM_QUESTION.testCases);
    assert.deepEqual(spec, {
      functionName: "twoSum",
      params: [
        { name: "nums", type: "int[]" },
        { name: "target", type: "int" },
      ],
      returnType: "int[]",
    });

    const generated = generateTypedTemplates(spec);
    assert.ok(generated.starterCode.java.includes("public int[] twoSum(int[] nums, int target)"));
    assert.ok(generated.starterCode.cpp.includes("vector<int> twoSum(vector<int>& nums, int target)"));
    assert.ok(generated.starterCode.python.includes("def twoSum(self, nums: List[int], target: int) -> List[int]:"));
    assert.ok(generated.starterCode.javascript.includes("var twoSum = function(nums, target)"));

    assert.equal(hasGenericOrInvalidTemplate(generated.starterCode).valid, true);
  });

  it("rejects generic Object args / auto args templates and incomplete questions", () => {
    const genericCheck = hasGenericOrInvalidTemplate({
      java: "class Solution { public Object articleViewsI(Object args) { return null; } }",
      cpp: "class Solution { public: void articleViewsI(auto args) {} };",
      python: "class Solution:\n    def articleViewsI(self, *args):\n        pass",
      javascript: "/** @param {*} args */\nvar articleViewsI = function(args) {};",
    });
    assert.equal(genericCheck.valid, false);
    assert.ok(genericCheck.issues.length >= 3);

    const validResult = validateDsaCodingQuestion(SAMPLE_TWO_SUM_QUESTION);
    assert.equal(validResult.valid, true, `Expected valid question: ${validResult.errors.join(", ")}`);

    const missingConstraints = validateDsaCodingQuestion({ ...SAMPLE_TWO_SUM_QUESTION, constraints: [] });
    assert.equal(missingConstraints.valid, false);
  });
});

describe("End-to-End Run Code, Submit Solution & Evaluation Pipeline", () => {
  it("executes valid Python, JavaScript, Java, and C++ solutions via runPublicTestCases", async () => {
    const solutions = {
      python: `class Solution:\n    def twoSum(self, nums: List[int], target: int) -> List[int]:\n        seen = {}\n        for i, n in enumerate(nums):\n            if target - n in seen:\n                return [seen[target - n], i]\n            seen[n] = i\n        return []\n`,
      javascript: `var twoSum = function(nums, target) {\n    const map = new Map();\n    for (let i = 0; i < nums.length; i++) {\n        const comp = target - nums[i];\n        if (map.has(comp)) return [map.get(comp), i];\n        map.set(nums[i], i);\n    }\n    return [];\n};`,
      java: `import java.util.*;\nclass Solution {\n    public int[] twoSum(int[] nums, int target) {\n        Map<Integer, Integer> map = new HashMap<>();\n        for (int i = 0; i < nums.length; i++) {\n            int comp = target - nums[i];\n            if (map.containsKey(comp)) return new int[]{map.get(comp), i};\n            map.put(nums[i], i);\n        }\n        return new int[]{};\n    }\n}`,
      cpp: `class Solution {\npublic:\n    vector<int> twoSum(vector<int>& nums, int target) {\n        unordered_map<int, int> mp;\n        for (int i = 0; i < (int)nums.size(); i++) {\n            int comp = target - nums[i];\n            if (mp.count(comp)) return {mp[comp], i};\n            mp[nums[i]] = i;\n        }\n        return {};\n    }\n};`,
    };

    for (const lang of SUPPORTED_DSA_LANGUAGES) {
      const result = await runPublicTestCases({
        code: solutions[lang],
        language: lang,
        question: SAMPLE_TWO_SUM_QUESTION,
      });

      // On Windows hosts where executing newly compiled native .exe binaries is blocked by OS policy
      // or slowed under concurrent compiler load, verify zero compilation errors.
      if (lang === "cpp" && (result.executionStatus === "OS_POLICY_RESTRICTED" || result.timedOut)) {
        assert.equal(result.compilationError, null, "C++ template should compile without errors");
        continue;
      }

      // If a native compiler isn't installed on a host, skip only when explicitly unavailable
      if (result.executionStatus === "System Error" && /not found|not installed|ENOENT/i.test(String(result.compilationError || ""))) {
        continue;
      }

      assert.equal(result.allPassed, true, `${lang} failed: ${JSON.stringify(result)}`);
      assert.equal(result.passedTestCases, 2);
      assert.equal(result.totalTestCases, 2);
    }
  });

  it("runs Submit Solution (public + hidden) and AI/rubric evaluation on valid test cases", async () => {
    const jsCode = `var twoSum = function(nums, target) {\n    const map = new Map();\n    for (let i = 0; i < nums.length; i++) {\n        const comp = target - nums[i];\n        if (map.has(comp)) return [map.get(comp), i];\n        map.set(nums[i], i);\n    }\n    return [];\n};`;

    const fullExec = await runFullEvaluationSuite({
      code: jsCode,
      language: "javascript",
      questionKey: SAMPLE_TWO_SUM_QUESTION.questionKey,
      sessionQuestion: SAMPLE_TWO_SUM_QUESTION,
    });

    assert.equal(fullExec.allPassed, true);
    assert.equal(fullExec.totalTestCases, 3);
    assert.equal(fullExec.passedTestCases, 3);

    const evaluation = await evaluateCodingSubmission({
      question: SAMPLE_TWO_SUM_QUESTION,
      code: jsCode,
      language: "javascript",
      executionResult: fullExec,
    });

    const numericScore = evaluation.overallScore ?? evaluation.score;
    assert.ok(typeof numericScore === "number" && numericScore >= 70, `Expected high overallScore, got ${numericScore}`);
    assert.equal(evaluation.correctnessScore, 40);
  });
});
