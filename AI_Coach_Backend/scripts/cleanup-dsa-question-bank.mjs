/**
 * Prepzo DSA Question Bank Audit & Cleanup Script
 *
 * 1. Reclassifies SQL, Database, Shell, and Pandas problems out of "Data Structures & Algorithms".
 * 2. Strips malformed/ASCII-table/heading test cases and repairs recoverable test cases.
 * 3. Replaces generic Object-args templates with concrete typed templates when inferable,
 *    and marks incomplete DSA questions as "needs_manual_review".
 *
 * Usage:
 *   node scripts/cleanup-dsa-question-bank.mjs [--dry-run]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import Question from "../src/models/Question.js";
import {
  classifyQuestionDomain,
  filterValidTestCases,
  hasGenericOrInvalidTemplate,
  inferSignatureSpecFromTestCases,
  generateTypedTemplates,
  isMalformedTestValue,
  parseExampleText,
  validateDsaCodingQuestion,
} from "../src/services/dsaQuestionValidator.service.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");

dotenv.config({ path: path.join(BACKEND_ROOT, ".env") });

const isDryRun = process.argv.includes("--dry-run");

function loadMergedSourceIndex() {
  const mergedPath = path.join(BACKEND_ROOT, "data/question-bank/raw/dsa/merged_problems.json");
  const bySlug = new Map();
  const byId = new Map();
  if (!fs.existsSync(mergedPath)) return { bySlug, byId };
  const raw = JSON.parse(fs.readFileSync(mergedPath, "utf-8"));
  const list = raw.questions || raw;
  for (const p of list) {
    if (p.problem_slug) bySlug.set(p.problem_slug.toLowerCase(), p);
    if (p.frontend_id) byId.set(String(p.frontend_id), p);
    if (p.problem_id) byId.set(String(p.problem_id), p);
  }
  return { bySlug, byId };
}

async function main() {
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is required.");
    process.exit(1);
  }

  const { bySlug, byId } = loadMergedSourceIndex();
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000, family: 4 });

  const dsaDocs = await Question.find({ category: "Data Structures & Algorithms" }).lean();
  const summary = {
    scannedDsa: dsaDocs.length,
    reclassifiedSqlDatabase: 0,
    reclassifiedShell: 0,
    reclassifiedPandas: 0,
    cleanedMalformedTestCases: 0,
    upgradedTemplates: 0,
    markedNeedsManualReview: 0,
    validExecutionReadyDsa: 0,
    dryRun: isDryRun,
  };

  const bulkOps = [];

  for (const q of dsaDocs) {
    const rawId = String(q.externalId || "").replace(/^DSA-LC-/i, "");
    const slug = (q.externalUrl || "").match(/problems\/([^\/\?#]+)/)?.[1]?.toLowerCase() || "";
    const sourceMeta = bySlug.get(slug) || byId.get(rawId) || null;

    const domain = classifyQuestionDomain(q, sourceMeta);

    if (!domain.isDsaEligible) {
      if (domain.suggestedCategory === "Database & SQL") summary.reclassifiedSqlDatabase++;
      else if (domain.suggestedCategory === "Shell & CLI") summary.reclassifiedShell++;
      else summary.reclassifiedPandas++;

      const newTags = Array.from(
        new Set([...(q.tags || []).filter((t) => String(t).toLowerCase() !== "dsa"), domain.domain])
      );

      bulkOps.push({
        updateOne: {
          filter: { _id: q._id },
          update: {
            $set: {
              category: domain.suggestedCategory,
              topic: domain.suggestedCategory,
              questionType: "technical",
              tags: newTags,
              testCases: [],
              hiddenTestCases: [],
              starterCode: {},
              functionSignatures: {},
              enrichmentStatus: "unavailable",
              "enrichmentMetadata.status": "unavailable",
              "enrichmentMetadata.executionVerified": false,
              "enrichmentMetadata.testCasesCount": 0,
              "enrichmentMetadata.hiddenTestCasesCount": 0,
              "enrichmentMetadata.validationEvidence": `Reclassified out of DSA coding (${domain.reasons.join(", ")})`,
            },
          },
        },
      });
      continue;
    }

    // Genuine DSA candidate: clean test cases & examples
    const origTestCases = Array.isArray(q.testCases) ? q.testCases : [];
    let validTestCases = filterValidTestCases(origTestCases);

    // Attempt recovery from sourceMeta examples if public test cases were malformed
    if (validTestCases.length === 0 && Array.isArray(sourceMeta?.examples)) {
      const recovered = [];
      for (const ex of sourceMeta.examples) {
        const parsed = parseExampleText(ex.example_text || "");
        if (parsed.valid) {
          recovered.push({
            id: `sample-${recovered.length + 1}`,
            input: parsed.input,
            expectedOutput: parsed.output,
            isHidden: false,
            explanation: parsed.explanation || undefined,
          });
        }
      }
      if (recovered.length > 0) {
        validTestCases = recovered;
      }
    }

    const origExamples = Array.isArray(q.examples) ? q.examples : [];
    const cleanExamples = origExamples.filter(
      (ex) => ex && !isMalformedTestValue(ex.inputText) && !isMalformedTestValue(ex.outputText)
    );

    const tcChanged = validTestCases.length !== origTestCases.length;
    if (tcChanged) summary.cleanedMalformedTestCases++;

    // Check starterCode / templates
    let starterCode = q.starterCode || {};
    let functionSignatures = q.functionSignatures || {};
    let templateChanged = false;

    if (!hasGenericOrInvalidTemplate(starterCode).valid && validTestCases.length > 0) {
      const fnName = (slug || q.questionText || "solve")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
      const spec = inferSignatureSpecFromTestCases(fnName, validTestCases);
      const generated = spec ? generateTypedTemplates(spec) : null;
      if (generated) {
        starterCode = generated.starterCode;
        functionSignatures = generated.functionSignatures;
        templateChanged = true;
        summary.upgradedTemplates++;
      }
    }

    const candidateDoc = {
      ...q,
      testCases: validTestCases,
      examples: cleanExamples,
      starterCode,
      functionSignatures,
    };

    const validation = validateDsaCodingQuestion(candidateDoc, sourceMeta);
    if (validation.valid) {
      summary.validExecutionReadyDsa++;
      if (tcChanged || templateChanged) {
        bulkOps.push({
          updateOne: {
            filter: { _id: q._id },
            update: {
              $set: {
                testCases: validTestCases,
                examples: cleanExamples,
                starterCode,
                functionSignatures,
                "enrichmentMetadata.testCasesCount": validTestCases.length,
              },
            },
          },
        });
      }
    } else {
      summary.markedNeedsManualReview++;
      bulkOps.push({
        updateOne: {
          filter: { _id: q._id },
          update: {
            $set: {
              testCases: validTestCases,
              examples: cleanExamples,
              enrichmentStatus: "needs_manual_review",
              "enrichmentMetadata.status": "needs_manual_review",
              "enrichmentMetadata.testCasesCount": validTestCases.length,
              "enrichmentMetadata.validationEvidence": `Excluded from DSA mock sessions: ${validation.errors.join("; ")}`,
            },
          },
        },
      });
    }
  }

  if (!isDryRun && bulkOps.length > 0) {
    const chunkSize = 200;
    for (let i = 0; i < bulkOps.length; i += chunkSize) {
      await Question.bulkWrite(bulkOps.slice(i, i + chunkSize), { ordered: false });
    }
  }

  console.log("DSA Question Bank Audit & Cleanup Summary:");
  console.log(JSON.stringify({ ...summary, bulkOperationsApplied: isDryRun ? 0 : bulkOps.length }, null, 2));

  await mongoose.connection.close();
}

main().catch((err) => {
  console.error("Cleanup script failed:", err.message);
  process.exit(1);
});
