import mongoose from "mongoose";

const referenceSolutionSchema = new mongoose.Schema(
  {
    questionId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    language: {
      type: String,
      enum: ["java", "python", "javascript", "cpp"],
      required: true,
      index: true,
    },
    sourceProvenance: {
      type: String,
      enum: ["human_reference", "ai_chatgpt", "ai_gemini", "historical_submission"],
      required: true,
      index: true,
    },
    // Strict separation between detector reference corpus and independent evaluation holdout
    datasetSplit: {
      type: String,
      enum: ["reference", "eval_holdout"],
      default: "reference",
      index: true,
    },
    originalCode: {
      type: String,
      required: true,
    },
    normalizedCode: {
      type: String,
      required: true,
    },
    codeHash: {
      type: String,
      required: true,
      index: true,
    },
    tokens: {
      type: [String],
      default: [],
    },
    astSignature: {
      type: String,
      default: "",
    },
    semanticEmbedding: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    executionVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

referenceSolutionSchema.index({ questionId: 1, language: 1, codeHash: 1 }, { unique: true });

const ReferenceSolution =
  mongoose.models.ReferenceSolution ||
  mongoose.model("ReferenceSolution", referenceSolutionSchema);

export default ReferenceSolution;
