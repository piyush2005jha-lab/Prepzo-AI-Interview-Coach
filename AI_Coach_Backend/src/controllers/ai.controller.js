import {
  getProviderConfigStatus,
  generateAIResponse,
  validateProviderAndModel,
} from "../services/ai/providers.js";

// In-memory rate limiting per user: max 30 requests per 5-minute window
const chatRateLimits = new Map();
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 30;

function checkRateLimit(userId) {
  const now = Date.now();
  const userRecord = chatRateLimits.get(userId);

  if (!userRecord || now > userRecord.resetTime) {
    chatRateLimits.set(userId, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }

  if (userRecord.count >= MAX_REQUESTS_PER_WINDOW) {
    const retryAfterSec = Math.ceil((userRecord.resetTime - now) / 1000);
    return { allowed: false, retryAfterSec };
  }

  userRecord.count += 1;
  return { allowed: true };
}

// GET /api/ai/providers
export const getProviders = async (req, res, next) => {
  try {
    const providers = getProviderConfigStatus();

    // Default to the first configured provider, or openai
    const firstConfigured = providers.find((p) => p.isConfigured);
    const defaultProvider = firstConfigured ? firstConfigured.id : "openai";

    return res.status(200).json({
      success: true,
      providers,
      defaultProvider,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/ai/chat
export const chat = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    // Rate limiting
    const rateCheck = checkRateLimit(userId);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        success: false,
        message: `Too many chat requests. Please wait ${rateCheck.retryAfterSec} seconds before sending another message.`,
      });
    }

    const { provider, model, messages } = req.body;

    if (!provider || typeof provider !== "string") {
      return res.status(400).json({
        success: false,
        message: "Missing 'provider'. Choose 'openai', 'anthropic', or 'perplexity'.",
      });
    }

    if (!model || typeof model !== "string") {
      return res.status(400).json({
        success: false,
        message: "Missing 'model'. Provide a supported model ID.",
      });
    }

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Missing 'messages'. Provide an array of chat messages.",
      });
    }

    // Validate server allowlist
    const validation = validateProviderAndModel(provider.trim().toLowerCase(), model.trim());
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.error,
      });
    }

    // Sanitize & limit messages history to last 15 messages, max 8000 characters per message
    const sanitizedMessages = messages.slice(-15).map((m) => {
      const content = String(m?.content || "").trim();
      const role = m?.role === "assistant" ? "assistant" : "user";
      return {
        role,
        content: content.slice(0, 8000),
      };
    }).filter((m) => m.content.length > 0);

    if (sanitizedMessages.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Message content cannot be empty.",
      });
    }

    const result = await generateAIResponse({
      providerId: validation.provider.id,
      modelId: validation.model.id,
      messages: sanitizedMessages,
    });

    return res.status(200).json({
      success: true,
      provider: result.provider,
      model: result.model,
      message: {
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        role: "assistant",
        content: result.content,
        createdAt: Date.now(),
      },
      citations: result.citations || [],
    });
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      isNotConfigured: Boolean(error.isNotConfigured),
      providerId: error.providerId,
      message: error.message || "An unexpected error occurred while communicating with the AI service.",
    });
  }
};
