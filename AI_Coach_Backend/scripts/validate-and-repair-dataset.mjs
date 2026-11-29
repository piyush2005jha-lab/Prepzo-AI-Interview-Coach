/**
 * Prepzo Permanent Automated Dataset Audit, Repair & CI Validation Framework
 *
 * Audits 100% of questions in MongoDB across all categories:
 * - Restores missing problem statement conditions/bullets from raw datasets
 * - Regenerates accurate metadata-driven inputFormat & outputFormat (fixes all truncated split(",") formats)
 * - Populates verified referenceSolutions.python from LeetCodeDataset completions
 * - Deduplicates & validates public and hidden test cases
 * - Assigns accurate type-aware evaluationStrategy (including unordered_outer_ordered_inner & unordered_nested)
 * - Classifies every record with validationStatus ("validated" | "quarantined" | "rejected") & datasetVersion
 * - Produces machine-readable JSON report at data/question-bank/processed/dataset-audit-report.json
 *
 * Usage:
 *   node scripts/validate-and-repair-dataset.mjs              # Repair & validate all questions
 *   node scripts/validate-and-repair-dataset.mjs --ci-check   # Read-only CI check (exits 1 if any unquarantined invalid questions)
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Question from "../src/models/Question.js";
import {
  classifyQuestionDomain,
  validateTestCase,
} from "../src/services/dsaQuestionValidator.service.js";
import {
  DATASET_VERSION,
  generateInputOutputFormatsFromMetadata,
  htmlToCleanProblemMarkdown,
  stripTrailingEmptySections,
  hasMissingConditionBullets,
  isTruncatedInputFormat,
  validateQuestionRecord,
} from "../src/services/datasetValidation.service.js";
import {
  inferReturnType,
  resolveEvaluationStrategy,
} from "../src/services/outputEvaluator.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");
const RAW_DSA_DIR = path.join(BACKEND_ROOT, "data", "question-bank", "raw", "dsa");
const REPORT_OUT_PATH = path.join(BACKEND_ROOT, "data", "question-bank", "processed", "dataset-audit-report.json");

dotenv.config({ path: path.join(BACKEND_ROOT, ".env") });

const isCiCheck = process.argv.includes("--ci-check");

function normalizeSlugFromQuestion(q) {
  if (q.externalUrl) {
    const m = String(q.externalUrl).match(/problems\/([^/?#]+)/i);
    if (m) return m[1].toLowerCase();
  }
  return String(q.questionText || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function loadRawDsaSources() {
  const newfacadeBySlug = new Map();
  const newfacadeById = new Map();
  const imrajBySlug = new Map();
  const imrajByTitle = new Map();

  if (fs.existsSync(RAW_DSA_DIR)) {
    for (const fn of ["LeetCodeDataset-v0.3.1-test.jsonl.gz", "LeetCodeDataset-v0.3.1-train.jsonl.gz"]) {
      const fPath = path.join(RAW_DSA_DIR, fn);
      if (!fs.existsSync(fPath)) continue;
      const raw = zlib.gunzipSync(fs.readFileSync(fPath)).toString("utf-8");
      for (const line of raw.split("\n")) {
        if (!line.trim()) continue;
        try {
          const item = JSON.parse(line);
          if (item.task_id) newfacadeBySlug.set(String(item.task_id).toLowerCase(), item);
          if (item.question_id) newfacadeById.set(String(item.question_id), item);
        } catch {
          // ignore malformed jsonl line
        }
      }
    }

    const imrajFile = path.join(RAW_DSA_DIR, "imraj_leetcode_questions.json");
    if (fs.existsSync(imrajFile)) {
      try {
        const list = JSON.parse(fs.readFileSync(imrajFile, "utf-8"));
        for (const q of list) {
          const m = String(q.question_link || "").match(/problems\/([^/?#]+)/i);
          if (m) imrajBySlug.set(m[1].toLowerCase(), q);
          if (q.title) imrajByTitle.set(String(q.title).toLowerCase().replace(/[^a-z0-9]/g, ""), q);
        }
      } catch {
        // ignore
      }
    }
  }

  return { newfacadeBySlug, newfacadeById, imrajBySlug, imrajByTitle };
}

function dedupeAndCleanTestCases(list = []) {
  if (!Array.isArray(list)) return { cleaned: [], removedInvalid: 0, removedDuplicate: 0 };
  const cleaned = [];
  const seen = new Set();
  let removedInvalid = 0;
  let removedDuplicate = 0;

  for (const tc of list) {
    const check = validateTestCase(tc);
    if (!check.valid) {
      removedInvalid++;
      continue;
    }
    const key = `${String(tc.input || "").trim()}::${String(tc.expectedOutput || "").trim()}`;
    if (seen.has(key)) {
      removedDuplicate++;
      continue;
    }
    seen.add(key);
    cleaned.push(tc);
  }
  return { cleaned, removedInvalid, removedDuplicate };
}

async function main() {
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is not set.");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 20000,
    connectTimeoutMS: 20000,
  });

  const { newfacadeBySlug, newfacadeById, imrajBySlug, imrajByTitle } = loadRawDsaSources();
  console.log(
    `Loaded raw DSA sources: newfacade=${newfacadeBySlug.size}, imraj=${imrajBySlug.size}`
  );

  const allQuestions = await Question.find({})
    .select("+hiddenTestCases +referenceSolutions")
    .lean();

  const stats = {
    datasetVersion: DATASET_VERSION,
    auditedAt: new Date().toISOString(),
    mode: isCiCheck ? "ci-check" : "repair-and-validate",
    totalQuestions: allQuestions.length,
    totalAudited: 0,
    totalCorrected: 0,
    validatedCount: 0,
    quarantinedCount: 0,
    rejectedCount: 0,
    descriptionsRestored: 0,
    inputFormatsFixed: 0,
    referenceSolutionsPopulated: 0,
    referenceSolutionsTotal: 0,
    invalidTestCasesRemoved: 0,
    duplicateTestCasesRemoved: 0,
    reclassifiedCount: 0,
    byCategory: {},
    byStrategy: {},
    languageCoverage: { java: 0, cpp: 0, python: 0, javascript: 0, allFour: 0 },
    quarantinedSamples: [],
  };

  const bulkOps = [];

  for (const q of allQuestions) {
    stats.totalAudited++;
    const cat = q.category || "Uncategorized";
    stats.byCategory[cat] = (stats.byCategory[cat] || 0) + 1;

    const patch = {};
    let modified = false;

    const isDsa = q.category === "Data Structures & Algorithms" || q.questionType === "coding";
    const working = { ...q };

    if (isDsa) {
      // 1. Domain purity check
      const domain = classifyQuestionDomain(working);
      if (!domain.isDsaEligible) {
        if (domain.domain === "SQL" || domain.domain === "DATABASE") {
          patch.category = "Database & SQL";
          patch.questionType = "technical";
          working.category = "Database & SQL";
          working.questionType = "technical";
          stats.reclassifiedCount++;
          modified = true;
        } else if (domain.domain === "SHELL") {
          patch.category = "Shell & CLI";
          patch.questionType = "technical";
          working.category = "Shell & CLI";
          working.questionType = "technical";
          stats.reclassifiedCount++;
          modified = true;
        }
      }
    }

    const stillDsa = working.category === "Data Structures & Algorithms";

    if (stillDsa) {
      const slug = normalizeSlugFromQuestion(working);
      const lcNumMatch = String(working.externalId || "").match(/DSA-LC-(\d+)/i);
      const lcNum = lcNumMatch ? lcNumMatch[1] : null;
      const titleKey = String(working.questionText || "").toLowerCase().replace(/[^a-z0-9]/g, "");

      const nf = newfacadeBySlug.get(slug) || (lcNum ? newfacadeById.get(lcNum) : null);
      const im = imrajBySlug.get(slug) || imrajByTitle.get(titleKey);

      // 2. Restore complete description if missing, has missing bullets, or has dangling Example 1: stubs
      const curDesc = String(working.description || "");
      const needsDescRepair =
        curDesc.trim().length < 35 ||
        hasMissingConditionBullets(curDesc) ||
        /\n\s*Example\s*1\s*:\s*(?:\n\s*Example\s*\d+\s*:\s*)*\n\s*Constraints\s*:\s*$/i.test(curDesc);

      if (needsDescRepair) {
        let betterDesc = "";
        if (nf?.problem_description && !hasMissingConditionBullets(nf.problem_description)) {
          betterDesc = stripTrailingEmptySections(nf.problem_description);
        } else if (im?.description) {
          betterDesc = htmlToCleanProblemMarkdown(im.description);
        } else if (curDesc.trim()) {
          betterDesc = stripTrailingEmptySections(curDesc);
        }

        if (betterDesc && betterDesc !== curDesc) {
          patch.description = betterDesc;
          working.description = betterDesc;
          stats.descriptionsRestored++;
          modified = true;
        }
      }

      // 3. Fix truncated or example-split inputFormat & outputFormat from typed function signatures
      const needsIoFix =
        isTruncatedInputFormat(working.inputFormat) ||
        /^Input:\s*/i.test(String(working.inputFormat || "")) ||
        /^Output:\s*Return format matching/i.test(String(working.outputFormat || ""));
      if (needsIoFix) {
        const io = generateInputOutputFormatsFromMetadata(working);
        if (io.inputFormat !== working.inputFormat) {
          patch.inputFormat = io.inputFormat;
          working.inputFormat = io.inputFormat;
          stats.inputFormatsFixed++;
          modified = true;
        }
        if (io.outputFormat !== working.outputFormat) {
          patch.outputFormat = io.outputFormat;
          working.outputFormat = io.outputFormat;
          modified = true;
        }
      }

      // 4. Populate verified Python reference solution from LeetCodeDataset completion
      const hasExistingPyRef = Boolean(working.referenceSolutions?.python && String(working.referenceSolutions.python).trim().length > 20);
      if (!hasExistingPyRef && nf?.completion && String(nf.completion).trim().length > 20) {
        patch["referenceSolutions.python"] = String(nf.completion).trim();
        working.referenceSolutions = {
          ...(working.referenceSolutions || {}),
          python: String(nf.completion).trim(),
        };
        stats.referenceSolutionsPopulated++;
        modified = true;
      }
      if (working.referenceSolutions?.python || working.referenceSolutions?.java || working.referenceSolutions?.cpp || working.referenceSolutions?.javascript) {
        stats.referenceSolutionsTotal++;
      }

      // 5. Clean & deduplicate public and hidden test cases
      const pubClean = dedupeAndCleanTestCases(working.testCases || []);
      const hidClean = dedupeAndCleanTestCases(working.hiddenTestCases || []);
      if (pubClean.removedInvalid > 0 || pubClean.removedDuplicate > 0) {
        patch.testCases = pubClean.cleaned;
        working.testCases = pubClean.cleaned;
        stats.invalidTestCasesRemoved += pubClean.removedInvalid;
        stats.duplicateTestCasesRemoved += pubClean.removedDuplicate;
        modified = true;
      }
      if (hidClean.removedInvalid > 0 || hidClean.removedDuplicate > 0) {
        patch.hiddenTestCases = hidClean.cleaned;
        working.hiddenTestCases = hidClean.cleaned;
        stats.invalidTestCasesRemoved += hidClean.removedInvalid;
        stats.duplicateTestCasesRemoved += hidClean.removedDuplicate;
        modified = true;
      }

      // 6. Assign accurate output comparison strategy
      const retType = inferReturnType(working, "java");
      const resolved = resolveEvaluationStrategy(
        { ...working, evaluationStrategy: undefined },
        { returnType: retType }
      );
      const isOrderInsens = [
        "unordered_collection",
        "unordered_outer_ordered_inner",
        "unordered_nested",
        "multiset",
      ].includes(resolved.strategy);

      if (working.evaluationStrategy !== resolved.strategy || Boolean(working.orderInsensitive) !== isOrderInsens) {
        patch.evaluationStrategy = resolved.strategy;
        patch.orderInsensitive = isOrderInsens;
        working.evaluationStrategy = resolved.strategy;
        working.orderInsensitive = isOrderInsens;
        modified = true;
      }
      stats.byStrategy[resolved.strategy] = (stats.byStrategy[resolved.strategy] || 0) + 1;

      // Track language coverage
      const sc = working.starterCode || {};
      const hasJ = Boolean(sc.java && sc.java.trim().length > 10);
      const hasC = Boolean(sc.cpp && sc.cpp.trim().length > 10);
      const hasP = Boolean(sc.python && sc.python.trim().length > 10);
      const hasJS = Boolean(sc.javascript && sc.javascript.trim().length > 10);
      if (hasJ) stats.languageCoverage.java++;
      if (hasC) stats.languageCoverage.cpp++;
      if (hasP) stats.languageCoverage.python++;
      if (hasJS) stats.languageCoverage.javascript++;
      if (hasJ && hasC && hasP && hasJS) stats.languageCoverage.allFour++;
    }

    // 7. Run permanent automated validator
    const validation = validateQuestionRecord(working);
    if (validation.validationStatus === "validated") stats.validatedCount++;
    else if (validation.validationStatus === "quarantined") {
      stats.quarantinedCount++;
      if (stats.quarantinedSamples.length < 25) {
        stats.quarantinedSamples.push({
          externalId: working.externalId || working.questionKey,
          title: working.questionText,
          category: working.category,
          issues: validation.issues,
        });
      }
    } else {
      stats.rejectedCount++;
    }

    if (
      working.validationStatus !== validation.validationStatus ||
      working.datasetVersion !== DATASET_VERSION ||
      modified
    ) {
      patch.validationStatus = validation.validationStatus;
      patch.validationIssues = validation.issues;
      patch.datasetVersion = DATASET_VERSION;
      patch.lastValidatedAt = new Date();
      if (modified) stats.totalCorrected++;

      bulkOps.push({
        updateOne: {
          filter: { _id: q._id },
          update: { $set: patch },
        },
      });
    }
  }

  if (!isCiCheck && bulkOps.length > 0) {
    const CHUNK = 500;
    for (let i = 0; i < bulkOps.length; i += CHUNK) {
      await Question.bulkWrite(bulkOps.slice(i, i + CHUNK), { ordered: false });
    }
    console.log(`Committed ${bulkOps.length} MongoDB question updates.`);
  }

  // Write machine-readable audit report
  fs.mkdirSync(path.dirname(REPORT_OUT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_OUT_PATH, JSON.stringify(stats, null, 2), "utf-8");

  console.log("=== PREPZO DATASET AUDIT SUMMARY ===");
  console.log(JSON.stringify(stats, null, 2));

  await mongoose.disconnect();

  if (isCiCheck && bulkOps.length > 0) {
    console.error(`CI CHECK FAILED: ${bulkOps.length} question(s) are out of sync with validation/schema requirements.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
