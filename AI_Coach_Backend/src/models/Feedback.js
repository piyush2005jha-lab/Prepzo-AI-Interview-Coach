import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    userEmail: { type: String, trim: true },
    category: {
      type: String,
      enum: ["general", "bug", "feature", "interview_feedback", "support"],
      default: "general",
    },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    status: {
      type: String,
      enum: ["received", "in_review", "resolved"],
      default: "received",
    },
  },
  { timestamps: true }
);

feedbackSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model("Feedback", feedbackSchema);
