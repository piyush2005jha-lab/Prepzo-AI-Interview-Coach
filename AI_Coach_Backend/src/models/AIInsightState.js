import mongoose from "mongoose";
import { SUPPORTED_TARGET_ROLES } from "./User.js";

const actionPlanTaskSchema = new mongoose.Schema(
  {
    taskId: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 220 },
    topic: { type: String, required: true, trim: true, maxlength: 100 },
    reason: { type: String, required: true, trim: true, maxlength: 600 },
    estimatedEffort: { type: String, required: true, trim: true, maxlength: 80 },
    priority: {
      type: String,
      enum: ["HIGH", "MEDIUM", "LOW"],
      default: "MEDIUM",
    },
    suggestedResource: { type: String, trim: true, maxlength: 300 },
    practiceTrack: { type: String, trim: true, default: "DSA" },
    practiceRole: { type: String, trim: true, default: "Software" },
    evidenceRef: {
      referenceId: { type: String, trim: true },
      sessionId: { type: String, trim: true },
      interviewTitle: { type: String, trim: true },
      questionNumber: { type: Number },
      score: { type: Number },
      reportUrl: { type: String, trim: true },
    },
    source: {
      type: String,
      enum: ["deterministic", "ai"],
      default: "deterministic",
    },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const mentorMessageSchema = new mongoose.Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 1000 },
    answer: { type: String, required: true, trim: true },
    source: { type: String, enum: ["ai", "deterministic_fallback"], default: "ai" },
    provider: { type: String, trim: true },
    model: { type: String, trim: true },
    references: [
      {
        sessionId: { type: String, trim: true },
        interviewTitle: { type: String, trim: true },
        questionNumber: { type: Number },
        score: { type: Number },
        reportUrl: { type: String, trim: true },
      },
    ],
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const aiInsightStateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    targetRole: {
      type: String,
      enum: [...SUPPORTED_TARGET_ROLES, null],
      default: null,
    },
    goals: {
      targetReadinessScore: { type: Number, min: 10, max: 100, default: 80 },
      targetRole: { type: String, trim: true, default: null },
      targetDate: { type: Date, default: null },
      weeklyMockGoal: { type: Number, min: 1, max: 50, default: 3 },
      weeklyPracticeMinutesGoal: { type: Number, min: 15, max: 3000, default: 90 },
    },
    actionPlan: [actionPlanTaskSchema],
    actionPlanDataHash: { type: String, default: null },
    actionPlanGeneratedAt: { type: Date, default: null },
    cachedAiInterpretation: {
      dataHash: { type: String, default: null },
      generatedAt: { type: Date, default: null },
      provider: { type: String, default: null },
      model: { type: String, default: null },
      status: {
        type: String,
        enum: ["ready", "unavailable", "fallback", "none"],
        default: "none",
      },
      readinessNarrative: { type: String, default: null },
      strengthsSummary: { type: String, default: null },
      weaknessesSummary: { type: String, default: null },
      mentorTip: { type: String, default: null },
    },
    mentorHistory: [mentorMessageSchema],
  },
  { timestamps: true }
);

const AIInsightState = mongoose.model("AIInsightState", aiInsightStateSchema);

export default AIInsightState;
