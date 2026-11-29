/**
 * Prepzo Interview Question Bank Importer & Normalizer
 * 
 * Processes raw interview datasets into a unified schema, removes duplicates,
 * preserves provenance/attribution, saves processed artifacts to disk,
 * and idempotently imports questions into MongoDB.
 * 
 * Usage:
 *   node scripts/import-question-bank.js [--dry-run]
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dns from "node:dns";
import process from "node:process";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { classifyQuestionDomain } from "../src/services/dsaQuestionValidator.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");
const RAW_DIR = path.join(BACKEND_ROOT, "data", "question-bank", "raw");
const CURATED_DIR = path.join(BACKEND_ROOT, "data", "question-bank", "curated");
const PROCESSED_DIR = path.join(BACKEND_ROOT, "data", "question-bank", "processed");

dotenv.config({ path: path.join(BACKEND_ROOT, ".env") });

// Configure custom DNS servers if present in .env
const dnsServers = (process.env.DNS_SERVERS || "8.8.8.8,8.8.4.4")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
if (dnsServers.length > 0) {
  try {
    dns.setServers(dnsServers);
  } catch (err) {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// CSV Parser (RFC 4180 Compliant, Zero external dependencies)
// ---------------------------------------------------------------------------
function parseCSV(content) {
  const rows = [];
  let currentRow = [];
  let currentField = "";
  let insideQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const nextChar = content[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentField += '"';
        i++; // skip escaped quote
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === "," && !insideQuotes) {
      currentRow.push(currentField);
      currentField = "";
    } else if ((char === "\r" || char === "\n") && !insideQuotes) {
      if (char === "\r" && nextChar === "\n") {
        i++;
      }
      currentRow.push(currentField);
      currentField = "";
      if (currentRow.length > 0 && (currentRow.length > 1 || currentRow[0].trim() !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
    } else {
      currentField += char;
    }
  }

  if (currentField || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.length > 0 && (currentRow.length > 1 || currentRow[0].trim() !== "")) {
      rows.push(currentRow);
    }
  }

  return rows;
}

function normalizeDifficulty(val) {
  if (!val) return "Medium";
  const str = String(val).trim().toLowerCase();
  if (str === "easy" || str === "1" || str === "2" || str === "beginner") return "Easy";
  if (str === "medium" || str === "3" || str === "intermediate") return "Medium";
  if (str === "hard" || str === "expert" || str === "4" || str === "5" || str === "advanced") return "Hard";
  return "Medium";
}

function cleanText(val) {
  if (!val) return "";
  return String(val).trim();
}

function generateQuestionKey(category, text) {
  const clean = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const hash = crypto.createHash("sha256").update(clean).digest("hex").slice(0, 20);
  const catSlug = String(category || "gen")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 6);
  return `${catSlug}_${hash}`;
}

// ---------------------------------------------------------------------------
// Dataset Parsers & Normalizers
// ---------------------------------------------------------------------------

function loadKaggleSoftwareEngineering() {
  const filePath = path.join(RAW_DIR, "software-engineering", "Software Questions.csv");
  if (!fs.existsSync(filePath)) {
    console.warn(`[WARN] File not found: ${filePath}`);
    return [];
  }

  const content = fs.readFileSync(filePath, "utf-8");
  const rows = parseCSV(content);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  const qIdx = headers.indexOf("Question");
  const aIdx = headers.indexOf("Answer");
  const cIdx = headers.indexOf("Category");
  const dIdx = headers.indexOf("Difficulty");
  const numIdx = headers.indexOf("Question Number");

  const results = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const qText = cleanText(row[qIdx]);
    if (!qText) continue;

    const answer = cleanText(row[aIdx]);
    const topic = cleanText(row[cIdx]) || "General Programming";
    const diff = normalizeDifficulty(row[dIdx]);
    const num = cleanText(row[numIdx]) || String(i);

    results.push({
      externalId: `KAG-SE-${num}`,
      questionText: qText,
      category: "Software Engineering",
      topic: topic,
      difficulty: diff,
      questionType: "technical",
      answerText: answer || undefined,
      expectedConcepts: [],
      companies: [],
      targetLevel: diff === "Hard" ? "Senior / Staff" : diff === "Medium" ? "Mid / Senior" : "All Levels",
      source: {
        name: "Software Engineering Interview Questions Dataset",
        author: "Syed M Haris",
        url: "https://www.kaggle.com/datasets/syedmharis/software-engineering-interview-questions-dataset",
        license: "MIT",
        isCurated: false,
      },
      contentQuality: {
        isCurated: false,
        hasOfficialAnswer: Boolean(answer),
        hasStarRubric: false,
      },
    });
  }
  return results;
}

function loadCodePrepQuestions() {
  const filePath = path.join(RAW_DIR, "software-engineering", "codeprep-questions", "questions.json");
  if (!fs.existsSync(filePath)) {
    console.warn(`[WARN] File not found: ${filePath}`);
    return [];
  }

  const rawJson = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  const questions = rawJson.questions || [];
  const results = [];

  for (const q of questions) {
    const qText = cleanText(q.prompt);
    if (!qText) continue;

    let qType = "technical";
    if (["MCQ_SINGLE", "MCQ_MULTI", "TRUE_FALSE"].includes(q.type)) {
      qType = "mcq";
    } else if (["FIND_THE_BUG", "CODE_OUTPUT"].includes(q.type)) {
      qType = "coding";
    }

    const answerText = q.explanation || (typeof q.answer === "string" ? q.answer : q.answer?.sampleAnswer || "");
    const diff = normalizeDifficulty(q.difficultyLabel || q.difficulty);

    let mcqPayload = undefined;
    if (qType === "mcq" && Array.isArray(q.answer?.options)) {
      mcqPayload = {
        options: q.answer.options.map((opt) => ({
          label: opt.id || opt.label || "",
          text: opt.text || String(opt),
        })),
        correctOption: String(q.answer.correctOptionId || q.answer.correct || ""),
      };
    }

    results.push({
      externalId: `CODEPREP-${q.id}`,
      questionText: qText,
      category: "Software Engineering",
      topic: q.technologyName || q.technology || "Full-Stack",
      difficulty: diff,
      questionType: qType,
      answerText: answerText || undefined,
      mcq: mcqPayload,
      tags: Array.isArray(q.tags) ? q.tags : [],
      expectedConcepts: [],
      companies: [],
      targetLevel: diff === "Hard" ? "Senior / Staff" : "All Levels",
      source: {
        name: "CodePrep Open Interview Questions",
        author: "CodePrep",
        url: "https://github.com/codeprepdev/codeprep-questions",
        license: "CC-BY-4.0",
        isCurated: false,
      },
      contentQuality: {
        isCurated: false,
        hasOfficialAnswer: Boolean(answerText),
        hasStarRubric: false,
      },
    });
  }
  return results;
}

function loadLeetCodeDSA() {
  const filePath = path.join(RAW_DIR, "dsa", "leetcode_question.csv");
  if (!fs.existsSync(filePath)) {
    console.warn(`[WARN] File not found: ${filePath}`);
    return [];
  }

  const content = fs.readFileSync(filePath, "utf-8");
  const rows = parseCSV(content);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  const idIdx = headers.indexOf("ID");
  const titleIdx = headers.indexOf("Title");
  const diffIdx = headers.indexOf("Difficulty");
  const typeIdx = headers.indexOf("Question Type");
  const compIdx = headers.indexOf("Companies");
  const accIdx = headers.indexOf("Acceptance");
  const linkIdx = headers.indexOf("Leetcode Question Link");

  // Cross-reference merged_problems.json (if present) so SQL, Database, Shell, and Pandas
  // problems are never misclassified as DSA coding questions.
  const mergedById = new Map();
  const mergedBySlug = new Map();
  const mergedPath = path.join(RAW_DIR, "dsa", "merged_problems.json");
  if (fs.existsSync(mergedPath)) {
    try {
      const rawMerged = JSON.parse(fs.readFileSync(mergedPath, "utf-8"));
      const mList = rawMerged.questions || rawMerged;
      for (const p of mList) {
        if (p.frontend_id) mergedById.set(String(p.frontend_id), p);
        if (p.problem_id) mergedById.set(String(p.problem_id), p);
        if (p.problem_slug) mergedBySlug.set(p.problem_slug.toLowerCase(), p);
      }
    } catch (_err) {
      // ignore optional metadata enrichment
    }
  }

  const results = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const title = cleanText(row[titleIdx]);
    if (!title) continue;

    const companies = row[compIdx]
      ? row[compIdx]
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean)
      : [];

    const diff = normalizeDifficulty(row[diffIdx]);
    const topic = cleanText(row[typeIdx]) || "Data Structures";
    const num = cleanText(row[idIdx]) || String(i);
    const link = cleanText(row[linkIdx]);
    const slugMatch = link.match(/problems\/([^\/\?#]+)/);
    const slug = slugMatch ? slugMatch[1].toLowerCase() : "";
    const sourceMeta = mergedBySlug.get(slug) || mergedById.get(num) || null;

    const domain = classifyQuestionDomain(
      { questionText: title, topic, description: sourceMeta?.description || "" },
      sourceMeta
    );
    const isDsaEligible = domain.isDsaEligible;

    results.push({
      externalId: `DSA-LC-${num}`,
      questionText: title,
      category: isDsaEligible ? "Data Structures & Algorithms" : domain.suggestedCategory,
      topic: isDsaEligible ? topic : domain.suggestedCategory,
      difficulty: diff,
      questionType: isDsaEligible ? "coding" : "technical",
      companies: companies,
      externalUrl: link || undefined,
      acceptanceRate: cleanText(row[accIdx]) || undefined,
      expectedConcepts: topic.split(",").map((t) => t.trim()).filter(Boolean),
      tags: isDsaEligible
        ? ["LeetCode", "DSA", diff.toLowerCase()]
        : ["LeetCode", domain.domain, diff.toLowerCase()],
      targetLevel: diff === "Hard" ? "Senior / Staff" : diff === "Medium" ? "Mid / Senior" : "All Levels",
      source: {
        name: "LeetCode DSA Curated Questions",
        author: "CrakCode Hub",
        url: "https://github.com/crakcode-hub/dsa-leetcode-questions",
        license: "Open / Educational",
        isCurated: false,
      },
      contentQuality: {
        isCurated: false,
        hasOfficialAnswer: false, // Coding problems have test suite / link
        hasStarRubric: false,
      },
    });
  }
  return results;
}

function loadPrepMasterMCQ() {
  const filePath = path.join(RAW_DIR, "mcq", "Placement_Interview_Quiz_Questions.csv");
  if (!fs.existsSync(filePath)) {
    console.warn(`[WARN] File not found: ${filePath}`);
    return [];
  }

  const content = fs.readFileSync(filePath, "utf-8");
  const rows = parseCSV(content);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  const idIdx = headers.indexOf("id");
  const secIdx = headers.indexOf("section");
  const diffIdx = headers.indexOf("difficulty");
  const topIdx = headers.indexOf("topic");
  const qIdx = headers.indexOf("question");
  const aIdx = headers.indexOf("A");
  const bIdx = headers.indexOf("B");
  const cIdx = headers.indexOf("C");
  const dIdx = headers.indexOf("D");
  const ansIdx = headers.indexOf("answer");

  const results = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const qText = cleanText(row[qIdx]);
    if (!qText) continue;

    const section = cleanText(row[secIdx]);
    let category = "Aptitude & Technical MCQ";
    if (section === "React Engineer" || section === "DevOps Engineer") {
      category = "Software Engineering";
    } else if (section === "AI & ML") {
      category = "Software Engineering"; // Can also tag AI/ML
    } else if (section === "TCS NQT") {
      category = "Aptitude & Logical";
    }

    const options = [
      { label: "A", text: cleanText(row[aIdx]) },
      { label: "B", text: cleanText(row[bIdx]) },
      { label: "C", text: cleanText(row[cIdx]) },
      { label: "D", text: cleanText(row[dIdx]) },
    ].filter((o) => o.text);

    const diff = normalizeDifficulty(row[diffIdx]);
    const id = cleanText(row[idIdx]) || `MCQ-${i}`;
    const ansKey = cleanText(row[ansIdx]);

    results.push({
      externalId: id,
      questionText: qText,
      category: category,
      topic: `${section} - ${cleanText(row[topIdx]) || "Fundamentals"}`,
      difficulty: diff,
      questionType: "mcq",
      mcq: {
        options: options,
        correctOption: ansKey,
      },
      answerText: `Correct Option: ${ansKey}`,
      tags: [section, cleanText(row[topIdx]), "MCQ"].filter(Boolean),
      source: {
        name: "PrepMaster Placement & Interview MCQs",
        author: "Rudra Kumar Gupta",
        url: "https://www.kaggle.com/datasets/rudrakumargupta/prepmaster-placement-and-interview-quiz-questions",
        license: "MIT",
        isCurated: false,
      },
      contentQuality: {
        isCurated: false,
        hasOfficialAnswer: Boolean(ansKey),
        hasStarRubric: false,
      },
    });
  }
  return results;
}

function loadFaangSystemDesign() {
  const filePath = path.join(RAW_DIR, "system-design", "top_system_design_problems.csv");
  if (!fs.existsSync(filePath)) {
    console.warn(`[WARN] File not found: ${filePath}`);
    return [];
  }

  const content = fs.readFileSync(filePath, "utf-8");
  const rows = parseCSV(content);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  const rankIdx = headers.indexOf("rank");
  const probIdx = headers.indexOf("problem");
  const shareIdx = headers.indexOf("share_pct");
  const varIdx = headers.indexOf("common_variations");

  const results = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const problemRaw = cleanText(row[probIdx]);
    if (!problemRaw) continue;

    const rank = cleanText(row[rankIdx]) || String(i);
    const variations = cleanText(row[varIdx]);
    const share = cleanText(row[shareIdx]);
    const problemTitle = problemRaw
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");

    const fullQuestion = `Design a scalable ${problemTitle} service that handles high traffic and distributed availability. (Common interview variations: ${variations})`;

    results.push({
      externalId: `FAANG-SD-${rank}`,
      questionText: fullQuestion,
      category: "System Design",
      topic: problemTitle,
      difficulty: "Hard",
      questionType: "system_design",
      tags: ["System Design", "FAANG", "Scalability", "Distributed Systems"],
      expectedConcepts: variations.split(",").map((v) => v.trim()).filter(Boolean),
      companies: ["Google", "Meta", "Amazon", "Netflix", "Apple"],
      targetLevel: "Senior / Staff",
      evaluationGuideline: `Evaluate functional requirements, capacity estimation, high-level component architecture, API design, database schema, data partitioning/sharding, and failure resilience. Frequency share: ${share}% of FAANG loops.`,
      source: {
        name: "FAANG Interview Patterns 2026",
        author: "TechReign",
        url: "https://github.com/techreign/faang-interview-patterns-2026",
        license: "Open Dataset / Attribution",
        isCurated: false,
      },
      contentQuality: {
        isCurated: false,
        hasOfficialAnswer: false,
        hasStarRubric: false,
      },
    });
  }
  return results;
}

function loadCuratedBehavioralSTAR() {
  const curatedPath = path.join(CURATED_DIR, "behavioral_star_questions.json");
  const legacyRawPath = path.join(RAW_DIR, "hr", "behavioral_star_questions.json");
  const filePath = fs.existsSync(curatedPath) ? curatedPath : legacyRawPath;
  if (!fs.existsSync(filePath)) {
    console.warn(`[WARN] File not found: ${curatedPath}`);
    return [];
  }

  const list = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  const results = [];

  for (const item of list) {
    results.push({
      externalId: item.id,
      questionText: cleanText(item.question),
      category: "Behavioral / HR",
      topic: cleanText(item.pillar),
      difficulty: normalizeDifficulty(item.difficulty),
      questionType: "behavioral",
      expectedConcepts: Array.isArray(item.expectedConcepts) ? item.expectedConcepts : [],
      starCriteria: item.starCriteria || undefined,
      sampleAnswer: item.sampleAnswer || undefined,
      evaluationGuideline: item.evaluationGuideline || undefined,
      targetLevel: item.targetLevel || "All Levels",
      tags: ["Behavioral", "HR", "STAR", item.pillar],
      source: {
        name: "Prepzo Curated Behavioral Question Bank (STAR Methodology)",
        author: "Prepzo",
        url: "https://github.com/prepzo/ai-coach",
        license: "Proprietary Curated",
        isCurated: true,
      },
      contentQuality: {
        isCurated: true,
        hasOfficialAnswer: Boolean(item.sampleAnswer),
        hasStarRubric: Boolean(item.starCriteria),
      },
    });
  }
  return results;
}

// ---------------------------------------------------------------------------
// Main Processor & MongoDB Importer
// ---------------------------------------------------------------------------
async function main() {
  const isDryRun = process.argv.includes("--dry-run");

  console.log("=================================================");
  console.log("  PREPZO QUESTION BANK PROCESSOR & IMPORTER      ");
  console.log("=================================================");
  console.log(`Dry Run: ${isDryRun}`);
  console.log(`Raw data directory: ${RAW_DIR}`);
  console.log(`Processed directory: ${PROCESSED_DIR}\n`);

  if (!fs.existsSync(PROCESSED_DIR)) {
    fs.mkdirSync(PROCESSED_DIR, { recursive: true });
  }

  // 1. Ingest all raw sources
  console.log("Step 1: Reading and parsing all raw datasets...");
  const rawLists = [
    { name: "Kaggle Software Engineering", items: loadKaggleSoftwareEngineering() },
    { name: "CodePrep Open Questions", items: loadCodePrepQuestions() },
    { name: "LeetCode DSA Curated", items: loadLeetCodeDSA() },
    { name: "PrepMaster Placement MCQs", items: loadPrepMasterMCQ() },
    { name: "FAANG System Design Patterns", items: loadFaangSystemDesign() },
    { name: "Prepzo Curated Behavioral STAR", items: loadCuratedBehavioralSTAR() },
  ];

  let totalRawCount = 0;
  for (const group of rawLists) {
    console.log(`  - ${group.name.padEnd(34)}: ${group.items.length.toLocaleString()} records`);
    totalRawCount += group.items.length;
  }
  console.log(`Total raw records across all sources: ${totalRawCount.toLocaleString()}\n`);

  // 2. Normalize and Deduplicate
  console.log("Step 2: Normalizing schema, deduplicating, and indexing...");
  const uniqueMap = new Map();
  let duplicateCount = 0;
  const missingFieldsStats = {
    missingAnswer: 0,
    missingTopic: 0,
    missingCompanies: 0,
    missingExpectedConcepts: 0,
  };

  for (const group of rawLists) {
    for (const q of group.items) {
      const key = generateQuestionKey(q.category, q.questionText);
      q.questionKey = key;

      // Track missing field diagnostics
      if (!q.answerText && !q.sampleAnswer && q.questionType !== "coding") {
        missingFieldsStats.missingAnswer++;
      }
      if (!q.topic) missingFieldsStats.missingTopic++;
      if (!q.companies || q.companies.length === 0) missingFieldsStats.missingCompanies++;
      if (!q.expectedConcepts || q.expectedConcepts.length === 0) missingFieldsStats.missingExpectedConcepts++;

      if (uniqueMap.has(key)) {
        duplicateCount++;
        // Keep the richer entry if already present
        const existing = uniqueMap.get(key);
        if (!existing.answerText && q.answerText) existing.answerText = q.answerText;
        if (!existing.sampleAnswer && q.sampleAnswer) existing.sampleAnswer = q.sampleAnswer;
        if (!existing.mcq && q.mcq) existing.mcq = q.mcq;
        if (!existing.starCriteria && q.starCriteria) existing.starCriteria = q.starCriteria;
        if ((!existing.companies || existing.companies.length === 0) && q.companies?.length > 0) existing.companies = q.companies;
      } else {
        uniqueMap.set(key, q);
      }
    }
  }

  const normalizedQuestions = Array.from(uniqueMap.values());
  console.log(`Deduplication completed:`);
  console.log(`  - Duplicate questions resolved : ${duplicateCount.toLocaleString()}`);
  console.log(`  - Unique valid questions ready : ${normalizedQuestions.length.toLocaleString()}\n`);

  // 3. Category & Quality breakdown
  const categoryCounts = {};
  const difficultyCounts = {};
  const typeCounts = {};
  let curatedCount = 0;

  for (const q of normalizedQuestions) {
    categoryCounts[q.category] = (categoryCounts[q.category] || 0) + 1;
    difficultyCounts[q.difficulty] = (difficultyCounts[q.difficulty] || 0) + 1;
    typeCounts[q.questionType] = (typeCounts[q.questionType] || 0) + 1;
    if (q.contentQuality?.isCurated) curatedCount++;
  }

  console.log("Category Distribution:");
  for (const [cat, count] of Object.entries(categoryCounts)) {
    console.log(`  - ${cat.padEnd(30)}: ${count.toLocaleString()}`);
  }

  console.log("\nDifficulty Distribution:");
  for (const [diff, count] of Object.entries(difficultyCounts)) {
    console.log(`  - ${diff.padEnd(10)}: ${count.toLocaleString()}`);
  }

  console.log("\nQuestion Type Distribution:");
  for (const [type, count] of Object.entries(typeCounts)) {
    console.log(`  - ${type.padEnd(15)}: ${count.toLocaleString()}`);
  }

  // 4. Save Processed Artifacts
  console.log("\nStep 3: Saving processed normalized datasets to disk...");
  const processedQuestionsFile = path.join(PROCESSED_DIR, "normalized_questions.json");
  const processedSummaryFile = path.join(PROCESSED_DIR, "question_bank_summary.json");
  const dataQualityReportFile = path.join(PROCESSED_DIR, "data_quality_report.json");

  fs.writeFileSync(processedQuestionsFile, JSON.stringify(normalizedQuestions, null, 2), "utf-8");

  const summaryData = {
    generatedAt: new Date().toISOString(),
    totalRawCount,
    uniqueValidCount: normalizedQuestions.length,
    duplicateCount,
    curatedCount,
    categoryCounts,
    difficultyCounts,
    typeCounts,
    sources: rawLists.map((g) => ({ name: g.name, count: g.items.length })),
  };
  fs.writeFileSync(processedSummaryFile, JSON.stringify(summaryData, null, 2), "utf-8");

  const qualityReport = {
    generatedAt: new Date().toISOString(),
    totalQuestions: normalizedQuestions.length,
    missingFieldsStats,
    normalizationRules: {
      canonicalDifficulties: ["Easy", "Medium", "Hard"],
      canonicalTypes: ["technical", "coding", "system_design", "behavioral", "mcq"],
      deduplicationStrategy: "Normalized alphanumeric text SHA-256 hash collision avoidance",
    },
  };
  fs.writeFileSync(dataQualityReportFile, JSON.stringify(qualityReport, null, 2), "utf-8");

  console.log(`  ✓ Saved normalized questions : ${processedQuestionsFile} (${(fs.statSync(processedQuestionsFile).size / (1024 * 1024)).toFixed(2)} MB)`);
  console.log(`  ✓ Saved summary metrics     : ${processedSummaryFile}`);
  console.log(`  ✓ Saved quality report      : ${dataQualityReportFile}`);

  // 5. MongoDB Import
  if (isDryRun) {
    console.log("\n[DRY RUN] Skipping MongoDB write. All processed data prepared successfully.");
    return;
  }

  console.log("\nStep 4: Connecting to MongoDB for idempotent import...");
  let mongooseModule;
  try {
    mongooseModule = await import("mongoose");
  } catch (err) {
    console.warn("[WARN] Mongoose not available:", err.message);
    return;
  }

  const mongoose = mongooseModule.default;
  let QuestionModel;
  try {
    const questionModelPath = path.join(BACKEND_ROOT, "src", "models", "Question.js");
    const mod = await import(`file://${questionModelPath.replace(/\\/g, "/")}`);
    QuestionModel = mod.default;
  } catch (err) {
    console.warn("[WARN] Could not load Question model:", err.message);
  }

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.warn("[WARN] MONGO_URI not set in environment or .env. Processed files remain safe on disk.");
    return;
  }

  let isConnected = false;
  try {
    console.log("Attempting MongoDB connection with 5s timeout...");
    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("MongoDB connection timed out (Atlas cluster unreachable from this network/IP)")), 5000);
      if (timer.unref) timer.unref();
    });
    await Promise.race([
      mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 }),
      timeoutPromise,
    ]);
    if (timer) clearTimeout(timer);
    isConnected = true;
    console.log(`[SUCCESS] Connected to MongoDB database: "${mongoose.connection.name}"`);
  } catch (connErr) {
    console.warn(`\n[MONGODB ATLAS NOTICE] Direct connection to MongoDB Atlas failed:`);
    console.warn(`  Reason: ${connErr.message}`);
    console.warn(`  Common solution: Ensure your current public IP is whitelisted in MongoDB Atlas Network Access.`);
    console.warn(`  Status: All ${normalizedQuestions.length.toLocaleString()} questions are normalized and stored in 'data/question-bank/processed/'.`);
    console.warn(`  Whenever MongoDB is reachable, run 'npm run import-questions' or 'node scripts/import-question-bank.js' to complete sync.\n`);
    process.exit(0);
  }

  if (isConnected && QuestionModel) {
    console.log(`Starting idempotent upsert for ${normalizedQuestions.length.toLocaleString()} questions...`);
    const CHUNK_SIZE = 500;
    let upsertedCount = 0;
    let modifiedCount = 0;

    for (let i = 0; i < normalizedQuestions.length; i += CHUNK_SIZE) {
      const chunk = normalizedQuestions.slice(i, i + CHUNK_SIZE);
      const ops = chunk.map((doc) => ({
        updateOne: {
          filter: { questionKey: doc.questionKey },
          update: { $set: doc },
          upsert: true,
        },
      }));

      const res = await QuestionModel.bulkWrite(ops, { ordered: false });
      upsertedCount += res.upsertedCount || 0;
      modifiedCount += res.modifiedCount || 0;
      process.stdout.write(`  Processed ${Math.min(i + CHUNK_SIZE, normalizedQuestions.length)} / ${normalizedQuestions.length}...\r`);
    }

    console.log(`\n[MONGODB IMPORT COMPLETE]`);
    console.log(`  - New questions inserted : ${upsertedCount.toLocaleString()}`);
    console.log(`  - Existing updated       : ${modifiedCount.toLocaleString()}`);
    console.log(`  - Total in DB            : ${await QuestionModel.countDocuments()}`);

    await mongoose.disconnect();
    console.log("MongoDB connection closed cleanly.");
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("Fatal importer error:", err);
  process.exit(1);
});
