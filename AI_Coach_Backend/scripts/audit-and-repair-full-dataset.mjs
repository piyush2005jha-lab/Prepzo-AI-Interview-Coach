/**
 * Prepzo Complete Dataset Audit & Correction Pipeline
 *
 * Audits every question across ALL categories in MongoDB:
 * - Removes corrupted records (missing questionText/category) and exact duplicate normalized keys
 * - Verifies zero SQL/Database/Shell/Pandas problems exist inside DSA
 * - Persists canonical `evaluationStrategy` and `orderInsensitive` on every DSA question
 * - Normalizes whitespace, difficulty, company tags, and topic strings
 * - Generates a verified JSON audit summary in data/question-bank/processed/full_dataset_audit.json
 *
 * Usage:
 *   node scripts/audit-and-repair-full-dataset.mjs [--dry-run]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Question from "../src/models/Question.js";
import {
  classifyQuestionDomain,
  validateDsaCodingQuestion,
} from "../src/services/dsaQuestionValidator.service.js";
import {
  inferReturnType,
  resolveEvaluationStrategy,
} from "../src/services/outputEvaluator.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");

dotenv.config({ path: path.join(BACKEND_ROOT, ".env") });

const isDryRun = process.argv.includes("--dry-run");
const ALLOWED_DIFFICULTIES = new Set(["Easy", "Medium", "Hard"]);

function normalizeCompanyList(companies) {
  if (!Array.isArray(companies)) return [];
  const cleaned = companies
    .map((c) => String(c || "").trim())
    .filter((c) => c.length > 0 && c.length <= 60 && !/^n\/?a$/i.test(c));
  return Array.from(new Set(cleaned));
}

async function main() {
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is required.");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000, family: 4 });
  const allDocs = await Question.find({}).lean();

  const report = {
    auditedAt: new Date().toISOString(),
    dryRun: isDryRun,
    totalScanned: allDocs.length,
    categoryCounts: {},
    corruptedRemoved: 0,
    duplicatesRemoved: 0,
    nonDsaInDsaReclassified: 0,
    dsaValidExecutionReady: 0,
    dsaExcludedNeedsReview: 0,
    dsaStrategiesAssigned: {},
    topicsOrCompaniesNormalized: 0,
    difficultiesCorrected: 0,
    totalUpdatesApplied: 0,
    totalDeletesApplied: 0,
  };

  const seenNormalized = new Map();
  const deleteIds = [];
  const updateOps = [];

  for (const q of allDocs) {
    const text = String(q.questionText || "").trim();
    const cat = String(q.category || "").trim();

    // 1. Detect corrupted records (empty questionText or category)
    if (!text || text.length < 3 || !cat) {
      report.corruptedRemoved++;
      deleteIds.push(q._id);
      continue;
    }

    // 2. Detect exact normalized duplicates within the same category
    const normSig = `${cat.toLowerCase()}::${text.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    if (seenNormalized.has(normSig)) {
      report.duplicatesRemoved++;
      deleteIds.push(q._id);
      continue;
    }
    seenNormalized.set(normSig, q._id);

    report.categoryCounts[cat] = (report.categoryCounts[cat] || 0) + 1;

    const patch = {};
    let needsUpdate = false;

    // 3. Difficulty normalization
    if (!ALLOWED_DIFFICULTIES.has(q.difficulty)) {
      patch.difficulty = "Medium";
      report.difficultiesCorrected++;
      needsUpdate = true;
    }

    // 4. Companies & topic normalization
    const normCompanies = normalizeCompanyList(q.companies);
    if (JSON.stringify(normCompanies) !== JSON.stringify(q.companies || [])) {
      patch.companies = normCompanies;
      report.topicsOrCompaniesNormalized++;
      needsUpdate = true;
    }

    if (!q.topic || !String(q.topic).trim()) {
      patch.topic = cat === "Data Structures & Algorithms" ? "Algorithms" : cat;
      report.topicsOrCompaniesNormalized++;
      needsUpdate = true;
    }

    // 5. DSA-specific audit: domain exclusion, strategy assignment, execution-readiness validation
    if (cat === "Data Structures & Algorithms") {
      const domain = classifyQuestionDomain(q);
      if (!domain.isDsaEligible) {
        report.nonDsaInDsaReclassified++;
        patch.category = domain.suggestedCategory;
        patch.topic = domain.suggestedCategory;
        patch.questionType = "technical";
        patch.enrichmentStatus = "unavailable";
        needsUpdate = true;
      } else {
        const retType = inferReturnType(q, "java");
        const strat = resolveEvaluationStrategy(q, { returnType: retType });
        const strategyName = strat.strategy;
        const orderInsensitive = strategyName === "unordered_collection";
        report.dsaStrategiesAssigned[strategyName] =
          (report.dsaStrategiesAssigned[strategyName] || 0) + 1;

        if (q.evaluationStrategy !== strategyName || Boolean(q.orderInsensitive) !== orderInsensitive) {
          patch.evaluationStrategy = strategyName;
          patch.orderInsensitive = orderInsensitive;
          needsUpdate = true;
        }

        const validation = validateDsaCodingQuestion(q);
        if (validation.valid) {
          report.dsaValidExecutionReady++;
        } else {
          report.dsaExcludedNeedsReview++;
          if (q.enrichmentStatus !== "needs_manual_review") {
            patch.enrichmentStatus = "needs_manual_review";
            needsUpdate = true;
          }
        }
      }
    }

    if (needsUpdate) {
      updateOps.push({
        updateOne: {
          filter: { _id: q._id },
          update: { $set: patch },
        },
      });
    }
  }

  if (!isDryRun) {
    if (deleteIds.length > 0) {
      await Question.deleteMany({ _id: { $in: deleteIds } });
      report.totalDeletesApplied = deleteIds.length;
    }
    const chunkSize = 250;
    for (let i = 0; i < updateOps.length; i += chunkSize) {
      await Question.bulkWrite(updateOps.slice(i, i + chunkSize), { ordered: false });
    }
    report.totalUpdatesApplied = updateOps.length;
  }

  const outPath = path.join(BACKEND_ROOT, "data/question-bank/processed/full_dataset_audit.json");
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf-8");

  console.log("Full Dataset Audit & Correction Report:");
  console.log(JSON.stringify(report, null, 2));

  await mongoose.connection.close();
}

main().catch((err) => {
  console.error("Full dataset audit failed:", err.message);
  process.exit(1);
});
