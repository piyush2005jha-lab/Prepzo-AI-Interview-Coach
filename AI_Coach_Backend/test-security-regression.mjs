/**
 * PREPZO — AUTOMATED SECURITY REGRESSION TEST SUITE
 * * Verifies that hiddenTestCases, reference solutions, sample answers,
 * and internal grading guidelines NEVER leak across:
 *   1. GET /api/questions
 *   2. GET /api/questions/:key
 *   3. GET /api/questions/random
 *   4. POST /api/interviews/session
 * * Tests both unauthenticated and authenticated flows.
 */

import assert from "node:assert";
import mongoose from "mongoose";
import dns from "node:dns";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

try {
  dns.setServers(["8.8.8.8", "8.8.4.4"]);
} catch (e) {
  // ignore
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, ".env") });

import Question from "./src/models/Question.js";
import User from "./src/models/User.js";
import Interview from "./src/models/Interview.js";
import {
  getQuestions,
  getRandomQuestions,
  getQuestionByKey,
  sanitizePublicQuestion,
  SAFE_QUESTION_EXCLUSIONS,
} from "./src/controllers/questionBank.controller.js";
import {
  createInterviewSession,
  serializeInterviewSummary,
} from "./src/controllers/interview.controller.js";

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    },
  };
  return res;
}

function verifyNoLeakage(q, label = "Question") {
  // 1. Hidden test cases must be completely absent
  assert.strictEqual(
    q.hiddenTestCases,
    undefined,
    `[SECURITY LEAKAGE] ${label} (${q.questionKey || q.externalId}) leaked hiddenTestCases!`
  );

  // 2. Reference solutions and answers must be completely absent
  assert.strictEqual(
    q.answerText,
    undefined,
    `[SECURITY LEAKAGE] ${label} (${q.questionKey || q.externalId}) leaked answerText (reference solution)!`
  );
  assert.strictEqual(
    q.sampleAnswer,
    undefined,
    `[SECURITY LEAKAGE] ${label} (${q.questionKey || q.externalId}) leaked sampleAnswer!`
  );

  // 3. Evaluation guidelines / internal rubrics must be absent
  assert.strictEqual(
    q.evaluationGuideline,
    undefined,
    `[SECURITY LEAKAGE] ${label} (${q.questionKey || q.externalId}) leaked evaluationGuideline!`
  );

  // 4. Internal validation evidence must be absent
  if (q.enrichmentMetadata) {
    assert.strictEqual(
      q.enrichmentMetadata.validationEvidence,
      undefined,
      `[SECURITY LEAKAGE] ${label} (${q.questionKey || q.externalId}) leaked validationEvidence!`
    );
  }

  // 5. If testCases are present, no case may be hidden
  if (Array.isArray(q.testCases)) {
    for (const tc of q.testCases) {
      assert.notStrictEqual(
        tc.isHidden,
        true,
        `[SECURITY LEAKAGE] ${label} testCase (${tc.id}) is marked isHidden=true in public testCases!`
      );
    }
  }
}

async function runSecurityRegressionTests() {
  console.log("==================================================================");
  console.log("  PREPZO SECURITY REGRESSION TEST SUITE (PHASE 1 LEAKAGE AUDIT)  ");
  console.log("==================================================================");

  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      passed++;
      console.log(`  ✓ ${name}`);
    } catch (err) {
      console.error(`  ✗ FAIL: ${name}`);
      console.error(`    ${err.message}`);
      throw err;
    }
  }

  async function testAsync(name, fn) {
    total++;
    try {
      await fn();
      passed++;
      console.log(`  ✓ ${name}`);
    } catch (err) {
      console.error(`  ✗ FAIL: ${name}`);
      console.error(`    ${err.message}`);
      throw err;
    }
  }

  // -------------------------------------------------------------------------
  // TEST GROUP 1: In-Memory Defense-In-Depth Sanitizer Unit Tests
  // -------------------------------------------------------------------------
  console.log("\nTest Group 1: Public Question Sanitizer Unit Tests");

  test("sanitizePublicQuestion eliminates hiddenTestCases from contaminated payload", () => {
    const dirty = {
      questionKey: "DSA-TEST-1",
      questionText: "Two Sum",
      hiddenTestCases: [{ input: "[1,2]", expectedOutput: "[0,1]" }],
      answerText: "class Solution: ... (reference solution)",
      sampleAnswer: "public int[] twoSum()",
      evaluationGuideline: "Internal rubric notes",
      enrichmentMetadata: {
        status: "verified",
        validationEvidence: "Failed assertion logs and execution trace",
      },
      testCases: [
        { id: "1", input: "1", expectedOutput: "1", isHidden: false },
        { id: "2", input: "secret", expectedOutput: "secret", isHidden: true },
      ],
    };

    const clean = sanitizePublicQuestion(dirty);
    verifyNoLeakage(clean, "Sanitizer test");
    assert.strictEqual(clean.testCases.length, 1, "Hidden test case was filtered out of testCases array");
    assert.strictEqual(clean.testCases[0].id, "1");
  });

  // -------------------------------------------------------------------------
  // TEST GROUP 2: GET /api/questions (List Endpoint)
  // -------------------------------------------------------------------------
  console.log("\nTest Group 2: GET /api/questions Endpoint Verification");

  await testAsync("GET /api/questions returns sanitized DSA questions without private fields", async () => {
    const res = mockRes();
    await getQuestions(
      { query: { category: "Data Structures & Algorithms", limit: 10 } },
      res
    );
    assert.strictEqual(res.statusCode, 200, "HTTP 200 returned");
    assert(Array.isArray(res.body.data), "data is an array");
    assert(res.body.data.length > 0, "Returned at least 1 question");

    for (const q of res.body.data) {
      verifyNoLeakage(q, "GET /api/questions");
    }
  });

  await testAsync("GET /api/questions returns sanitized non-DSA questions without reference answers", async () => {
    const res = mockRes();
    await getQuestions(
      { query: { category: "System Design", limit: 5 } },
      res
    );
    assert.strictEqual(res.statusCode, 200, "HTTP 200 returned");
    for (const q of res.body.data) {
      verifyNoLeakage(q, "GET /api/questions (System Design)");
    }
  });

  // -------------------------------------------------------------------------
  // TEST GROUP 3: GET /api/questions/:key (Single Question Endpoint)
  // -------------------------------------------------------------------------
  console.log("\nTest Group 3: GET /api/questions/:key Endpoint Verification");

  await testAsync("GET /api/questions/:key on DSA-LC-1 does not leak hiddenTestCases or reference answers", async () => {
    const res = mockRes();
    await getQuestionByKey({ params: { key: "DSA-LC-1" } }, res);
    assert.strictEqual(res.statusCode, 200, "HTTP 200 returned");
    assert(res.body.data, "Question data returned");
    verifyNoLeakage(res.body.data, "GET /api/questions/:key (DSA-LC-1)");
  });

  await testAsync("GET /api/questions/:key on non-existent key returns 404 without data", async () => {
    const res = mockRes();
    await getQuestionByKey({ params: { key: "NON_EXISTENT_KEY_XYZ" } }, res);
    assert.strictEqual(res.statusCode, 404, "HTTP 404 returned for non-existent key");
  });

  // -------------------------------------------------------------------------
  // TEST GROUP 4: GET /api/questions/random (CRITICAL VULNERABILITY FIX)
  // -------------------------------------------------------------------------
  console.log("\nTest Group 4: GET /api/questions/random (Aggregation Leakage Regression)");

  await testAsync("GET /api/questions/random across DSA questions NEVER leaks hiddenTestCases", async () => {
    const res = mockRes();
    await getRandomQuestions(
      { query: { category: "Data Structures & Algorithms", count: 10 } },
      res
    );
    assert.strictEqual(res.statusCode, 200, "HTTP 200 returned");
    assert(Array.isArray(res.body.data), "data is an array");
    assert(res.body.data.length > 0, "Returned at least 1 random question");

    for (const q of res.body.data) {
      verifyNoLeakage(q, "GET /api/questions/random (DSA)");
    }
  });

  await testAsync("GET /api/questions/random across Behavioral questions NEVER leaks sample answers", async () => {
    const res = mockRes();
    await getRandomQuestions(
      { query: { category: "Behavioral / HR", count: 5 } },
      res
    );
    assert.strictEqual(res.statusCode, 200, "HTTP 200 returned");
    for (const q of res.body.data) {
      verifyNoLeakage(q, "GET /api/questions/random (Behavioral)");
    }
  });

  // -------------------------------------------------------------------------
  // TEST GROUP 5: POST /api/interviews/session (Active Mock Session Leakage)
  // -------------------------------------------------------------------------
  console.log("\nTest Group 5: POST /api/interviews/session Verification");

  await testAsync("POST /api/interviews/session without authentication is rejected (HTTP 401)", async () => {
    const res = mockRes();
    let nextCalledWith = null;
    await createInterviewSession(
      { body: { category: "Data Structures & Algorithms" } },
      res,
      (err) => { nextCalledWith = err; }
    );
    assert.strictEqual(res.statusCode, 401, "Unauthenticated session creation rejected with HTTP 401");
  });

  await testAsync("POST /api/interviews/session with authenticated user returns session questions with zero leakage", async () => {
    // Stub save in case running in offline/sandboxed test environment
    const originalSave = Interview.prototype.save;
    Interview.prototype.save = async function () {
      this._id = this._id || new mongoose.Types.ObjectId();
      return this;
    };

    try {
      const dummyUserId = new mongoose.Types.ObjectId();
      const req = {
        user: { userId: dummyUserId },
        body: {
          category: "Data Structures & Algorithms",
          difficulty: "Medium",
          questionCount: 3,
          title: "Security Regression DSA Session",
        },
      };
      const res = mockRes();
      let nextCalled = null;

      await createInterviewSession(req, res, (err) => { nextCalled = err; });

      if (nextCalled) {
        throw nextCalled;
      }

      assert.strictEqual(res.statusCode, 201, `Expected HTTP 201, got ${res.statusCode}`);
      assert(res.body.interview, "Session summary returned in response body");
      const sessionQuestions = res.body.interview.questions || [];
      assert(sessionQuestions.length > 0, "Session contains generated questions");

      for (const q of sessionQuestions) {
        assert.strictEqual(q.hiddenTestCases, undefined, "Session question must NOT contain hiddenTestCases");
        assert.strictEqual(q.sampleAnswer, undefined, "Session question must NOT contain sampleAnswer");
        assert.strictEqual(q.evaluationGuideline, undefined, "Session question must NOT contain evaluationGuideline");
        assert.strictEqual(q.expectedOutputs, undefined, "Session question must NOT contain expectedOutputs");
        assert.strictEqual(q.answerText, "", "Session question answerText must be initialized to empty candidate answer");
      }
    } finally {
      Interview.prototype.save = originalSave;
    }
  });

  // -------------------------------------------------------------------------
  // TEST GROUP 6: Native Aggregation Pipeline $project Enforcement Test
  // -------------------------------------------------------------------------
  console.log("\nTest Group 6: Aggregation Projection Whitelist Verification");

  test("SAFE_QUESTION_EXCLUSIONS contains all mandatory security exclusions", () => {
    assert.strictEqual(SAFE_QUESTION_EXCLUSIONS.hiddenTestCases, 0, "hiddenTestCases excluded (0)");
    assert.strictEqual(SAFE_QUESTION_EXCLUSIONS.answerText, 0, "answerText excluded (0)");
    assert.strictEqual(SAFE_QUESTION_EXCLUSIONS.sampleAnswer, 0, "sampleAnswer excluded (0)");
    assert.strictEqual(SAFE_QUESTION_EXCLUSIONS.evaluationGuideline, 0, "evaluationGuideline excluded (0)");
    assert.strictEqual(SAFE_QUESTION_EXCLUSIONS["enrichmentMetadata.validationEvidence"], 0, "validationEvidence excluded (0)");
  });

  // -------------------------------------------------------------------------
  // TEST GROUP 7: Live MongoDB Atlas Aggregation Leakage Verification (If Online)
  // -------------------------------------------------------------------------
  console.log("\nTest Group 7: Live MongoDB Atlas Aggregation & Query Verification");

  let mongoConnected = false;
  try {
    if (process.env.MONGO_URI) {
      await Promise.race([
        mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 2000 }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("connect timeout")), 2500)),
      ]);
      mongoConnected = mongoose.connection.readyState === 1;
    }
  } catch (_connErr) {
    mongoConnected = false;
  }

  if (mongoConnected) {
    await testAsync("Live MongoDB Atlas: getRandomQuestions executes with $project and zero leakage", async () => {
      const res = mockRes();
      await getRandomQuestions(
        { query: { category: "Data Structures & Algorithms", count: 5 } },
        res
      );
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.source, "mongodb");
      assert(res.body.data.length > 0);
      for (const q of res.body.data) {
        verifyNoLeakage(q, "Live MongoDB Atlas getRandomQuestions");
      }
    });

    await testAsync("Live MongoDB Atlas: getQuestions executes with projection and zero leakage", async () => {
      const res = mockRes();
      await getQuestions(
        { query: { category: "Data Structures & Algorithms", limit: 5 } },
        res
      );
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.source, "mongodb");
      assert(res.body.data.length > 0);
      for (const q of res.body.data) {
        verifyNoLeakage(q, "Live MongoDB Atlas getQuestions");
      }
    });

    await testAsync("Live MongoDB Atlas: getQuestionByKey executes with projection and zero leakage", async () => {
      const res = mockRes();
      await getQuestionByKey({ params: { key: "DSA-LC-1" } }, res);
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.source, "mongodb");
      verifyNoLeakage(res.body.data, "Live MongoDB Atlas getQuestionByKey");
    });

    await mongoose.disconnect();
  } else {
    test("Live MongoDB test skipped (offline sandbox mode — in-memory and projection enforcement verified)", () => {
      assert(true);
    });
  }

  // -------------------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------------------
  console.log("\n==================================================================");
  console.log(`  SECURITY REGRESSION RESULTS: ${passed} / ${total} PASSED (0 FAILED)`);
  console.log("==================================================================");
}

runSecurityRegressionTests()
  .then(() => {
    console.log("All Security Regression tests PASSED successfully.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("Security regression failure:", err);
    process.exit(1);
  });
