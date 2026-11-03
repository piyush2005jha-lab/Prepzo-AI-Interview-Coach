import mongoose from "mongoose";

const resourceProgressItemSchema = new mongoose.Schema(
  {
    resourceSlug: { type: String, required: true, trim: true },
    startedAt: { type: Date, default: Date.now },
    lastVisitedAt: { type: Date, default: Date.now },
    lastVisitedChapterId: { type: String, default: null },
    startedChapterIds: { type: [String], default: [] },
    completedChapterIds: { type: [String], default: [] },
    completedTopicIds: { type: [String], default: [] },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
  },
  { _id: false }
);

const bookmarkItemSchema = new mongoose.Schema(
  {
    bookmarkId: { type: String, required: true },
    resourceSlug: { type: String, required: true, trim: true },
    chapterId: { type: String, default: null },
    topicId: { type: String, default: null },
    targetType: {
      type: String,
      enum: ["resource", "chapter", "topic"],
      default: "resource",
    },
    title: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const noteItemSchema = new mongoose.Schema(
  {
    noteId: { type: String, required: true },
    resourceSlug: { type: String, required: true, trim: true },
    chapterId: { type: String, default: null },
    topicId: { type: String, default: null },
    questionId: { type: String, default: null },
    targetType: {
      type: String,
      enum: ["topic", "chapter", "question", "concept"],
      default: "chapter",
    },
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const quizAttemptItemSchema = new mongoose.Schema(
  {
    attemptId: { type: String, required: true },
    quizId: { type: String, required: true },
    resourceSlug: { type: String, required: true },
    chapterId: { type: String, required: true },
    score: { type: Number, required: true, min: 0, max: 100 },
    totalQuestions: { type: Number, required: true },
    correctCount: { type: Number, required: true },
    weakTopics: { type: [String], default: [] },
    answers: { type: Array, default: [] },
    submittedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const tutorHistoryItemSchema = new mongoose.Schema(
  {
    resourceSlug: { type: String, required: true },
    chapterId: { type: String, default: null },
    question: { type: String, required: true },
    answer: { type: String, required: true },
    source: { type: String, default: "chapter_tutor" },
    provider: { type: String, default: "deterministic" },
    model: { type: String, default: "chapter-grounded" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const resourceLearningStateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    progress: {
      type: [resourceProgressItemSchema],
      default: [],
    },
    bookmarks: {
      type: [bookmarkItemSchema],
      default: [],
    },
    notes: {
      type: [noteItemSchema],
      default: [],
    },
    quizAttempts: {
      type: [quizAttemptItemSchema],
      default: [],
    },
    tutorHistory: {
      type: [tutorHistoryItemSchema],
      default: [],
    },
  },
  { timestamps: true }
);

export default mongoose.model("ResourceLearningState", resourceLearningStateSchema);
