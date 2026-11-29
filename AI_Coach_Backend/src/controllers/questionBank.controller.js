import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import Question from "../models/Question.js";
import { isExcludedFromDsaCoding } from "../services/dsaQuestionValidator.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROCESSED_FILE = path.resolve(__dirname, "../../data/question-bank/processed/normalized_questions.json");
const SUMMARY_FILE = path.resolve(__dirname, "../../data/question-bank/processed/question_bank_summary.json");

let cachedLocalQuestions = null;
let cachedSummary = null;

/**
 * Strict Security Exclusion:
 * Prohibits leaking private evaluation test suites, reference solutions,
 * sample answers, internal rubrics, and grading test harnesses across all public APIs.
 */
export const SAFE_QUESTION_EXCLUSIONS = {
  hiddenTestCases: 0,
  referenceSolutions: 0,
  answerText: 0,
  sampleAnswer: 0,
  evaluationGuideline: 0,
  "enrichmentMetadata.validationEvidence": 0,
};

/**
 * In-memory defense-in-depth sanitizer.
 * Guarantees that regardless of query source (MongoDB or local fallback JSON),
 * no hidden test cases, hidden expected outputs, reference solutions, or internal grading
 * metadata can leak to the client.
 */
export function sanitizePublicQuestion(q) {
  if (!q || typeof q !== "object") return q;

  const doc = typeof q.toObject === "function" ? q.toObject() : { ...q };

  // Explicitly remove private evaluation and reference answer fields
  delete doc.hiddenTestCases;
  delete doc.referenceSolutions;
  delete doc.answerText;
  delete doc.sampleAnswer;
  delete doc.evaluationGuideline;

  // Sanitize enrichment metadata (strip internal validation evidence)
  if (doc.enrichmentMetadata && typeof doc.enrichmentMetadata === "object") {
    const { validationEvidence, ...safeMetadata } = doc.enrichmentMetadata;
    doc.enrichmentMetadata = safeMetadata;
  }

  // Ensure public test cases only contain safe public samples
  if (Array.isArray(doc.testCases)) {
    doc.testCases = doc.testCases
      .filter((tc) => !tc.isHidden)
      .map((tc) => ({
        id: tc.id,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        explanation: tc.explanation,
        isHidden: false,
      }));
  }

  return doc;
}

function getLocalQuestions() {
  if (!cachedLocalQuestions && fs.existsSync(PROCESSED_FILE)) {
    try {
      cachedLocalQuestions = JSON.parse(fs.readFileSync(PROCESSED_FILE, "utf-8"));
    } catch (err) {
      console.error("Error reading local processed questions:", err.message);
      cachedLocalQuestions = [];
    }
  }
  return cachedLocalQuestions || [];
}

function getLocalSummary() {
  if (!cachedSummary && fs.existsSync(SUMMARY_FILE)) {
    try {
      cachedSummary = JSON.parse(fs.readFileSync(SUMMARY_FILE, "utf-8"));
    } catch (err) {
      console.error("Error reading question bank summary:", err.message);
    }
  }
  return cachedSummary;
}

/**
 * GET /api/questions
 * Filter questions with pagination, search, category, difficulty, and type.
 */
export async function getQuestions(req, res) {
  try {
    const {
      category,
      difficulty,
      topic,
      questionType,
      company,
      search,
      page = 1,
      limit = 20,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    // Check if MongoDB is connected
    const isMongoConnected = mongoose.connection.readyState === 1;

    if (isMongoConnected) {
      const filter = {};
      if (category) filter.category = new RegExp(`^${category}$`, "i");
      if (difficulty) filter.difficulty = new RegExp(`^${difficulty}$`, "i");
      if (topic) filter.topic = new RegExp(topic, "i");
      if (questionType) filter.questionType = questionType;
      if (company) filter.companies = new RegExp(company, "i");
      if (
        (category && /data structures|dsa/i.test(String(category))) ||
        questionType === "coding"
      ) {
        filter.topic = filter.topic
          ? { $and: [{ $regex: filter.topic }, { $not: /\b(?:sql|database|shell|bash|pandas)\b/i }] }
          : { $not: /\b(?:sql|database|shell|bash|pandas)\b/i };
        filter.tags = { $nin: ["sql", "SQL", "database", "Database", "shell", "Shell", "bash", "Bash", "pandas", "Pandas"] };
      }
      if (search) {
        filter.$or = [
          { questionText: new RegExp(search, "i") },
          { topic: new RegExp(search, "i") },
          { expectedConcepts: new RegExp(search, "i") },
        ];
      }

      const total = await Question.countDocuments(filter);
      const items = await Question.find(filter)
        .select(SAFE_QUESTION_EXCLUSIONS)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean();

      const sanitizedItems = items.map(sanitizePublicQuestion);

      return res.status(200).json({
        success: true,
        source: "mongodb",
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
        data: sanitizedItems,
      });
    }

    // Local fallback when MongoDB is offline
    const all = getLocalQuestions();
    let filtered = all;

    if (category) {
      const catLower = String(category).toLowerCase();
      filtered = filtered.filter((q) => q.category?.toLowerCase() === catLower);
      if (/data structures|dsa/i.test(catLower)) {
        filtered = filtered.filter((q) => !isExcludedFromDsaCoding(q));
      }
    }
    if (questionType === "coding") {
      filtered = filtered.filter((q) => !isExcludedFromDsaCoding(q));
    }
    if (difficulty) {
      const diffLower = String(difficulty).toLowerCase();
      filtered = filtered.filter((q) => q.difficulty?.toLowerCase() === diffLower);
    }
    if (topic) {
      const topicLower = String(topic).toLowerCase();
      filtered = filtered.filter((q) => q.topic?.toLowerCase().includes(topicLower));
    }
    if (questionType) {
      filtered = filtered.filter((q) => q.questionType === questionType);
    }
    if (company) {
      const compLower = String(company).toLowerCase();
      filtered = filtered.filter((q) =>
        q.companies?.some((c) => c.toLowerCase().includes(compLower))
      );
    }
    if (search) {
      const sLower = String(search).toLowerCase();
      filtered = filtered.filter(
        (q) =>
          q.questionText?.toLowerCase().includes(sLower) ||
          q.topic?.toLowerCase().includes(sLower) ||
          q.expectedConcepts?.some((c) => c.toLowerCase().includes(sLower))
      );
    }

    const total = filtered.length;
    const paginated = filtered.slice(skip, skip + limitNum);
    const sanitized = paginated.map(sanitizePublicQuestion);

    return res.status(200).json({
      success: true,
      source: "local-dataset",
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      data: sanitized,
    });
  } catch (err) {
    console.error("getQuestions error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/questions/summary
 * Aggregate metrics and category counts.
 */
export async function getQuestionBankSummary(req, res) {
  try {
    const isMongoConnected = mongoose.connection.readyState === 1;

    if (isMongoConnected) {
      const [categoryAgg, difficultyAgg, typeAgg, total] = await Promise.all([
        Question.aggregate([{ $group: { _id: "$category", count: { $sum: 1 } } }]),
        Question.aggregate([{ $group: { _id: "$difficulty", count: { $sum: 1 } } }]),
        Question.aggregate([{ $group: { _id: "$questionType", count: { $sum: 1 } } }]),
        Question.countDocuments(),
      ]);

      const categoryCounts = Object.fromEntries(categoryAgg.map((a) => [a._id, a.count]));
      const difficultyCounts = Object.fromEntries(difficultyAgg.map((a) => [a._id, a.count]));
      const typeCounts = Object.fromEntries(typeAgg.map((a) => [a._id, a.count]));

      return res.status(200).json({
        success: true,
        source: "mongodb",
        total,
        categoryCounts,
        difficultyCounts,
        typeCounts,
      });
    }

    const summary = getLocalSummary();
    if (summary) {
      return res.status(200).json({
        success: true,
        source: "local-dataset",
        total: summary.uniqueValidCount || summary.total,
        ...summary,
      });
    }

    return res.status(404).json({ success: false, message: "Summary not found" });
  } catch (err) {
    console.error("getQuestionBankSummary error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/questions/random
 * Fetch random questions for quick practice sessions.
 */
export async function getRandomQuestions(req, res) {
  try {
    const { category, difficulty, count = 5 } = req.query;
    const countNum = Math.min(20, Math.max(1, parseInt(count, 10) || 5));

    const isMongoConnected = mongoose.connection.readyState === 1;

    if (isMongoConnected) {
      const match = {};
      if (category) match.category = new RegExp(`^${category}$`, "i");
      if (difficulty) match.difficulty = new RegExp(`^${difficulty}$`, "i");

      // CRITICAL SECURITY FIX: Explicit projection stage in aggregation pipeline
      // prevents hiddenTestCases, reference solutions, and grading rubrics from leaking.
      const items = await Question.aggregate([
        { $match: match },
        { $sample: { size: countNum } },
        { $project: SAFE_QUESTION_EXCLUSIONS },
      ]);

      const sanitizedItems = items.map(sanitizePublicQuestion);

      return res.status(200).json({
        success: true,
        source: "mongodb",
        count: sanitizedItems.length,
        data: sanitizedItems,
      });
    }

    const all = getLocalQuestions();
    let pool = all;
    if (category) {
      const catLower = String(category).toLowerCase();
      pool = pool.filter((q) => q.category?.toLowerCase() === catLower);
    }
    if (difficulty) {
      const diffLower = String(difficulty).toLowerCase();
      pool = pool.filter((q) => q.difficulty?.toLowerCase() === diffLower);
    }

    const shuffled = [...pool].sort(() => 0.5 - Math.random());
    const selected = shuffled.slice(0, countNum);
    const sanitized = selected.map(sanitizePublicQuestion);

    return res.status(200).json({
      success: true,
      source: "local-dataset",
      count: sanitized.length,
      data: sanitized,
    });
  } catch (err) {
    console.error("getRandomQuestions error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * GET /api/questions/:key
 * Retrieve a single question by questionKey or externalId.
 */
export async function getQuestionByKey(req, res) {
  try {
    const { key } = req.params;
    const isMongoConnected = mongoose.connection.readyState === 1;

    if (isMongoConnected) {
      const item = await Question.findOne({
        $or: [{ questionKey: key }, { externalId: key }],
      })
        .select(SAFE_QUESTION_EXCLUSIONS)
        .lean();

      if (!item) {
        return res.status(404).json({ success: false, message: "Question not found" });
      }
      return res.status(200).json({
        success: true,
        source: "mongodb",
        data: sanitizePublicQuestion(item),
      });
    }

    const all = getLocalQuestions();
    const item = all.find((q) => q.questionKey === key || q.externalId === key);
    if (!item) {
      return res.status(404).json({ success: false, message: "Question not found" });
    }
    return res.status(200).json({
      success: true,
      source: "local-dataset",
      data: sanitizePublicQuestion(item),
    });
  } catch (err) {
    console.error("getQuestionByKey error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
