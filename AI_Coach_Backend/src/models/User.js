import mongoose from "mongoose";

export const SUPPORTED_TARGET_ROLES = [
  "SDE Intern",
  "Software Engineer",
  "Backend Developer",
  "Frontend Developer",
  "Full Stack Developer",
  "AI/ML Engineer",
];

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  password: { type: String, required: true, select: true },
  authProvider: { type: String, enum: ["local", "google"], default: "local" },
  googleId: { type: String, sparse: true },
  emailVerified: { type: Boolean, default: false },
  resetOtpHash: { type: String, select: false },
  resetOtpExpiresAt: { type: Date, select: false },
  resetOtpAttempts: { type: Number, default: 0, select: false },
  resetVerifiedAt: { type: Date, select: false },
  resetTokenHash: { type: String, select: false },
  resetTokenExpiresAt: { type: Date, select: false },
  targetRole: {
    type: String,
    enum: [...SUPPORTED_TARGET_ROLES, null],
    default: null,
  },
  readinessGoals: {
    targetReadinessScore: { type: Number, min: 10, max: 100, default: 80 },
    targetRole: { type: String, trim: true, default: null },
    targetDate: { type: Date, default: null },
    weeklyMockGoal: { type: Number, min: 1, max: 50, default: 3 },
    weeklyPracticeMinutesGoal: { type: Number, min: 15, max: 3000, default: 90 },
  },
  headline: { type: String, trim: true, default: "Software Engineering Track" },
  university: { type: String, trim: true, default: "" },
  education: { type: String, trim: true, default: "" },
  bio: { type: String, trim: true, default: "" },
  avatarUrl: { type: String, trim: true, default: "" },
  membershipTier: { type: String, enum: ["FREE", "PRO"], default: "PRO" },

  appearance: {
    theme: { type: String, enum: ["dark", "light", "system"], default: "dark" },
    accent: { type: String, enum: ["gold", "green", "blue", "purple", "red"], default: "gold" },
  },

  notifications: {
    mocks: { type: Boolean, default: true },
    performance: { type: Boolean, default: true },
    features: { type: Boolean, default: false },
    frequency: { type: String, enum: ["daily", "weekly", "real-time", "never"], default: "daily" },
  },

  interviewPreferences: {
    defaultDifficulty: { type: String, enum: ["Easy", "Medium", "Hard", "Adaptive"], default: "Medium" },
    defaultDuration: { type: String, enum: ["15 minutes", "30 minutes", "45 minutes", "60 minutes", "90 minutes"], default: "60 minutes" },
    questionTypes: { type: String, enum: ["Mixed", "Technical", "Behavioral", "System Design", "DSA"], default: "Mixed" },
    codingLanguage: { type: String, enum: ["JavaScript", "Java", "Python", "C++"], default: "JavaScript" },
    preferredMode: { type: String, enum: ["voice", "text", "both"], default: "both" },
    targetRole: { type: String, default: "Software Engineer" },
  },

  privacyPreferences: {
    retainTranscripts: { type: Boolean, default: true },
    allowVisionAnalysis: { type: Boolean, default: true },
    shareAnonymizedMetrics: { type: Boolean, default: false },
  },

  sessions: [
    {
      sessionId: { type: String, required: true },
      userAgent: { type: String, default: "Browser Session" },
      ipAddress: { type: String, default: "127.0.0.1" },
      deviceType: { type: String, default: "Desktop" },
      createdAt: { type: Date, default: Date.now },
      lastActive: { type: Date, default: Date.now },
    },
  ],
}, { timestamps: true });

export default mongoose.model("User", userSchema);
