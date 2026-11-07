/**
 * PREPZO — Real Database Question Bank & Interview Engine Integration Test Suite
 * Run: node test-interview-question-bank-integration.mjs
 * 
 * Verifies live integration against the actual MongoDB Question collection:
 * 1. System Design session -> 100% System Design questions
 * 2. HR session -> 100% Behavioral questions
 * 3. DSA session -> 100% DSA/Coding questions
 * 4. Software Engineering session -> 100% Software Engineering questions
 * 5. Difficulty and question count filters
 * 6. Deduplication within sessions
 * 7. Refresh persistence (immutable snapshots)
 * 8. Source label provenance accuracy
 */

import dns from "node:dns";
import process from "node:process";
import mongoose from "mongoose";
import dotenv from "dotenv";
import Interview from "./src/models/Interview.js";
import Question from "./src/models/Question.js";
import User from "./src/models/User.js";
import {
  createInterviewSession,
  getInterviewById,
  recordInterview,
  mapToCanonicalCategory,
} from "./src/controllers/interview.controller.js";

dotenv.config();

const dnsServers = (process.env.DNS_SERVERS || "8.8.8.8,8.8.4.4")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
if (dnsServers.length > 0) {
  try {
    dns.setServers(dnsServers);
  } catch (_e) {}
}

let passed = 0;
let failed = 0;

function assert(cond, label) {
  if (cond) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    failed++;
  }
}

function mockRes() {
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

async function run() {
  console.log("==================================================================");
  console.log("  PREPZO QUESTION BANK -> INTERVIEW ENGINE INTEGRATION SUITE      ");
  console.log("==================================================================\n");

  console.log("Connecting to MongoDB Atlas...");
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  console.log(`Connected to database: "${mongoose.connection.name}"\n`);

  // Verify real Question records
  const totalQuestionsInDB = await Question.countDocuments();
  console.log(`[VERIFICATION] Total Questions in MongoDB: ${totalQuestionsInDB}`);
  assert(totalQuestionsInDB >= 7000, `Real database Question collection has ${totalQuestionsInDB} records (>= 7,000)`);

  // Create or retrieve a test user
  let testUser = await User.findOne({ email: "integration.test@prepzo.io" });
  if (!testUser) {
    testUser = await User.create({
      name: "Integration Tester",
      email: "integration.test@prepzo.io",
      password: "TestPassword123!",
      role: "User",
    });
  }
  const testUserId = testUser._id;
  const mockReqUser = { user: { userId: String(testUserId), _id: testUserId, id: String(testUserId) } };

  // =========================================================================
  // TEST 1: System Design Session
  // =========================================================================
  console.log("\n------------------------------------------------------------------");
  console.log("TEST 1: System Design Interview Session");
  console.log("------------------------------------------------------------------");
  {
    const req = {
      ...mockReqUser,
      body: {
        category: "System Design",
        difficulty: "Hard",
        count: 5,
        title: "System Design Mock Session",
      },
    };
    const res = mockRes();
    await createInterviewSession(req, res);

    assert(res.statusCode === 201, "System Design session created successfully (HTTP 201)");
    const session = res.body.interview;
    assert(session.questions.length === 5, `Selected count matches requested: ${session.questions.length} / 5`);
    assert(session.category === "System Design", `Session category is "System Design"`);

    const allSysDesign = session.questions.every((q) => q.category === "System Design");
    assert(allSysDesign, "CRITICAL: Every selected question has category 'System Design'");

    const noBehavioral = session.questions.every((q) => q.questionType !== "behavioral");
    assert(noBehavioral, "CRITICAL: Zero Behavioral questions found in System Design session");

    console.log("\n  Selected System Design Questions in this session:");
    session.questions.forEach((q, idx) => {
      console.log(`    [Q${idx + 1}] ID: ${q.externalId} | Category: ${q.category} | Topic: ${q.topic} | Source: [${q.sourceLabel}]`);
      console.log(`         Prompt: "${q.questionText.slice(0, 85)}..."`);
    });
  }

  // =========================================================================
  // TEST 2: HR / Behavioral Session
  // =========================================================================
  console.log("\n------------------------------------------------------------------");
  console.log("TEST 2: HR / Behavioral Interview Session");
  console.log("------------------------------------------------------------------");
  {
    const req = {
      ...mockReqUser,
      body: {
        category: "HR / Behavioral",
        difficulty: "Mixed",
        count: 5,
        title: "Behavioral STAR Mock Session",
      },
    };
    const res = mockRes();
    await createInterviewSession(req, res);

    assert(res.statusCode === 201, "HR session created successfully (HTTP 201)");
    const session = res.body.interview;
    assert(session.questions.length === 5, `Selected count matches requested: ${session.questions.length} / 5`);
    assert(session.category === "Behavioral / HR", `Session category is "Behavioral / HR"`);

    const allBehavioral = session.questions.every((q) => q.category === "Behavioral / HR");
    assert(allBehavioral, "CRITICAL: Every selected question has category 'Behavioral / HR'");

    const allHaveStar = session.questions.every((q) => q.starCriteria && q.starCriteria.situation);
    assert(allHaveStar, "All HR questions retain STAR criteria metadata");

    const allCuratedLabel = session.questions.every((q) => q.sourceLabel === "PREPZO CURATED");
    assert(allCuratedLabel, "All curated behavioral questions carry 'PREPZO CURATED' source label");

    console.log("\n  Selected HR / Behavioral Questions in this session:");
    session.questions.forEach((q, idx) => {
      console.log(`    [Q${idx + 1}] ID: ${q.externalId} | Category: ${q.category} | Pillar: ${q.topic} | Source: [${q.sourceLabel}]`);
      console.log(`         Prompt: "${q.questionText}"`);
    });
  }

  // =========================================================================
  // TEST 3: DSA / Coding Session
  // =========================================================================
  console.log("\n------------------------------------------------------------------");
  console.log("TEST 3: DSA / Coding Interview Session");
  console.log("------------------------------------------------------------------");
  {
    const req = {
      ...mockReqUser,
      body: {
        category: "DSA / Coding",
        difficulty: "Medium",
        count: 5,
        title: "LeetCode Algorithms Mock",
      },
    };
    const res = mockRes();
    await createInterviewSession(req, res);

    assert(res.statusCode === 201, "DSA session created successfully (HTTP 201)");
    const session = res.body.interview;
    assert(session.questions.length === 5, `Selected count matches requested: ${session.questions.length} / 5`);
    assert(session.category === "Data Structures & Algorithms", `Session category is "Data Structures & Algorithms"`);

    const allDsa = session.questions.every((q) => q.category === "Data Structures & Algorithms");
    assert(allDsa, "CRITICAL: Every selected question has category 'Data Structures & Algorithms'");

    const allMedium = session.questions.every((q) => q.difficulty === "Medium");
    assert(allMedium, "All selected questions strictly match difficulty 'Medium'");

    const hasCompanyTags = session.questions.some((q) => Array.isArray(q.companies) && q.companies.length > 0);
    assert(hasCompanyTags, "DSA questions retain LeetCode company tags");

    console.log("\n  Selected DSA / Coding Questions in this session:");
    session.questions.forEach((q, idx) => {
      const compSnippet = q.companies.slice(0, 3).join(", ");
      console.log(`    [Q${idx + 1}] ID: ${q.externalId} | Difficulty: ${q.difficulty} | Companies: [${compSnippet}...] | Source: [${q.sourceLabel}]`);
      console.log(`         Problem: "${q.questionText}" | Link: ${q.externalUrl || 'N/A'}`);
    });
  }

  // =========================================================================
  // TEST 4: Software Engineering Technical Session
  // =========================================================================
  console.log("\n------------------------------------------------------------------");
  console.log("TEST 4: Software Engineering Technical Interview Session");
  console.log("------------------------------------------------------------------");
  {
    const req = {
      ...mockReqUser,
      body: {
        category: "Software Engineering",
        difficulty: "Easy",
        count: 5,
        title: "Full-Stack Software Engineering Mock",
      },
    };
    const res = mockRes();
    await createInterviewSession(req, res);

    assert(res.statusCode === 201, "Software Engineering session created successfully (HTTP 201)");
    const session = res.body.interview;
    assert(session.questions.length === 5, `Selected count matches requested: ${session.questions.length} / 5`);
    assert(session.category === "Software Engineering", `Session category is "Software Engineering"`);

    const allSe = session.questions.every((q) => q.category === "Software Engineering");
    assert(allSe, "CRITICAL: Every selected question has category 'Software Engineering'");

    const allEasy = session.questions.every((q) => q.difficulty === "Easy");
    assert(allEasy, "All selected questions strictly match difficulty 'Easy'");

    console.log("\n  Selected Software Engineering Questions in this session:");
    session.questions.forEach((q, idx) => {
      console.log(`    [Q${idx + 1}] ID: ${q.externalId} | Topic: ${q.topic} | Difficulty: ${q.difficulty} | Source: [${q.sourceLabel}]`);
      console.log(`         Prompt: "${q.questionText.slice(0, 85)}..."`);
    });
  }

  // =========================================================================
  // TEST 5: Question Counts & Mixed Difficulty Sampling
  // =========================================================================
  console.log("\n------------------------------------------------------------------");
  console.log("TEST 5: Question Count (10) and Mixed Difficulty Distribution");
  console.log("------------------------------------------------------------------");
  {
    const req = {
      ...mockReqUser,
      body: {
        category: "Software Engineering",
        difficulty: "Mixed",
        count: 10,
      },
    };
    const res = mockRes();
    await createInterviewSession(req, res);

    assert(res.statusCode === 201, "10-question mixed session created");
    const session = res.body.interview;
    assert(session.questions.length === 10, `Session contains exactly 10 questions: ${session.questions.length}`);

    const difficultiesFound = new Set(session.questions.map((q) => q.difficulty));
    assert(difficultiesFound.size > 1, `Mixed difficulty returned diverse tiers: ${Array.from(difficultiesFound).join(", ")}`);
  }

  // =========================================================================
  // TEST 6: Deduplication Check Within Session
  // =========================================================================
  console.log("\n------------------------------------------------------------------");
  console.log("TEST 6: Zero Duplicate Question IDs in Session");
  console.log("------------------------------------------------------------------");
  {
    const req = {
      ...mockReqUser,
      body: {
        category: "DSA / Coding",
        difficulty: "Mixed",
        count: 20,
      },
    };
    const res = mockRes();
    await createInterviewSession(req, res);

    const session = res.body.interview;
    const keys = session.questions.map((q) => q.questionKey || q.externalId);
    const uniqueKeys = new Set(keys);
    assert(keys.length === uniqueKeys.size, `All ${keys.length} questions in 20-question session are strictly unique`);
  }

  // =========================================================================
  // TEST 7: Refresh Persistence (Immutable Snapshot)
  // =========================================================================
  console.log("\n------------------------------------------------------------------");
  console.log("TEST 7: Refresh Persistence (Snapshot Immutability)");
  console.log("------------------------------------------------------------------");
  {
    // 1. Create a session
    const createReq = {
      ...mockReqUser,
      body: {
        category: "System Design",
        difficulty: "Hard",
        count: 5,
        title: "Persistence Verification Session",
      },
    };
    const createRes = mockRes();
    await createInterviewSession(createReq, createRes);
    const sessionId = createRes.body.sessionId;
    const originalQuestions = createRes.body.interview.questions;

    // 2. Simulate page refresh: call getInterviewById with sessionId
    const getReq = {
      ...mockReqUser,
      params: { id: sessionId },
    };
    const getRes = mockRes();
    await getInterviewById(getReq, getRes);

    assert(getRes.statusCode === 200, "Retrieved session by ID on simulated refresh (HTTP 200)");
    const reloadedQuestions = getRes.body.interview.questions;
    assert(reloadedQuestions.length === originalQuestions.length, "Questions count unchanged after refresh");

    const matchExact = originalQuestions.every(
      (oq, idx) => oq.questionKey === reloadedQuestions[idx].questionKey && oq.questionText === reloadedQuestions[idx].questionText
    );
    assert(matchExact, "CRITICAL: Page refresh returns the exact same questions in identical order");
  }

  // =========================================================================
  // TEST 8: Session Completion & Answer Submission Update
  // =========================================================================
  console.log("\n------------------------------------------------------------------");
  console.log("TEST 8: Submitting Answers Updates Existing Session In-Place");
  console.log("------------------------------------------------------------------");
  {
    // Create session
    const createReq = {
      ...mockReqUser,
      body: { category: "HR / Behavioral", count: 3 },
    };
    const createRes = mockRes();
    await createInterviewSession(createReq, createRes);
    const sessionId = createRes.body.sessionId;
    const initialDoc = await Interview.findById(sessionId);

    assert(initialDoc.status === "in_progress", "Initial session status is 'in_progress'");

    // Candidate submits answers via recordInterview
    const recordReq = {
      ...mockReqUser,
      body: {
        interviewId: sessionId,
        title: "Completed STAR Session",
        status: "completed",
        score: 88,
        rating: "Good",
        durationMinutes: 18,
        questions: initialDoc.questions.map((q, idx) => ({
          answerText: `STAR Response ${idx + 1}: Handled production incident with structured post-mortem.`,
          score: 88,
        })),
      },
    };
    const recordRes = mockRes();
    await recordInterview(recordReq, recordRes);

    assert(recordRes.statusCode === 201, "Submitted interview updated successfully");
    const updatedDoc = await Interview.findById(sessionId);
    assert(updatedDoc.status === "completed", "Updated session status is now 'completed'");
    assert(updatedDoc.score === 88, "Session score updated to 88");
    assert(updatedDoc.questions[0].answerText.includes("STAR Response 1"), "Answer saved on existing question snapshot");
    assert(updatedDoc.questions[0].category === "Behavioral / HR", "Original Question Bank category preserved");
    assert(updatedDoc.questions[0].sourceLabel === "PREPZO CURATED", "Original sourceLabel preserved");
  }

  // =========================================================================
  // SUMMARY
  // =========================================================================
  console.log("\n==================================================================");
  console.log(`  INTEGRATION TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("==================================================================");

  // Clean up test documents
  await Interview.deleteMany({ userId: testUserId });
  await User.deleteOne({ _id: testUserId });
  console.log("Cleaned up test session documents.");

  await mongoose.disconnect();
  console.log("MongoDB connection closed cleanly.\n");

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error("Fatal integration test error:", err);
  process.exit(1);
});
