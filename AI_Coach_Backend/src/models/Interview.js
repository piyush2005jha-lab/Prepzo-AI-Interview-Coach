import mongoose from "mongoose";

const questionSchema = new mongoose.Schema(
  {
    questionText: { type: String, trim: true },
    answerText: { type: String, trim: true },
    questionType: { type: String, trim: true, default: "technical" },
    difficulty: { type: String, trim: true, default: "Medium" },
    expectedConcepts: [String],
    score: { type: Number, min: 0, max: 100 },
    feedback: { type: String, trim: true },
    aiEvaluation: {
      rubricType: { type: String, trim: true },
      dimensionScores: { type: mongoose.Schema.Types.Mixed },
      overallScore: { type: Number, min: 0, max: 100 },
      computedOverall: { type: Number, min: 0, max: 100 },
      technicalCorrectness: { type: Number, min: 0, max: 100 },
      completeness: { type: Number, min: 0, max: 100 },
      explanationClarity: { type: Number, min: 0, max: 100 },
      examplesAndReasoning: { type: Number, min: 0, max: 100 },
      strengths: [String],
      improvements: [String],
      missingConcepts: [String],
      incorrectClaims: [String],
      suggestedApproach: { type: String, trim: true },
      followUpQuestion: { type: String, trim: true },
      feedback: { type: String, trim: true },
    },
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
      codeQualitySuggestions: [String],
    },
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
      enum: ["Excellent", "Good", "Average", "Poor", "Pending"],
      default: "Average",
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
      communicationScore: { type: Number, min: 0, max: 100 },
      codingScore: { type: Number, min: 0, max: 100 },
      overallScore: { type: Number, min: 0, max: 100 },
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
      evaluatedBy: { type: String, trim: true },
      generatedAt: { type: Date },
    },

    visionMetrics: {
      hasData: { type: Boolean },
      eyeContactAvg: { type: Number, min: 0, max: 100 },
      confidenceAvg: { type: Number, min: 0, max: 100 },
      attentionAvg: { type: Number, min: 0, max: 100 },
      postureAvg: { type: Number, min: 0, max: 100 },
      faceVisibilityAvg: { type: Number, min: 0, max: 100 },
      headOrientation: { type: String, trim: true },
      postureObservation: { type: String, trim: true },
      notes: { type: String, trim: true },
    },
  },
  {
    timestamps: true,
  }
);

interviewSchema.index({ userId: 1, completedAt: -1 });
interviewSchema.index({ userId: 1, score: -1 });
interviewSchema.index({ userId: 1, role: 1 });

const Interview = mongoose.model("Interview", interviewSchema);

export default Interview;
