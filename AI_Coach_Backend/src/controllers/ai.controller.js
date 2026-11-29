import {
  getProviderConfigStatus,
  generateAIResponse,
  validateProviderAndModel,
} from "../services/ai/providers.js";
import ResumeAnalysis from "../models/ResumeAnalysis.js";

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

    // Default to Gemini if configured (free tier priority), or explicit DEFAULT_AI_PROVIDER
    const forcedDefault = process.env.DEFAULT_AI_PROVIDER?.trim().toLowerCase();
    const geminiConfigured = providers.find((p) => p.id === "gemini" && p.isConfigured);
    
    let defaultProvider = "gemini";
    if (forcedDefault && providers.some((p) => p.id === forcedDefault)) {
      defaultProvider = forcedDefault;
    } else if (geminiConfigured) {
      defaultProvider = "gemini";
    } else {
      const firstConfigured = providers.find((p) => p.isConfigured);
      defaultProvider = firstConfigured ? firstConfigured.id : "gemini";
    }

    const defaultProviderObj = providers.find((p) => p.id === defaultProvider);
    const defaultModel = defaultProviderObj?.defaultModel || "gemini-3-flash-preview";

    return res.status(200).json({
      success: true,
      providers,
      defaultProvider,
      defaultModel,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/ai/health
export const getHealth = async (req, res, next) => {
  try {
    const providers = getProviderConfigStatus();
    const forcedDefault = process.env.DEFAULT_AI_PROVIDER?.trim().toLowerCase();
    const geminiConfigured = providers.find((p) => p.id === "gemini" && p.isConfigured);
    const activeDefault = (forcedDefault && providers.some((p) => p.id === forcedDefault))
      ? forcedDefault
      : (geminiConfigured ? "gemini" : (providers.find((p) => p.isConfigured)?.id || "gemini"));

    const activeProviderObj = providers.find((p) => p.id === activeDefault);

    return res.status(200).json({
      success: true,
      status: "healthy",
      defaultProvider: activeDefault,
      defaultModel: activeProviderObj?.defaultModel || "gemini-3-flash-preview",
      geminiConfigured: Boolean(geminiConfigured),
      providers: providers.map((p) => ({
        id: p.id,
        name: p.name,
        displayName: p.displayName,
        isConfigured: p.isConfigured,
      })),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/ai/test
export const testProvider = async (req, res, next) => {
  try {
    let { provider, model } = req.body || {};
    const providers = getProviderConfigStatus();

    if (!provider || provider === "default") {
      const geminiConfigured = providers.find((p) => p.id === "gemini" && p.isConfigured);
      provider = geminiConfigured ? "gemini" : "openai";
    }

    const providerObj = providers.find((p) => p.id === provider);
    if (!providerObj) {
      return res.status(400).json({
        success: false,
        message: `Unknown provider "${provider}".`,
      });
    }

    if (!providerObj.isConfigured) {
      return res.status(400).json({
        success: false,
        isConfigured: false,
        message: `${providerObj.displayName} is not configured on this server. Please set ${providerObj.envKey} in .env.`,
      });
    }

    const modelToUse = model || providerObj.defaultModel;
    const startTime = Date.now();

    const result = await generateAIResponse({
      providerId: provider,
      modelId: modelToUse,
      messages: [{ role: "user", content: "Ping test: respond with 'Prepzo AI is active.'" }],
    });

    const latencyMs = Date.now() - startTime;

    return res.status(200).json({
      success: true,
      provider: result.provider,
      model: result.model,
      response: result.content,
      latencyMs,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Failed to communicate with AI provider.",
      isQuotaError: Boolean(error.isQuotaError),
      isAuthError: Boolean(error.isAuthError),
    });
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

    let { provider, model, messages } = req.body;

    // Auto-resolve provider if missing or set to "default" / "auto"
    if (!provider || typeof provider !== "string" || provider === "default" || provider === "auto") {
      const providers = getProviderConfigStatus();
      const forcedDefault = process.env.DEFAULT_AI_PROVIDER?.trim().toLowerCase();
      const geminiConfigured = providers.find((p) => p.id === "gemini" && p.isConfigured);
      provider = (forcedDefault && providers.some((p) => p.id === forcedDefault))
        ? forcedDefault
        : (geminiConfigured ? "gemini" : (providers.find((p) => p.isConfigured)?.id || "gemini"));
    }

    // Auto-resolve model if missing or set to "default" / "auto"
    if (!model || typeof model !== "string" || model === "default" || model === "auto") {
      const providers = getProviderConfigStatus();
      const pObj = providers.find((p) => p.id === provider);
      model = pObj?.defaultModel || "gemini-3-flash-preview";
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
    let sanitizedMessages = messages.slice(-15).map((m) => {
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

    // Contextual injection: inject Candidate's active Resume & ATS state if available
    try {
      const resumeDoc = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 }).lean();
      let contextSummary = "";
      if (resumeDoc) {
        contextSummary = `[SYSTEM CONTEXT - Candidate Profile & Active Resume State:
- Active File: ${resumeDoc.fileName}
- Target Role: ${resumeDoc.targetRole || "Software Development Engineer (SDE)"}
- ATS Score: ${resumeDoc.atsScore}/100
- Detected Skills: ${(resumeDoc.skillsDetected || []).join(", ") || "None detected"}
- Top Strengths: ${(resumeDoc.resumeStrengths || []).slice(0, 3).join("; ")}
- Improvement Areas: ${(resumeDoc.areasForImprovement || []).slice(0, 3).join("; ")}
- Top Suggested Bullet Diff: "${resumeDoc.suggestedImprovements?.[0]?.current || ""}" -> "${resumeDoc.suggestedImprovements?.[0]?.suggested || ""}"]`;
      } else {
        contextSummary = `[SYSTEM CONTEXT - Candidate Profile & Resume State:
- Active File: None. Candidate has NOT uploaded a resume yet.
- Guidance: If candidate asks about their resume, ATS score, or project questions, explain that no resume is currently active and prompt them to upload their PDF/DOCX resume on the Resume-Based Mock page to get personalized analysis.]`;
      }

      // Prepend to earliest user message in current batch
      const firstUserIdx = sanitizedMessages.findIndex((m) => m.role === "user");
      if (firstUserIdx !== -1) {
        sanitizedMessages = [
          ...sanitizedMessages.slice(0, firstUserIdx),
          {
            role: "user",
            content: `${contextSummary}\n\nCandidate Question: ${sanitizedMessages[firstUserIdx].content}`,
          },
          ...sanitizedMessages.slice(firstUserIdx + 1),
        ];
      }
    } catch (e) {
      // Non-blocking context lookup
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
    const isQuotaError = Boolean(
      error.isQuotaError ||
      error.message?.includes("quota") ||
      error.message?.includes("rate limit") ||
      error.message?.includes("credit_balance_exhausted")
    );

    return res.status(status).json({
      success: false,
      isNotConfigured: Boolean(error.isNotConfigured),
      isQuotaError,
      providerId: error.providerId,
      message: error.message || "An unexpected error occurred while communicating with the AI service.",
    });
  }
};
