/**
 * Prepzo AI Interview Coach — Question Bank & Dataset Test Suite
 * Run: node test-question-bank.mjs
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

async function runTests() {
  console.log("=================================================");
  console.log("  PREPZO QUESTION BANK TEST SUITE                ");
  console.log("=================================================\n");

  const RAW_DIR = path.join(__dirname, "data", "question-bank", "raw");
  const PROCESSED_DIR = path.join(__dirname, "data", "question-bank", "processed");

  // 1. Raw Files Verification
  console.log("Test Group 1: Raw Datasets Verification");
  const rawSeFile = path.join(RAW_DIR, "software-engineering", "Software Questions.csv");
  const rawCodePrepFile = path.join(RAW_DIR, "software-engineering", "codeprep-questions", "questions.json");
  const rawDsaFile = path.join(RAW_DIR, "dsa", "leetcode_question.csv");
  const rawMcqFile = path.join(RAW_DIR, "mcq", "Placement_Interview_Quiz_Questions.csv");
  const rawSdFile = path.join(RAW_DIR, "system-design", "top_system_design_problems.csv");
  const rawHrFile = path.join(RAW_DIR, "hr", "behavioral_star_questions.json");

  assert(fs.existsSync(rawSeFile), `Kaggle SE raw file exists (${(fs.statSync(rawSeFile).size / 1024).toFixed(1)} KB)`);
  assert(fs.existsSync(rawCodePrepFile), `CodePrep raw file exists (${(fs.statSync(rawCodePrepFile).size / 1024).toFixed(1)} KB)`);
  assert(fs.existsSync(rawDsaFile), `LeetCode DSA raw file exists (${(fs.statSync(rawDsaFile).size / 1024).toFixed(1)} KB)`);
  assert(fs.existsSync(rawMcqFile), `PrepMaster MCQ raw file exists (${(fs.statSync(rawMcqFile).size / 1024).toFixed(1)} KB)`);
  assert(fs.existsSync(rawSdFile), `FAANG System Design raw file exists (${(fs.statSync(rawSdFile).size / 1024).toFixed(1)} KB)`);
  assert(fs.existsSync(rawHrFile), `Prepzo Curated HR STAR raw file exists (${(fs.statSync(rawHrFile).size / 1024).toFixed(1)} KB)`);

  // 2. Behavioral Question Bank Pillars & STAR Verification
  console.log("\nTest Group 2: Behavioral / HR Question Bank STAR Verification");
  const hrQuestions = JSON.parse(fs.readFileSync(rawHrFile, "utf-8"));
  assert(hrQuestions.length >= 18, `Behavioral question bank has ${hrQuestions.length} curated questions (>= 18)`);

  const requiredPillars = [
    "Tell me about yourself",
    "Strengths and weaknesses",
    "Teamwork",
    "Leadership",
    "Conflict resolution",
    "Failure and learning",
    "Ownership",
    "Situational questions",
    "Company motivation",
  ];

  const presentPillars = new Set(hrQuestions.map((q) => q.pillar));
  for (const pillar of requiredPillars) {
    assert(presentPillars.has(pillar), `Pillar present: "${pillar}"`);
  }

  const allHaveStar = hrQuestions.every(
    (q) =>
      q.starCriteria &&
      q.starCriteria.situation &&
      q.starCriteria.task &&
      q.starCriteria.action &&
      q.starCriteria.result
  );
  assert(allHaveStar, "All behavioral questions define full STAR criteria (Situation, Task, Action, Result)");

  // 3. Processed Datasets Verification
  console.log("\nTest Group 3: Processed & Normalized Artifacts");
  const normFile = path.join(PROCESSED_DIR, "normalized_questions.json");
  const summaryFile = path.join(PROCESSED_DIR, "question_bank_summary.json");
  const qualityFile = path.join(PROCESSED_DIR, "data_quality_report.json");

  assert(fs.existsSync(normFile), `Normalized questions file exists (${(fs.statSync(normFile).size / (1024 * 1024)).toFixed(2)} MB)`);
  assert(fs.existsSync(summaryFile), "Question bank summary file exists");
  assert(fs.existsSync(qualityFile), "Data quality report file exists");

  const normalized = JSON.parse(fs.readFileSync(normFile, "utf-8"));
  const summary = JSON.parse(fs.readFileSync(summaryFile, "utf-8"));

  assert(normalized.length > 7000, `Normalized questions count: ${normalized.length} (> 7,000)`);
  assert(summary.totalRawCount === 7493, `Total raw records count: ${summary.totalRawCount} (matches 7,493)`);
  assert(summary.duplicateCount === 277, `Duplicate questions resolved: ${summary.duplicateCount}`);
  assert(summary.uniqueValidCount === normalized.length, "Summary count matches normalized array length");

  // Verify Schema Integrity on random sample
  const sample = normalized[0];
  assert(Boolean(sample.questionKey), "Normalized question has questionKey");
  assert(Boolean(sample.questionText), "Normalized question has questionText");
  assert(Boolean(sample.category), "Normalized question has category");
  assert(["Easy", "Medium", "Hard"].includes(sample.difficulty), `Difficulty is canonical: ${sample.difficulty}`);
  assert(Boolean(sample.source?.name), "Normalized question has source.name");
  assert(typeof sample.contentQuality?.isCurated === "boolean", "contentQuality.isCurated is boolean");

  // 4. Mongoose Model Integrity
  console.log("\nTest Group 4: Mongoose Model Schema Validation");
  const { default: Question } = await import("./src/models/Question.js");
  assert(Boolean(Question), "Question Mongoose model imported successfully");
  const testDoc = new Question({
    questionKey: "test_key_123456",
    questionText: "What is eventual consistency?",
    category: "System Design",
    topic: "Distributed Systems",
    difficulty: "Medium",
    questionType: "system_design",
    source: {
      name: "Test Source",
      author: "Test Author",
      license: "MIT",
    },
  });
  const validationError = testDoc.validateSync();
  assert(!validationError, "Question model validates valid document without errors");

  // 5. Question Bank Controller API Verification
  console.log("\nTest Group 5: Question Bank Controller & API Fallbacks");
  const {
    getQuestions,
    getQuestionBankSummary,
    getRandomQuestions,
    getQuestionByKey,
  } = await import("./src/controllers/questionBank.controller.js");

  // Test summary API
  const resSummary = mockRes();
  await getQuestionBankSummary({}, resSummary);
  assert(resSummary.statusCode === 200, "getQuestionBankSummary returned HTTP 200");
  assert(resSummary.body.total === normalized.length, `Summary total matches: ${resSummary.body.total}`);

  // Test list API with filtering
  const resDsa = mockRes();
  await getQuestions({ query: { category: "Data Structures & Algorithms", limit: 5 } }, resDsa);
  assert(resDsa.statusCode === 200, "getQuestions by category returned HTTP 200");
  assert(resDsa.body.data.length === 5, `getQuestions limit 5 returned 5 items`);
  assert(
    resDsa.body.data.every((q) => q.category === "Data Structures & Algorithms"),
    "All returned items belong to Data Structures & Algorithms"
  );

  // Test random API
  const resRandom = mockRes();
  await getRandomQuestions({ query: { category: "Behavioral / HR", count: 3 } }, resRandom);
  assert(resRandom.statusCode === 200, "getRandomQuestions returned HTTP 200");
  assert(resRandom.body.count === 3, "getRandomQuestions returned exactly 3 items");
  assert(
    resRandom.body.data.every((q) => q.category === "Behavioral / HR"),
    "Random items are all Behavioral / HR"
  );

  // Test get by key
  const firstKey = normalized[0].questionKey;
  const resKey = mockRes();
  await getQuestionByKey({ params: { key: firstKey } }, resKey);
  assert(resKey.statusCode === 200, "getQuestionByKey returned HTTP 200");
  assert(resKey.body.data.questionKey === firstKey, "getQuestionByKey retrieved matching record");

  // Summary
  console.log("\n=================================================");
  console.log(`  TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log("=================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test suite fatal error:", err);
  process.exit(1);
});
