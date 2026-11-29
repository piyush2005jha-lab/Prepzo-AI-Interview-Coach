import mongoose from "mongoose";

export const EVALUATION_STAGES = [
  "SUBMISSION_RECEIVED",
  "QUEUED",
  "VALIDATING",
  "EXECUTING_TEST_CASES",
  "ANALYZING_PLAGIARISM",
  "GEMINI_EVALUATION",
  "VALIDATING_AI_RESPONSE",
  "CALCULATING_SCORES",
  "SAVING_REPORT",
  "COMPLETED",
  "FAILED",
];

const stageHistoryEntrySchema = new mongoose.Schema(
  {
    stage: { type: String, enum: EVALUATION_STAGES, required: true },
    startedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    status: {
      type: String,
      enum: ["running", "completed", "failed", "skipped"],
      default: "running",
    },
    message: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const evaluationJobSchema = new mongoose.Schema(
  {
    evaluationId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    submissionId: {
      type: String,
      index: true,
      trim: true,
      default: null,
    },
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    questionIndex: {
      type: Number,
      default: 0,
    },
    answerType: {
      type: String,
      enum: ["coding", "text", "voice"],
      default: "coding",
    },
    submissionHash: {
      type: String,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "completed", "failed"],
      default: "active",
      index: true,
    },
    stage: {
      type: String,
      enum: EVALUATION_STAGES,
      default: "SUBMISSION_RECEIVED",
      index: true,
    },
    stageHistory: {
      type: [stageHistoryEntrySchema],
      default: [],
    },
    stageTimingsMs: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    submission: {
      code: { type: String, default: "" },
      sourceCode: { type: String, default: "" },
      language: { type: String, default: "python" },
      programmingLanguage: { type: String, default: "python" },
      answerText: { type: String, default: "" },
      textAnswer: { type: String, default: "" },
      voiceTranscript: { type: String, default: "" },
      audioMetrics: { type: mongoose.Schema.Types.Mixed, default: null },
      telemetry: { type: mongoose.Schema.Types.Mixed, default: null },
    },
    // Preserved intermediate outputs so retries skip already-succeeded stages (e.g. sandbox execution)
    preservedArtifacts: {
      executionResult: { type: mongoose.Schema.Types.Mixed, default: null },
      integrityEvaluation: { type: mongoose.Schema.Types.Mixed, default: null },
    },
    result: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    failure: {
      failedStage: { type: String, default: null },
      errorCategory: { type: String, default: null },
      failureReason: { type: String, default: null },
      retryable: { type: Boolean, default: true },
      attempts: { type: Number, default: 0 },
    },
    retryCount: {
      type: Number,
      default: 0,
    },
    maxRetries: {
      type: Number,
      default: 3,
    },
    lockedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

evaluationJobSchema.index({ interviewId: 1, questionIndex: 1, submissionHash: 1 });
evaluationJobSchema.index({ status: 1, lockedAt: 1 });

const EvaluationJob =
  mongoose.models.EvaluationJob || mongoose.model("EvaluationJob", evaluationJobSchema);

export default EvaluationJob;
