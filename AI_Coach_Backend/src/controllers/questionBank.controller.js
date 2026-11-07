import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import Question from "../models/Question.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROCESSED_FILE = path.resolve(__dirname, "../../data/question-bank/processed/normalized_questions.json");
const SUMMARY_FILE = path.resolve(__dirname, "../../data/question-bank/processed/question_bank_summary.json");

let cachedLocalQuestions = null;
let cachedSummary = null;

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
      if (search) {
        filter.$or = [
          { questionText: new RegExp(search, "i") },
          { topic: new RegExp(search, "i") },
          { expectedConcepts: new RegExp(search, "i") },
        ];
      }

      const total = await Question.countDocuments(filter);
      const items = await Question.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean();

      return res.status(200).json({
        success: true,
        source: "mongodb",
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
        data: items,
      });
    }

    // Local fallback when MongoDB is offline
    const all = getLocalQuestions();
    let filtered = all;

    if (category) {
      const catLower = String(category).toLowerCase();
      filtered = filtered.filter((q) => q.category?.toLowerCase() === catLower);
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

    return res.status(200).json({
      success: true,
      source: "local-dataset",
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum),
      data: paginated,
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

      const items = await Question.aggregate([
        { $match: match },
        { $sample: { size: countNum } },
      ]);

      return res.status(200).json({
        success: true,
        source: "mongodb",
        count: items.length,
        data: items,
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

    return res.status(200).json({
      success: true,
      source: "local-dataset",
      count: selected.length,
      data: selected,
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
      }).lean();

      if (!item) {
        return res.status(404).json({ success: false, message: "Question not found" });
      }
      return res.status(200).json({ success: true, source: "mongodb", data: item });
    }

    const all = getLocalQuestions();
    const item = all.find((q) => q.questionKey === key || q.externalId === key);
    if (!item) {
      return res.status(404).json({ success: false, message: "Question not found" });
    }
    return res.status(200).json({ success: true, source: "local-dataset", data: item });
  } catch (err) {
    console.error("getQuestionByKey error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
}
