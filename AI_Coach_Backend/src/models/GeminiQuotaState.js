import mongoose from "mongoose";

const geminiQuotaStateSchema = new mongoose.Schema(
  {
    modelId: { type: String, required: true, trim: true, index: true },
    pacificDayKey: { type: String, required: true, trim: true, index: true }, // YYYY-MM-DD in America/Los_Angeles
    dailyRequests: { type: Number, default: 0, min: 0 },
    cooldownUntil: { type: Date, default: null },
    last429Reason: { type: String, trim: true, default: null },
    promptTokens: { type: Number, default: 0, min: 0 },
    outputTokens: { type: Number, default: 0, min: 0 },
    totalTokens: { type: Number, default: 0, min: 0 },
    totalCalls: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

geminiQuotaStateSchema.index({ modelId: 1, pacificDayKey: 1 }, { unique: true });

const geminiQuotaMinuteBucketSchema = new mongoose.Schema(
  {
    modelId: { type: String, required: true, trim: true },
    minuteKey: { type: String, required: true, trim: true }, // YYYY-MM-DDTHH:MM (UTC minute bucket)
    requests: { type: Number, default: 0, min: 0 },
    tokens: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 5 * 60 * 1000) },
  },
  { timestamps: false }
);

geminiQuotaMinuteBucketSchema.index({ modelId: 1, minuteKey: 1 }, { unique: true });
geminiQuotaMinuteBucketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const GeminiQuotaMinuteBucket =
  mongoose.models.GeminiQuotaMinuteBucket ||
  mongoose.model("GeminiQuotaMinuteBucket", geminiQuotaMinuteBucketSchema);

const GeminiQuotaState =
  mongoose.models.GeminiQuotaState ||
  mongoose.model("GeminiQuotaState", geminiQuotaStateSchema);

export default GeminiQuotaState;
