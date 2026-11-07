import mongoose from "mongoose";

const starCriteriaSchema = new mongoose.Schema(
  {
    situation: { type: String, trim: true },
    task: { type: String, trim: true },
    action: { type: String, trim: true },
    result: { type: String, trim: true },
  },
  { _id: false }
);

const mcqOptionSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true }, // e.g. "A", "B", "C", "D"
    text: { type: String, trim: true },
  },
  { _id: false }
);

const sourceInfoSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true },
    author: { type: String, trim: true },
    url: { type: String, trim: true },
    license: { type: String, trim: true },
    isCurated: { type: Boolean, default: false },
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    // Unique deduplication key: hash or normalized text slug
    questionKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },

    // External ID from source dataset (e.g. "DSA-LC-1", "AIML_MLBA_001", "HR-STAR-001")
    externalId: {
      type: String,
      trim: true,
      index: true,
    },

    // The primary question prompt or coding problem title
    questionText: {
      type: String,
      required: true,
      trim: true,
    },

    // High-level category: "Software Engineering", "Data Structures & Algorithms", "System Design", "Behavioral / HR", "Aptitude & Technical MCQ"
    category: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    // Specific sub-topic: e.g. "Dynamic Programming", "OOP", "Conflict Resolution", "React Hooks"
    topic: {
      type: String,
      trim: true,
      index: true,
    },

    // Canonical difficulty: "Easy" | "Medium" | "Hard"
    difficulty: {
      type: String,
      enum: ["Easy", "Medium", "Hard"],
      default: "Medium",
      index: true,
    },

    // Type of interview question
    questionType: {
      type: String,
      enum: ["technical", "coding", "system_design", "behavioral", "mcq"],
      default: "technical",
      index: true,
    },

    // Detailed reference solution or brief explanation if available in source
    answerText: {
      type: String,
      trim: true,
    },

    // Options for MCQ format
    mcq: {
      options: [mcqOptionSchema],
      correctOption: { type: String, trim: true }, // e.g. "A" or "Option 1"
    },

    // Structured STAR evaluation criteria for Behavioral questions
    starCriteria: starCriteriaSchema,

    // Sample high-scoring answer (for STAR / system design)
    sampleAnswer: {
      type: String,
      trim: true,
    },

    // Evaluation rubric tips or guideline for AI evaluator
    evaluationGuideline: {
      type: String,
      trim: true,
    },

    // Key concepts / technical keywords expected in a strong answer
    expectedConcepts: [
      {
        type: String,
        trim: true,
      },
    ],

    // Target roles or levels (e.g. ["Frontend", "Full-Stack", "L4/Senior"])
    targetLevel: {
      type: String,
      trim: true,
      default: "All Levels",
    },

    // Companies asking this question (especially for LeetCode DSA and FAANG patterns)
    companies: [
      {
        type: String,
        trim: true,
      },
    ],

    // Direct external practice link (e.g. LeetCode URL)
    externalUrl: {
      type: String,
      trim: true,
    },

    // Acceptance rate (e.g. "45.6%" for coding questions)
    acceptanceRate: {
      type: String,
      trim: true,
    },

    // Tags for filtering
    tags: [
      {
        type: String,
        trim: true,
      },
    ],

    // Source dataset provenance and license attribution
    source: {
      type: sourceInfoSchema,
      required: true,
    },

    // Metadata flag indicating if answer/rubric was curated vs original dataset
    contentQuality: {
      isCurated: { type: Boolean, default: false },
      hasOfficialAnswer: { type: Boolean, default: false },
      hasStarRubric: { type: Boolean, default: false },
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for fast query filtering
questionSchema.index({ category: 1, difficulty: 1 });
questionSchema.index({ category: 1, topic: 1 });
questionSchema.index({ questionType: 1, difficulty: 1 });
questionSchema.index({ companies: 1 });
questionSchema.index({ tags: 1 });

// Text search index on question text and topic
questionSchema.index({ questionText: "text", topic: "text", expectedConcepts: "text" });

const Question = mongoose.models.Question || mongoose.model("Question", questionSchema);

export default Question;
