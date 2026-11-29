import mongoose from "mongoose";

export const SUBMISSION_ANSWER_TYPES = ["CODE", "TEXT", "VOICE"];

export const SUBMISSION_EVALUATION_STATUSES = [
  "NOT_SUBMITTED",
  "SUBMITTED",
  "QUEUED",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
];

const submissionSchema = new mongoose.Schema(
  {
    submissionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    sessionId: {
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
    questionId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    questionIndex: {
      type: Number,
      default: 0,
    },
    answerType: {
      type: String,
      enum: SUBMISSION_ANSWER_TYPES,
      required: true,
      index: true,
    },
    sourceCode: {
      type: String,
      default: "",
    },
    programmingLanguage: {
      type: String,
      trim: true,
      default: null,
    },
    textAnswer: {
      type: String,
      default: "",
    },
    voiceTranscript: {
      type: String,
      default: "",
    },
    audioMetrics: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    executionResults: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    integrityTelemetry: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    evaluationStatus: {
      type: String,
      enum: SUBMISSION_EVALUATION_STATUSES,
      default: "SUBMITTED",
      index: true,
    },
    evaluationResult: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    submissionHash: {
      type: String,
      trim: true,
      index: true,
    },
    evaluationId: {
      type: String,
      trim: true,
      index: true,
      default: null,
    },
    failureReason: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

submissionSchema.index({ sessionId: 1, questionIndex: 1, createdAt: -1 });

/**
 * Extracts the canonical content to evaluate strictly based on `answerType`.
 * A CODE submission is NEVER classified as empty because textAnswer or voiceTranscript is empty.
 */
export function extractSubmissionContent(submission = {}) {
  const type = String(submission.answerType || "TEXT").toUpperCase();
  if (type === "CODE") {
    return String(submission.sourceCode ?? submission.code ?? "");
  }
  if (type === "VOICE") {
    return String(submission.voiceTranscript ?? submission.textAnswer ?? submission.answerText ?? "");
  }
  return String(submission.textAnswer ?? submission.answerText ?? "");
}

const Submission =
  mongoose.models.Submission || mongoose.model("Submission", submissionSchema);

export default Submission;
