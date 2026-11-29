import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Interview from "../src/models/Interview.js";
import { enforceStrictIntegrityPolicy } from "../src/services/evaluation/strictIntegrityPolicy.service.js";
import { evaluateSubmission } from "../src/services/evaluation/centralEvaluationPipeline.service.js";
import { persistEvaluationToInterviewDoc } from "../src/services/evaluation/evaluationQueue.service.js";
import { getValidScore } from "../src/services/canonicalInterview.service.js";
import {
  serializeInterviewSummary,
  buildSessionReport,
} from "../src/controllers/interview.controller.js";

const SAMPLE_QUESTION = {
  questionKey: "dsa_lc_187_repeated_dna",
  externalId: "DSA-LC-187",
  questionText: "Repeated DNA Sequences",
  category: "Data Structures & Algorithms",
  topic: "Hash Table, Sliding Window",
  difficulty: "Medium",
  questionType: "coding",
  starterCode: {
    python: "class Solution:\n    def findRepeatedDnaSequences(self, s: str) -> List[str]:\n        pass\n",
  },
};

const SAMPLE_PYTHON_SOLUTION = `class Solution:
    def findRepeatedDnaSequences(self, s: str) -> List[str]:
        seen = set()
        repeated = set()
        for i in range(len(s) - 9):
            seq = s[i:i+10]
            if seq in seen:
                repeated.add(seq)
            else:
                seen.add(seq)
        return sorted(repeated)
`;

function makePerfectGeminiCaller() {
  return async () =>
    JSON.stringify({
      evaluationStatus: "completed",
      answerType: "coding",
      technicalScore: 100,
      metricScores: {
        functionalCorrectness: 30,
        edgeCaseHandling: 15,
        timeComplexity: 15,
        spaceComplexity: 10,
        algorithmAndApproach: 10,
        codeQualityAndReadability: 10,
        questionRelevance: 10,
      },
      correctnessAssessment: "All test cases pass with optimal O(n) sliding window hashing.",
      completenessScore: 100,
      relevanceScore: 100,
      complexityAnalysis: { timeComplexity: "O(n)", spaceComplexity: "O(n)", reasoning: "Single pass set lookup." },
      originalityAssessment: "Clean standard solution.",
      measuredPlagiarismSimilarity: null,
      integrityRiskLevel: "LOW", // Gemini tries to assign LOW risk and 100/100 marks!
      integrityEvidence: ["Gemini saw clean code."],
      analysisConfidence: 95,
      strengths: ["Optimal linear time complexity."],
      weaknesses: [],
      mistakes: [],
      missingConcepts: [],
      improvementSuggestions: ["Consider rolling hash for memory optimization."],
      recommendedApproach: "Use two sets over 10-char substrings.",
      idealAnswer: SAMPLE_PYTHON_SOLUTION,
      finalInterviewerFeedback: "Technically sound implementation.",
    });
}

describe("Strict Interview Integrity Score Override & Mongoose Validation Fixes", () => {
  it("1. Fully pasted code (100% paste, 0 manual typing) overrides final score to 0 and DISQUALIFIED even if Gemini gives 100/100", async () => {
    const out = await evaluateSubmission({
      answerType: "coding",
      question: SAMPLE_QUESTION,
      code: SAMPLE_PYTHON_SOLUTION,
      language: "python",
      executionResult: { success: true, allPassed: true, passedTestCases: 10, failedTestCases: 0, totalTestCases: 10 },
      telemetry: {
        consentGiven: true,
        pasteEvents: 2,
        pastedChars: SAMPLE_PYTHON_SOLUTION.length,
        manualTypedChars: 0,
        pastePercentage: 100,
        unusualInsertions: 2,
        tabSwitches: 1,
      },
      skipSandboxExecution: true,
      geminiCaller: makePerfectGeminiCaller(),
    });

    assert.equal(out.ok, true);
    assert.equal(out.evaluation.rawTechnicalScore, 100);
    assert.equal(out.evaluation.finalScore, 0);
    assert.equal(out.evaluation.verdict, "DISQUALIFIED");
    assert.equal(out.evaluation.disqualified, true);
    assert.equal(out.evaluation.integrityViolation, true);
    assert.equal(out.evaluation.skipFollowUpQuestions, true);
    assert.equal(out.evaluation.integrityRiskLevel, "HIGH");
    assert.equal(out.evaluation.violationReason, "Complete prohibited code paste detected.");
  });

  it("2. Manually written solution (0% paste, manual typing > 0) preserves full score and is NOT disqualified", async () => {
    const out = await evaluateSubmission({
      answerType: "coding",
      question: SAMPLE_QUESTION,
      code: SAMPLE_PYTHON_SOLUTION,
      language: "python",
      executionResult: { success: true, allPassed: true, passedTestCases: 10, failedTestCases: 0, totalTestCases: 10 },
      telemetry: {
        consentGiven: true,
        pasteEvents: 0,
        pastedChars: 0,
        manualTypedChars: 310,
        pastePercentage: 0,
        unusualInsertions: 0,
        tabSwitches: 0,
      },
      skipSandboxExecution: true,
      geminiCaller: makePerfectGeminiCaller(),
    });

    assert.equal(out.ok, true);
    assert.equal(out.evaluation.rawTechnicalScore, 100);
    assert.equal(out.evaluation.finalScore, 100);
    assert.equal(out.evaluation.disqualified, false);
    assert.equal(out.evaluation.integrityViolation, false);
    assert.equal(out.evaluation.verdict, "EVALUATED");
    assert.equal(out.evaluation.skipFollowUpQuestions, false);
  });

  it("3. Partial paste (48% pasted with manual typing, no corpus match) is NOT auto-disqualified and keeps follow-up option", () => {
    const policy = enforceStrictIntegrityPolicy({
      answerType: "coding",
      rawTechnicalScore: 88,
      integrityEvaluation: {
        integrityRiskLevel: "MODERATE",
        pastePercentage: 48,
        measuredPlagiarismSimilarity: null,
        telemetry: {
          hasTelemetry: true,
          pasteEvents: 2,
          manualTypedChars: 160,
          pastePercentage: 48,
          tabSwitches: 1,
        },
      },
    });

    assert.equal(policy.disqualified, false);
    assert.equal(policy.integrityViolation, false);
    assert.equal(policy.finalScore, 88);
    assert.equal(policy.skipFollowUpQuestions, false);
    assert.equal(policy.requiresFollowUpVerification, true);
  });

  it("4. Confirmed plagiarism (exact hash / >=90% reference match) triggers DISQUALIFIED and 0 final score", () => {
    const policy = enforceStrictIntegrityPolicy({
      answerType: "coding",
      rawTechnicalScore: 96,
      integrityEvaluation: {
        integrityRiskLevel: "HIGH",
        measuredPlagiarismSimilarity: 100,
        similarityBreakdown: {
          exactHashMatch: true,
          tokenSimilarity: 100,
          astSimilarity: 100,
          isCanonicalShortAlgorithm: false,
          matchedReference: { sourceProvenance: "ai_chatgpt" },
        },
        rawOriginalityReport: { comparisonSourceCount: 2 },
      },
    });

    assert.equal(policy.disqualified, true);
    assert.equal(policy.integrityViolation, true);
    assert.equal(policy.verdict, "DISQUALIFIED");
    assert.equal(policy.finalScore, 0);
    assert.equal(policy.rawTechnicalScore, 96);
    assert.equal(policy.skipFollowUpQuestions, true);
    assert.match(policy.violationReason, /Confirmed plagiarism detected/i);
  });

  it("5. Suspected AI assistance ONLY (AI stylistic signal without paste/corpus violation) does NOT auto-disqualify", () => {
    const policy = enforceStrictIntegrityPolicy({
      answerType: "coding",
      rawTechnicalScore: 92,
      integrityEvaluation: {
        integrityRiskLevel: "MODERATE",
        pastePercentage: 0,
        measuredPlagiarismSimilarity: null,
        aiAuthorshipAssessment: { likelihood: "HIGH", indicatorScore: 85 },
        telemetry: { hasTelemetry: true, pasteEvents: 0, manualTypedChars: 420, pastePercentage: 0 },
      },
    });

    assert.equal(policy.disqualified, false);
    assert.equal(policy.integrityViolation, false);
    assert.equal(policy.finalScore, 92);
    assert.notEqual(policy.verdict, "DISQUALIFIED");
  });

  it("6. Missing telemetry & no comparison corpus returns INCONCLUSIVE and NEVER disqualifies", () => {
    const policy = enforceStrictIntegrityPolicy({
      answerType: "coding",
      rawTechnicalScore: 84,
      integrityEvaluation: {
        integrityRiskLevel: "INCONCLUSIVE",
        pastePercentage: null,
        measuredPlagiarismSimilarity: null,
        telemetry: { hasTelemetry: false, pasteEvents: 0, pastePercentage: null, manualTypedChars: null },
      },
    });

    assert.equal(policy.disqualified, false);
    assert.equal(policy.integrityViolation, false);
    assert.equal(policy.finalScore, 84);
  });

  it("7. Gemini API failure returns explicit failure without fabricating scores or false disqualification", async () => {
    const out = await evaluateSubmission({
      answerType: "coding",
      question: SAMPLE_QUESTION,
      code: SAMPLE_PYTHON_SOLUTION,
      language: "python",
      executionResult: { success: true, allPassed: true, passedTestCases: 10, failedTestCases: 0, totalTestCases: 10 },
      skipSandboxExecution: true,
      geminiCaller: async () => {
        throw new Error("Gemini API 503 unavailable");
      },
    });

    assert.equal(out.ok, false);
    assert.equal(out.evaluationStatus, "failed");
    assert.equal(out.evaluation, null);
  });

  it("8. Text interview complete prohibited paste enforces DISQUALIFIED and 0 score", () => {
    const policy = enforceStrictIntegrityPolicy({
      answerType: "text",
      rawTechnicalScore: 90,
      integrityEvaluation: {
        integrityRiskLevel: "HIGH",
        pastePercentage: 100,
        telemetry: { hasTelemetry: true, pasteEvents: 1, manualTypedChars: 0, pastePercentage: 100 },
      },
    });

    assert.equal(policy.disqualified, true);
    assert.equal(policy.finalScore, 0);
    assert.equal(policy.verdict, "DISQUALIFIED");
    assert.equal(policy.violationReason, "Complete prohibited answer paste detected.");
  });

  it("9. Mongoose Interview validation succeeds on follow-up partial updates (no Cast to Object failed for undefined)", async () => {
    const doc = new Interview({
      userId: new mongoose.Types.ObjectId(),
      title: "DSA Coding Mock — Repeated DNA Sequences",
      role: "Software Engineer",
      topics: ["Hash Table"],
      status: "in_progress",
      questions: [
        {
          questionKey: SAMPLE_QUESTION.questionKey,
          questionText: SAMPLE_QUESTION.questionText,
          questionType: "coding",
          category: SAMPLE_QUESTION.category,
        },
      ],
    });

    persistEvaluationToInterviewDoc(doc, doc.questions[0], {
      answerType: "coding",
      submission: { sourceCode: SAMPLE_PYTHON_SOLUTION, programmingLanguage: "python" },
      submissionHash: "hash123",
      executionResult: { success: true, allPassed: true, passedTestCases: 10, failedTestCases: 0, totalTestCases: 10 },
      integrityEvaluation: {
        integrityRiskLevel: "MODERATE",
        pastePercentage: 45,
        telemetry: { hasTelemetry: true, pasteEvents: 1, manualTypedChars: 120, pastePercentage: 45 },
      },
      evaluation: {
        answerType: "coding",
        technicalScore: 90,
        completenessScore: 90,
        relevanceScore: 100,
        metricScores: { functionalCorrectness: 30, edgeCaseHandling: 15, timeComplexity: 15, spaceComplexity: 10, algorithmAndApproach: 10, codeQualityAndReadability: 5, questionRelevance: 5 },
        complexityAnalysis: { timeComplexity: "O(n)", spaceComplexity: "O(n)" },
        originalityAssessment: "Partial paste noted.",
        measuredPlagiarismSimilarity: null,
        integrityRiskLevel: "MODERATE",
        integrityEvidence: ["45% pasted"],
        analysisConfidence: 80,
        strengths: ["Passes tests"],
        weaknesses: [],
        mistakes: [],
        missingConcepts: [],
        improvementSuggestions: [],
        recommendedApproach: "Sliding window",
        idealAnswer: SAMPLE_PYTHON_SOLUTION,
        finalInterviewerFeedback: "Good solution.",
      },
      evaluationModel: "gemini-2.5-flash",
    });

    // Simulate follow-up partial update via doc.set (exact pattern used in evaluateDynamicFollowUpsEndpoint)
    doc.score = 80;
    doc.rating = "Good";
    doc.set("evaluation.overallScore", 80);
    doc.set("evaluation.technicalScore", 90);
    doc.set("evaluation.integritySummary", {
      ...doc.questions[0].integrityEvaluation,
      conceptualUnderstandingScore: 70,
      independentProblemSolvingScore: 70,
      requiresFollowUpVerification: false,
    });

    // Must validate cleanly with zero Mongoose CastErrors on recommendedNextMock / overallRubricSummary!
    await assert.doesNotReject(async () => {
      await doc.validate();
    });
  });

  it("10. Persistence & Analytics consistency: Disqualified session reports score=0 & DISQUALIFIED across Dashboard, History, and Report", async () => {
    const doc = new Interview({
      userId: new mongoose.Types.ObjectId(),
      title: "DSA Coding Mock — Repeated DNA Sequences",
      role: "Software Engineer",
      topics: ["Hash Table"],
      status: "in_progress",
      questions: [
        {
          questionKey: SAMPLE_QUESTION.questionKey,
          questionText: SAMPLE_QUESTION.questionText,
          questionType: "coding",
          category: SAMPLE_QUESTION.category,
        },
      ],
    });

    persistEvaluationToInterviewDoc(doc, doc.questions[0], {
      answerType: "coding",
      submission: { sourceCode: SAMPLE_PYTHON_SOLUTION, programmingLanguage: "python" },
      submissionHash: "hash_disq",
      executionResult: { success: true, allPassed: true, passedTestCases: 10, failedTestCases: 0, totalTestCases: 10 },
      integrityEvaluation: {
        integrityRiskLevel: "HIGH",
        pastePercentage: 100,
        telemetry: { hasTelemetry: true, pasteEvents: 2, manualTypedChars: 0, pastePercentage: 100, tabSwitches: 1 },
      },
      evaluation: {
        answerType: "coding",
        technicalScore: 100,
        completenessScore: 100,
        relevanceScore: 100,
        metricScores: { functionalCorrectness: 30, edgeCaseHandling: 15, timeComplexity: 15, spaceComplexity: 10, algorithmAndApproach: 10, codeQualityAndReadability: 10, questionRelevance: 10 },
        complexityAnalysis: { timeComplexity: "O(n)", spaceComplexity: "O(n)" },
        originalityAssessment: "100% pasted.",
        measuredPlagiarismSimilarity: null,
        integrityRiskLevel: "HIGH",
        integrityEvidence: ["100% pasted, 0 manual typing."],
        analysisConfidence: 100,
        strengths: ["All tests passed"],
        weaknesses: [],
        mistakes: [],
        missingConcepts: [],
        improvementSuggestions: [],
        recommendedApproach: "Sliding window",
        idealAnswer: SAMPLE_PYTHON_SOLUTION,
        finalInterviewerFeedback: "Technically correct.",
      },
      evaluationModel: "gemini-2.5-flash",
    });

    await assert.doesNotReject(async () => {
      await doc.validate();
    });

    const plain = doc.toObject();
    assert.equal(getValidScore(plain), 0);

    const summary = serializeInterviewSummary(plain);
    assert.equal(summary.score, 0);
    assert.equal(summary.rawTechnicalScore, 100);
    assert.equal(summary.verdict, "DISQUALIFIED");
    assert.equal(summary.rating, "DISQUALIFIED");
    assert.equal(summary.disqualified, true);
    assert.equal(summary.violationReason, "Complete prohibited code paste detected.");

    const report = buildSessionReport(plain);
    assert.equal(report.overview.finalScore, 0);
    assert.equal(report.overview.rawTechnicalScore, 100);
    assert.equal(report.overview.verdict, "DISQUALIFIED");
    assert.equal(report.overview.disqualified, true);
    assert.equal(report.overview.skipFollowUpQuestions, true);
    assert.equal(report.overallPerformance.finalScore, 0);
    assert.equal(report.overallPerformance.rawTechnicalScore, 100);
  });
});
