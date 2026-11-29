import mongoose from "mongoose";

const resumeImprovementSchema = new mongoose.Schema(
  {
    current: { type: String, required: true },
    suggested: { type: String, required: true },
    rationale: { type: String, default: "" },
  },
  { _id: false }
);

const generatedQuestionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    question: { type: String, required: true },
    category: { type: String, default: "Technical" },
    difficulty: { type: String, enum: ["Easy", "Medium", "Hard"], default: "Medium" },
    sourceContext: { type: String, default: "" },
    sampleAnswerNotes: { type: String, default: "" },
  },
  { _id: false }
);

const resumeAnalysisSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    resumeId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileStoragePath: {
      type: String,
      default: "",
    },
    fileSize: {
      type: String,
      default: "0 MB",
    },
    fileType: {
      type: String,
      default: "application/pdf",
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
    parsedText: {
      type: String,
      default: "",
    },
    parsedHtml: {
      type: String,
      default: "",
    },
    targetRole: {
      type: String,
      default: "Software Development Engineer (SDE)",
      trim: true,
    },
    jobDescription: {
      fileName: { type: String, default: "" },
      text: { type: String, default: "" },
      roleMatchPercentage: { type: Number, default: 0 },
      uploadedAt: { type: Date },
    },
    atsScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    summary: {
      type: String,
      default: "",
    },
    rubricBreakdown: {
      skillsAndKeywords: {
        score: { type: Number, default: 0 },
        max: { type: Number, default: 25 },
      },
      experienceAndEducation: {
        score: { type: Number, default: 0 },
        max: { type: Number, default: 15 },
      },
      projectsAndAchievements: {
        score: { type: Number, default: 0 },
        max: { type: Number, default: 20 },
      },
      formattingAndReadability: {
        score: { type: Number, default: 0 },
        max: { type: Number, default: 15 },
      },
      roleRelevance: {
        score: { type: Number, default: 0 },
        max: { type: Number, default: 25 },
      },
    },
    keywordMatch: {
      matchPercentage: { type: Number, default: 0 },
      matched: {
        type: [String],
        default: [],
      },
      partial: {
        type: [String],
        default: [],
      },
      missing: {
        type: [String],
        default: [],
      },
    },
    skillsDetected: {
      type: [String],
      default: [],
    },
    resumeStrengths: {
      type: [String],
      default: [],
    },
    areasForImprovement: {
      type: [String],
      default: [],
    },
    suggestedImprovements: {
      type: [resumeImprovementSchema],
      default: [],
    },
    overallReadiness: {
      technicalReadiness: { type: Number, default: 0 },
      interviewReadiness: { type: Number, default: 0 },
      resumeReadiness: { type: Number, default: 0 },
    },
    generatedQuestions: {
      type: [generatedQuestionSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ["completed", "processing", "error"],
      default: "completed",
    },
  },
  {
    timestamps: true,
  }
);

resumeAnalysisSchema.index({ userId: 1, updatedAt: -1 });

const ResumeAnalysis = mongoose.model("ResumeAnalysis", resumeAnalysisSchema);

export default ResumeAnalysis;
