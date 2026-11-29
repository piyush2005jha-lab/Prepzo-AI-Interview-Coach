import mongoose from "mongoose";

const criterionSchema = new mongoose.Schema(
  {
    criterionName: { type: String, trim: true },
    maxMarks: { type: Number, min: 0 },
    idealDemonstration: { type: String, trim: true },
    candidateEvidence: { type: String, trim: true },
    status: {
      type: String,
      enum: ["Covered", "Partially Covered", "Missing", "Not Applicable"],
      default: "Missing",
    },
    marksAwarded: { type: Number, min: 0 },
    improvementSuggestion: { type: String, trim: true },
  },
  { _id: false }
);

const originalitySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: [
        "pending",
        "processing",
        "completed",
        "analyzed",
        "skipped",
        "insufficient_data",
        "analysis_unavailable",
        "provider_error",
        "unavailable",
        "failed",
        "manual_review_required",
      ],
      default: "unavailable",
    },
    statusLabel: { type: String, trim: true },
    displayLabel: { type: String, trim: true },
    displayTone: { type: String, trim: true },
    showSimilarityPercentage: { type: Boolean, default: false },
    explanation: { type: String, trim: true },
    reviewWarning: { type: String, trim: true },
    similarityScore: { type: Number, min: 0, max: 100, default: null },
    confidence: { type: Number, min: 0, max: 100, default: null },
    isFlagged: { type: Boolean, default: false },
    matchedSourceCategory: { type: String, trim: true },
    comparisonSourceCount: { type: Number, default: 0 },
    matchedSources: [mongoose.Schema.Types.Mixed],
    aiPatternAnalysis: { type: mongoose.Schema.Types.Mixed },
    analysis: { type: mongoose.Schema.Types.Mixed },
    flags: [mongoose.Schema.Types.Mixed],
    limitations: [String],
    checkedAt: { type: Date, default: null },
  },
  { _id: false }
);

const relevanceEvaluationSchema = new mongoose.Schema(
  {
    relevance: { type: mongoose.Schema.Types.Mixed },
    score: { type: Number, min: 0, max: 20, default: 0 },
    maxScore: { type: Number, default: 20 },
    status: {
      type: String,
      enum: ["relevant", "partially_relevant", "mostly_irrelevant", "irrelevant", "skipped", "unavailable", "failed"],
      default: "unavailable",
    },
    lifecycleStatus: {
      type: String,
      enum: ["pending", "processing", "completed", "skipped", "unavailable", "failed"],
      default: "unavailable",
    },
    confidence: { type: Number, min: 0, max: 100, default: null },
    reason: { type: String, trim: true, default: "" },
    supportingEvidence: [String],
    technicalCorrectness: { type: mongoose.Schema.Types.Mixed },
    conceptCoverage: { type: mongoose.Schema.Types.Mixed },
    depth: { type: mongoose.Schema.Types.Mixed },
    explanationDepth: { type: mongoose.Schema.Types.Mixed },
    clarity: { type: mongoose.Schema.Types.Mixed },
    clarityAndStructure: { type: mongoose.Schema.Types.Mixed },
    logicalConsistency: { type: mongoose.Schema.Types.Mixed },
    rawSumScore: { type: Number, min: 0, max: 100 },
    overallScore: { type: Number, min: 0, max: 100 },
    capApplied: { type: String, trim: true, default: null },
    isOutOfContext: { type: Boolean, default: false },
    outOfContextMessage: { type: String, trim: true },
    feedbackMessage: { type: String, trim: true },
    isSkipped: { type: Boolean, default: false },
    promptInjectionDetected: { type: Boolean, default: false },
    isKeywordStuffing: { type: Boolean, default: false },
    incorrectClaims: [String],
    strengths: [String],
    improvements: [String],
    summary: { type: String, trim: true },
    evaluatedAt: { type: Date, default: null },
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    questionKey: { type: String, trim: true },
    externalId: { type: String, trim: true },
    questionText: { type: String, trim: true },
    answerText: { type: String, trim: true },
    questionType: { type: String, trim: true, default: "technical" },
    category: { type: String, trim: true },
    topic: { type: String, trim: true },
    difficulty: { type: String, trim: true, default: "Medium" },
    expectedConcepts: [String],
    hint: { type: String, trim: true },
    followups: [String],
    sourceLabel: { type: String, trim: true, default: "QUESTION BANK" },
    source: { type: mongoose.Schema.Types.Mixed },
    starCriteria: { type: mongoose.Schema.Types.Mixed },
    sampleAnswer: { type: String, trim: true },
    evaluationGuideline: { type: String, trim: true },
    companies: [String],
    externalUrl: { type: String, trim: true },
    acceptanceRate: { type: String, trim: true },
    score: { type: Number, min: 0, max: 100 },
    technicalScore: { type: Number, min: 0, max: 100, default: null },
    communicationScore: { type: Number, min: 0, max: 100, default: null },
    evaluationStatus: {
      type: String,
      enum: ["pending", "processing", "completed", "skipped", "unavailable", "failed"],
      default: "pending",
    },
    evaluationReason: { type: String, trim: true, default: null },
    evaluationErrorCategory: { type: String, trim: true, default: null },
    evaluatedAt: { type: Date, default: null },
    feedback: { type: String, trim: true },
    isSkipped: { type: Boolean, default: false },

    // Enriched DSA Coding Problem Fields (Public & Safe)
    description: { type: String, trim: true },
    inputFormat: { type: String, trim: true },
    outputFormat: { type: String, trim: true },
    constraints: [String],
    examples: [
      {
        exampleNumber: Number,
        inputText: String,
        outputText: String,
        explanation: String,
        images: [String],
      },
    ],
    starterCode: {
      java: String,
      cpp: String,
      python: String,
      javascript: String,
    },
    functionSignatures: {
      java: String,
      cpp: String,
      python: String,
      javascript: String,
    },
    testCases: [
      {
        id: String,
        input: String,
        expectedOutput: String,
        explanation: String,
        isHidden: { type: Boolean, default: false },
      },
    ],
    aiEvaluation: {
      rubricType: { type: String, trim: true },
      rubricName: { type: String, trim: true },
      category: { type: String, trim: true },
      criteria: [criterionSchema],
      totalAwardedMarks: { type: Number, min: 0 },
      totalApplicableMarks: { type: Number, min: 0 },
      dimensionScores: { type: mongoose.Schema.Types.Mixed },
      overallScore: { type: Number, min: 0, max: 100 },
      computedOverall: { type: Number, min: 0, max: 100 },
      technicalCorrectness: { type: Number, min: 0, max: 100 },
      completeness: { type: Number, min: 0, max: 100 },
      explanationClarity: { type: Number, min: 0, max: 100 },
      examplesAndReasoning: { type: Number, min: 0, max: 100 },
      strengths: [String],
      weaknesses: [String],
      mistakes: [String],
      improvements: [String],
      missingConcepts: [String],
      incorrectClaims: [String],
      suggestedApproach: { type: String, trim: true },
      recommendedApproach: { type: String, trim: true },
      idealAnswer: { type: String, trim: true },
      metricScores: { type: mongoose.Schema.Types.Mixed },
      complexityAnalysis: { type: mongoose.Schema.Types.Mixed },
      evaluationVersion: { type: String, trim: true },
      evaluationModel: { type: String, trim: true },
      followUpQuestion: { type: String, trim: true },
      feedback: { type: String, trim: true },
      isSkipped: { type: Boolean, default: false },
      relevanceEvaluation: { type: relevanceEvaluationSchema, default: undefined },
      originality: { type: originalitySchema, default: undefined },
    },
    submissionHash: { type: String, trim: true, default: null },
    evaluationVersion: { type: String, trim: true, default: null },
    integrityEvaluation: { type: mongoose.Schema.Types.Mixed, default: undefined },
    geminiEvaluation: { type: mongoose.Schema.Types.Mixed, default: undefined },
    telemetry: { type: mongoose.Schema.Types.Mixed, default: undefined },
    relevanceEvaluation: { type: relevanceEvaluationSchema, default: undefined },
    originality: { type: originalitySchema, default: undefined },
    codingSubmission: {
      code: { type: String },
      language: { type: String, trim: true },
      compilationResult: { type: String, trim: true },
      passedTestCases: { type: Number, min: 0 },
      failedTestCases: { type: Number, min: 0 },
      totalTestCases: { type: Number, min: 0 },
      executionStatus: { type: String, trim: true },
      executionVerified: { type: Boolean, default: false },
      timeComplexity: { type: String, trim: true },
      spaceComplexity: { type: String, trim: true },
      executionTimeMs: { type: Number, min: 0, default: null },
      memoryUsageKb: { type: Number, min: 0, default: null },
      complexityEstimate: { type: mongoose.Schema.Types.Mixed },
      codeQualitySuggestions: [String],
      submittedAt: { type: Date },
      testResults: [mongoose.Schema.Types.Mixed],
      aiFeedback: { type: mongoose.Schema.Types.Mixed },
      reviewStatus: { type: String, trim: true, default: "clear" },
      originality: { type: originalitySchema, default: undefined },
    },
    audioMetrics: {
      wpm: { type: Number, default: null },
      totalDurationSec: { type: Number, default: null },
      speakingDurationSec: { type: Number, default: null },
      pauseCount: { type: Number, default: null },
      longPauseCount: { type: Number, default: null },
      avgPauseDurationSec: { type: Number, default: null },
      fillerWordCount: { type: Number, default: null },
      fillerWords: [String],
      speechContinuityScore: { type: Number, default: null },
      responseLatencySec: { type: Number, default: null },
      transcriptionQuality: { type: Number, default: null },
      transcriptionStatus: { type: String, trim: true, default: null },
      isMeasured: { type: Boolean, default: false },
    },
    followUpQuestion: { type: String, trim: true },
    followUpAnswer: { type: String, trim: true },
    followUpEvaluation: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: true }
);

const interviewSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    track: {
      type: String,
      trim: true,
    },

    topics: {
      type: [String],
      required: true,
    },

    role: {
      type: String,
      required: true,
      trim: true,
    },

    category: {
      type: String,
      trim: true,
    },

    status: {
      type: String,
      enum: ["completed", "in_progress", "incomplete"],
      default: "completed",
    },

    score: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },

    rating: {
      type: String,
      enum: ["Excellent", "Good", "Average", "Poor", "Pending", "DISQUALIFIED", "Disqualified"],
      default: "Average",
    },

    verdict: {
      type: String,
      trim: true,
      default: null,
    },

    integrityViolation: {
      type: Boolean,
      default: false,
    },

    violationReason: {
      type: String,
      trim: true,
      default: null,
    },

    rawTechnicalScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },

    durationMinutes: {
      type: Number,
      min: 0,
      default: null,
    },

    startedAt: {
      type: Date,
    },

    completedAt: {
      type: Date,
    },

    questions: [questionSchema],

    evaluation: {
      technicalScore: { type: Number, min: 0, max: 100 },
      rawTechnicalScore: { type: Number, min: 0, max: 100 },
      communicationScore: { type: Number, min: 0, max: 100 },
      codingScore: { type: Number, min: 0, max: 100 },
      overallScore: { type: Number, min: 0, max: 100 },
      verdict: { type: String, trim: true },
      disqualified: { type: Boolean, default: false },
      integrityViolation: { type: Boolean, default: false },
      violationReason: { type: String, trim: true },
      skipFollowUpQuestions: { type: Boolean, default: false },
      strengths: [String],
      improvements: [String],
      missingConcepts: [String],
      weakestTopics: [String],
      mostImportantMistakes: [String],
      suggestedRevisionTopics: [String],
      recommendedNextMock: {
        track: { type: String, trim: true },
        role: { type: String, trim: true },
        difficulty: { type: String, trim: true },
        reason: { type: String, trim: true },
      },
      summary: { type: String, trim: true },
      recommendations: [String],
      overallRubricSummary: {
        totalMarksAwarded: { type: Number, min: 0 },
        totalMaxMarks: { type: Number, min: 0 },
        totalPercentage: { type: Number, min: 0, max: 100 },
        coveredCount: { type: Number, min: 0 },
        partiallyCoveredCount: { type: Number, min: 0 },
        missingCount: { type: Number, min: 0 },
        totalCriteriaCount: { type: Number, min: 0 },
        categoryBreakdown: { type: mongoose.Schema.Types.Mixed },
        masteredCriteria: [String],
        criteriaNeedingPractice: [String],
      },
      crossAnswerConsistency: { type: mongoose.Schema.Types.Mixed },
      integritySummary: { type: mongoose.Schema.Types.Mixed },
      metricBreakdown: { type: mongoose.Schema.Types.Mixed },
      evaluationVersion: { type: String, trim: true },
      evaluationModel: { type: String, trim: true },
      evaluatedBy: { type: String, trim: true },
      generatedAt: { type: Date },
    },
    evaluationVersion: { type: String, trim: true, default: "2.0.0" },
    retentionExpiresAt: { type: Date, default: null },

    visionMetrics: {
      hasData: { type: Boolean },
      eyeContactAvg: { type: Number, min: 0, max: 100 },
      confidenceAvg: { type: Number, min: 0, max: 100 },
      attentionAvg: { type: Number, min: 0, max: 100 },
      postureAvg: { type: Number, min: 0, max: 100 },
      faceVisibilityAvg: { type: Number, min: 0, max: 100 },
      headOrientation: { type: String, trim: true },
      postureObservation: { type: String, trim: true },
      multipleFacesDetected: { type: Boolean, default: false },
      behavioralBreakdown: { type: mongoose.Schema.Types.Mixed },
      notes: { type: String, trim: true },
    },

    audioMetrics: {
      wpm: { type: Number, default: null },
      totalDurationSec: { type: Number, default: null },
      speakingDurationSec: { type: Number, default: null },
      pauseCount: { type: Number, default: null },
      longPauseCount: { type: Number, default: null },
      avgPauseDurationSec: { type: Number, default: null },
      fillerWordCount: { type: Number, default: null },
      fillerWords: [String],
      speechContinuityScore: { type: Number, default: null },
      responseLatencySec: { type: Number, default: null },
      transcriptionQuality: { type: Number, default: null },
      transcriptionStatus: { type: String, trim: true, default: null },
      isMeasured: { type: Boolean, default: false },
    },
  },
  {
    timestamps: true,
  }
);

interviewSchema.index({ userId: 1, completedAt: -1 });
interviewSchema.index({ userId: 1, status: 1, completedAt: -1 });
interviewSchema.index({ userId: 1, score: -1 });
interviewSchema.index({ userId: 1, role: 1 });
interviewSchema.index({ "questions.questionKey": 1, createdAt: -1 });
interviewSchema.index({ "questions.questionText": 1, createdAt: -1 });
interviewSchema.index({ "questions.originality.status": 1 });
interviewSchema.index({ "questions.originality.isFlagged": 1 });
interviewSchema.index({ "questions.codingSubmission.originality.isFlagged": 1 });

const Interview = mongoose.model("Interview", interviewSchema);

export default Interview;
