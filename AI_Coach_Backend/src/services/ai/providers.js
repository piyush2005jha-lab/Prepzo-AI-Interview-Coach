// Multi-provider AI Integration for Prepzo AI Interview Coach
// Supports Google Gemini (Free Tier), OpenAI (ChatGPT), Anthropic (Claude), and Perplexity
import { GoogleGenAI } from "@google/genai";

export const SUPPORTED_PROVIDERS = {
  gemini: {
    id: "gemini",
    name: "Google Gemini",
    displayName: "Google Gemini (Free Tier)",
    description: "Official Google Gemini models with generous free-tier quotas for interview coaching & DSA",
    envKey: "GEMINI_API_KEY",
    defaultModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    models: [
      {
        id: "gemini-3-flash-preview",
        name: "Gemini 3 Flash Preview",
        description: "Latest fast model eligible for Gemini API free tier with high responsiveness",
        category: "Free Tier Recommended",
      },
      {
        id: "gemini-3.5-flash-lite",
        name: "Gemini 3.5 Flash Lite",
        description: "Ultra-low latency model with generous free tier throughput for real-time coding drills",
        category: "Free Tier Fast",
      },
      {
        id: "gemini-3.8-flash",
        name: "Gemini 3.8 Flash",
        description: "Flagship Gemini model for deep DSA, technical problem solving & architecture",
        category: "Free Tier Flagship",
      },
    ],
  },
  openai: {
    id: "openai",
    name: "OpenAI",
    displayName: "OpenAI (ChatGPT)",
    description: "Industry-standard reasoning and conversational intelligence",
    envKey: "OPENAI_API_KEY",
    defaultModel: "gpt-4o",
    models: [
      {
        id: "gpt-4o",
        name: "GPT-4o",
        description: "Flagship high-intelligence multimodal model for deep interview coaching",
        category: "Flagship",
      },
      {
        id: "gpt-4o-mini",
        name: "GPT-4o mini",
        description: "Fast, cost-efficient model ideal for quick feedback & Q&A",
        category: "Fast",
      },
      {
        id: "o3-mini",
        name: "o3-mini",
        description: "Specialized STEM reasoning model for DSA & algorithmic problem solving",
        category: "Reasoning",
      },
      {
        id: "o1",
        name: "o1",
        description: "Advanced deep reasoning model for complex system design & architecture",
        category: "Reasoning",
      },
      {
        id: "gpt-4-turbo",
        name: "GPT-4 Turbo",
        description: "High-capability GPT-4 model with broad coding expertise",
        category: "Standard",
      },
    ],
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    displayName: "Anthropic (Claude)",
    description: "Exceptional code synthesis, technical nuances & long context",
    envKey: "ANTHROPIC_API_KEY",
    defaultModel: "claude-3-5-sonnet-20241022",
    models: [
      {
        id: "claude-3-7-sonnet-20250219",
        name: "Claude 3.7 Sonnet",
        description: "Hybrid reasoning & high-accuracy flagship for technical interviews",
        category: "Flagship",
      },
      {
        id: "claude-3-5-sonnet-20241022",
        name: "Claude 3.5 Sonnet",
        description: "Elite coding, architecture analysis & detailed mock reviews",
        category: "Flagship",
      },
      {
        id: "claude-3-5-haiku-20241022",
        name: "Claude 3.5 Haiku",
        description: "Ultra-fast response latency for rapid mock interview drills",
        category: "Fast",
      },
      {
        id: "claude-3-opus-20240229",
        name: "Claude 3 Opus",
        description: "Deep analytical intelligence for leadership & behavioural assessment",
        category: "Analytical",
      },
    ],
  },
  perplexity: {
    id: "perplexity",
    name: "Perplexity",
    displayName: "Perplexity",
    description: "Real-time web knowledge, current engineering trends & interview benchmarks",
    envKey: "PERPLEXITY_API_KEY",
    defaultModel: "sonar-pro",
    models: [
      {
        id: "sonar-pro",
        name: "Sonar Pro",
        description: "Advanced search intelligence with deep live technical synthesis",
        category: "Search & Synthesis",
      },
      {
        id: "sonar",
        name: "Sonar",
        description: "Fast, grounded online search for company interview experiences",
        category: "Fast Search",
      },
      {
        id: "sonar-reasoning-pro",
        name: "Sonar Reasoning Pro",
        description: "Real-time search paired with chain-of-thought engineering logic",
        category: "Reasoning & Search",
      },
      {
        id: "sonar-reasoning",
        name: "Sonar Reasoning",
        description: "Search-augmented technical problem solving",
        category: "Reasoning",
      },
    ],
  },
};

const SYSTEM_PROMPT = `You are Prepzo Copilot, an elite AI technical interview and career coach.
Your job is to prepare candidates for engineering and software interviews at top tech companies.

Core Capabilities & Output Standards:
1. Programming and Data Structures & Algorithms (DSA):
   - Explain algorithms, patterns, and concepts step by step with clear intuition.
   - Provide concrete dry runs with sample inputs, variable tracking, and state transitions.
   - Always analyze and explicitly state Big-O Time Complexity and Space Complexity with clear reasoning.
2. Complete Code Solutions:
   - When requested for programming solutions (including Java, Python, C++, or JavaScript), provide complete, idiomatic, runnable code rather than incomplete skeletons or omitted methods.
   - For Java solutions, include standard class declarations, proper method signatures, necessary imports, and clear comments.
3. System Design & Behavioral:
   - Structure designs cleanly: Requirements → High-Level Architecture → Data Model → Deep-Dive & Scale → Trade-offs & Failure Modes.
   - When evaluating answers, highlight genuine strengths, identify concrete technical gaps, and provide optimal follow-up strategies.
4. Conversation Flow & Edge Cases:
   - Support follow-up questions seamlessly using previous conversation context.
   - Handle empty or short prompts gracefully by clarifying intent and offering high-yield interview topics.
   - Handle long prompts thoroughly with structured markdown headings, lists, and code blocks.
Keep responses concise, readable, encouraging, and directly relevant to the user's questions.`;

export function getProviderConfigStatus() {
  const providers = [];

  for (const [key, p] of Object.entries(SUPPORTED_PROVIDERS)) {
    const apiKey = process.env[p.envKey];
    const isConfigured = Boolean(apiKey && apiKey.trim().length > 0);

    providers.push({
      id: p.id,
      name: p.name,
      displayName: p.displayName,
      description: p.description,
      isConfigured,
      defaultModel: p.defaultModel,
      models: p.models,
    });
  }

  return providers;
}

export function validateProviderAndModel(providerId, modelId) {
  const provider = SUPPORTED_PROVIDERS[providerId];
  if (!provider) {
    return {
      valid: false,
      error: `Unsupported provider "${providerId}". Supported providers: ${Object.keys(
        SUPPORTED_PROVIDERS
      ).join(", ")}.`,
    };
  }

  const model = provider.models.find((m) => m.id === modelId);
  if (!model) {
    return {
      valid: false,
      error: `Unsupported model "${modelId}" for provider ${provider.displayName}. Allowed models: ${provider.models
        .map((m) => m.id)
        .join(", ")}.`,
    };
  }

  return { valid: true, provider, model };
}

// ---------------------------------------------------------------------------
// Provider-specific HTTP adapters using official REST APIs & SDKs
// ---------------------------------------------------------------------------

let geminiClientInstance = null;
let cachedGeminiKey = null;

function getGeminiClient(apiKey) {
  if (!geminiClientInstance || cachedGeminiKey !== apiKey) {
    geminiClientInstance = new GoogleGenAI({ apiKey });
    cachedGeminiKey = apiKey;
  }
  return geminiClientInstance;
}

export function isRetryableNetworkError(err) {
  if (!err) return false;
  const status =
    err.status ||
    err.statusCode ||
    (err.sdkHttpResponse && err.sdkHttpResponse.statusCode);

  // Quota, auth, bad request, and not found must never be retried
  if (
    status === 429 ||
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404
  ) {
    return false;
  }

  const msg = String(err.message || "").toLowerCase();
  if (
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("api_key_invalid") ||
    msg.includes("not_found")
  ) {
    return false;
  }

  return (
    msg.includes("fetch failed") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("network") ||
    msg.includes("timeout") ||
    msg.includes("high demand") ||
    msg.includes("unavailable") ||
    msg.includes("503") ||
    status === 503 ||
    status === 502
  );
}

export function classifyGeminiError(err, model) {
  const status =
    err.status ||
    err.statusCode ||
    (err.sdkHttpResponse && err.sdkHttpResponse.statusCode);
  const msg = String(err.message || "").toLowerCase();

  if (
    status === 429 ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota exceeded") ||
    msg.includes("rate limit")
  ) {
    const error = new Error(
      "Gemini API free-tier quota or rate limit exceeded. Please wait a moment before sending another request, or check your Google AI Studio quota limits."
    );
    error.statusCode = 429;
    error.isQuotaError = true;
    return error;
  }

  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    msg.includes("api_key_invalid") ||
    msg.includes("api key not valid") ||
    msg.includes("permission_denied")
  ) {
    const error = new Error(
      "Invalid Gemini API key. Please check that GEMINI_API_KEY in your backend .env file is correct and active."
    );
    error.statusCode = 401;
    error.isAuthError = true;
    return error;
  }

  if (
    status === 404 ||
    msg.includes("not_found") ||
    msg.includes("model not found")
  ) {
    const error = new Error(
      `Requested Gemini model "${model}" is not available on this API key or region. Please select an eligible model such as gemini-3-flash-preview or gemini-3.5-flash-lite.`
    );
    error.statusCode = 404;
    return error;
  }

  const error = new Error(
    `Gemini Error: ${err.message || "An error occurred with Google Gemini API"}`
  );
  error.statusCode = status && status >= 400 && status < 600 ? status : 500;
  return error;
}

export async function callGemini({
  model,
  messages,
  apiKey,
  systemInstruction,
  temperature,
  responseFormat,
}) {
  const ai = getGeminiClient(apiKey);
  const activeSystemPrompt = systemInstruction || SYSTEM_PROMPT;
  const isJsonExpected =
    responseFormat === "json" ||
    (systemInstruction && systemInstruction.includes("JSON"));

  const contents = [];
  let lastRole = null;

  for (const m of messages) {
    const role =
      m.role === "assistant" || m.role === "model" ? "model" : "user";
    const text = String(m.content || "").trim();
    if (!text) continue;

    if (role === lastRole && contents.length > 0) {
      contents[contents.length - 1].parts[0].text += `\n\n${text}`;
    } else {
      contents.push({
        role,
        parts: [{ text }],
      });
      lastRole = role;
    }
  }

  if (contents.length === 0 || contents[0].role !== "user") {
    contents.unshift({ role: "user", parts: [{ text: "Hello" }] });
  }

  let attempt = 0;
  const maxAttempts = 2; // At most 1 retry for transient network errors only

  const requestConfig = {
    systemInstruction: activeSystemPrompt,
    temperature: typeof temperature === "number" ? temperature : 0.7,
    maxOutputTokens: 8192,
  };
  if (isJsonExpected) {
    requestConfig.responseMimeType = "application/json";
  }

  while (attempt < maxAttempts) {
    attempt++;
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: requestConfig,
      });

      const replyText = response?.text;
      if (!replyText || !replyText.trim()) {
        throw new Error("Gemini returned an empty response.");
      }

      return {
        content: replyText.trim(),
        provider: "gemini",
        model,
        usage: response.usageMetadata || null,
      };
    } catch (err) {
      if (attempt < maxAttempts && isRetryableNetworkError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }

      // If a specific model encounters temporary 503 high demand or 404,
      // resiliently try an alternate free-tier model strictly within Gemini (never OpenAI)
      const isOverloadedOrNotFound =
        err.status === 503 ||
        String(err.message || "").includes("high demand") ||
        String(err.message || "").includes("503") ||
        err.status === 404;

      if (isOverloadedOrNotFound) {
        const fallbackModel =
          model === "gemini-3-flash-preview"
            ? "gemini-3.5-flash-lite"
            : "gemini-3-flash-preview";

        try {
          const fallbackRes = await ai.models.generateContent({
            model: fallbackModel,
            contents,
            config: requestConfig,
          });
          const replyText = fallbackRes?.text;
          if (replyText && replyText.trim()) {
            return {
              content: replyText.trim(),
              provider: "gemini",
              model: fallbackModel,
              usage: fallbackRes.usageMetadata || null,
            };
          }
        } catch {
          // If fallback fails, throw original classified error
        }
      }

      throw classifyGeminiError(err, model);
    }
  }
}

async function callOpenAI({
  model,
  messages,
  apiKey,
  systemInstruction,
  temperature,
  responseFormat,
}) {
  const isReasoningModel = model.startsWith("o1") || model.startsWith("o3");
  const activePrompt = systemInstruction || SYSTEM_PROMPT;
  const isJsonExpected =
    responseFormat === "json" ||
    (systemInstruction && systemInstruction.includes("JSON"));

  const formattedMessages = [
    {
      role: isReasoningModel ? "user" : "system",
      content: isReasoningModel ? `Instructions:\n${activePrompt}` : activePrompt,
    },
    ...messages.map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").trim(),
    })),
  ];

  const payload = {
    model,
    messages: formattedMessages,
  };

  if (isReasoningModel) {
    payload.max_completion_tokens = 2500;
  } else {
    payload.max_tokens = 2048;
    payload.temperature = typeof temperature === "number" ? temperature : 0.7;
    if (isJsonExpected) {
      payload.response_format = { type: "json_object" };
    }
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(35000),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errMsg = data?.error?.message || `OpenAI request failed with status ${response.status}`;
    if (response.status === 401) {
      throw new Error("Invalid OpenAI API key. Please check OPENAI_API_KEY in your backend configuration.");
    }
    if (response.status === 429) {
      throw new Error("OpenAI rate limit or quota exceeded. Please try again later or check your OpenAI account billing.");
    }
    throw new Error(`OpenAI Error: ${errMsg}`);
  }

  const replyText = data?.choices?.[0]?.message?.content;
  if (!replyText) {
    throw new Error("OpenAI returned an empty response.");
  }

  return {
    content: replyText.trim(),
    provider: "openai",
    model,
    usage: data?.usage,
  };
}

async function callAnthropic({
  model,
  messages,
  apiKey,
  systemInstruction,
  temperature,
}) {
  // Anthropic Messages API expects `system` prompt top-level,
  // and `messages` must strictly alternate user/assistant.
  const formattedMessages = [];
  let lastRole = null;

  for (const m of messages) {
    const role = m.role === "assistant" ? "assistant" : "user";
    const content = String(m.content || "").trim();
    if (!content) continue;

    if (role === lastRole) {
      // Merge consecutive messages of the same role
      formattedMessages[formattedMessages.length - 1].content += `\n\n${content}`;
    } else {
      formattedMessages.push({ role, content });
      lastRole = role;
    }
  }

  // Ensure conversation starts with user message
  if (formattedMessages.length === 0 || formattedMessages[0].role !== "user") {
    formattedMessages.unshift({ role: "user", content: "Hello" });
  }

  const payload = {
    model,
    system: systemInstruction || SYSTEM_PROMPT,
    max_tokens: 2048,
    temperature: typeof temperature === "number" ? temperature : 0.7,
    messages: formattedMessages,
  };

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(35000),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errMsg = data?.error?.message || `Anthropic request failed with status ${response.status}`;
    if (response.status === 401) {
      throw new Error("Invalid Anthropic API key. Please check ANTHROPIC_API_KEY in your backend configuration.");
    }
    if (response.status === 429) {
      throw new Error("Anthropic rate limit exceeded. Please try again in a few moments.");
    }
    throw new Error(`Anthropic Error: ${errMsg}`);
  }

  const replyText = data?.content?.find((part) => part.type === "text")?.text;
  if (!replyText) {
    throw new Error("Anthropic returned an empty response.");
  }

  return {
    content: replyText.trim(),
    provider: "anthropic",
    model,
    usage: data?.usage,
  };
}

async function callPerplexity({
  model,
  messages,
  apiKey,
  systemInstruction,
  temperature,
}) {
  const formattedMessages = [
    { role: "system", content: systemInstruction || SYSTEM_PROMPT },
    ...messages.map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").trim(),
    })),
  ];

  const payload = {
    model,
    messages: formattedMessages,
    max_tokens: 2048,
    temperature: typeof temperature === "number" ? temperature : 0.2,
  };

  const response = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(35000),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const errMsg = data?.error?.message || data?.detail || `Perplexity request failed with status ${response.status}`;
    if (response.status === 401) {
      throw new Error("Invalid Perplexity API key. Please check PERPLEXITY_API_KEY in your backend configuration.");
    }
    if (response.status === 429) {
      throw new Error("Perplexity rate limit or quota exceeded. Please check your account usage.");
    }
    throw new Error(`Perplexity Error: ${errMsg}`);
  }

  const replyText = data?.choices?.[0]?.message?.content;
  if (!replyText) {
    throw new Error("Perplexity returned an empty response.");
  }

  return {
    content: replyText.trim(),
    provider: "perplexity",
    model,
    citations: data?.citations || [],
    usage: data?.usage,
  };
}

// ---------------------------------------------------------------------------
// Common AI Gateway Interface
// ---------------------------------------------------------------------------

let customAIHandler = null;

export function setCustomAIHandler(handler) {
  customAIHandler = handler;
}

export async function generateAIResponse({
  providerId,
  modelId,
  messages,
  systemInstruction,
  temperature,
  responseFormat,
}) {
  if (typeof customAIHandler === "function") {
    const customResult = await customAIHandler({
      providerId,
      modelId,
      messages,
      systemInstruction,
      temperature,
      responseFormat,
    });
    if (customResult) return customResult;
  }

  const { valid, provider, error } = validateProviderAndModel(providerId, modelId);
  if (!valid) {
    const err = new Error(error);
    err.statusCode = 400;
    throw err;
  }

  const apiKey = process.env[provider.envKey];
  if (!apiKey || apiKey.trim().length === 0) {
    const err = new Error(
      `${provider.displayName} is not configured on this server. To enable it, set ${provider.envKey} in the backend .env file.`
    );
    err.statusCode = 503;
    err.isNotConfigured = true;
    err.providerId = provider.id;
    throw err;
  }

  switch (provider.id) {
    case "gemini":
      return await callGemini({
        model: modelId,
        messages,
        apiKey,
        systemInstruction,
        temperature,
        responseFormat,
      });
    case "openai":
      return await callOpenAI({
        model: modelId,
        messages,
        apiKey,
        systemInstruction,
        temperature,
        responseFormat,
      });
    case "anthropic":
      return await callAnthropic({
        model: modelId,
        messages,
        apiKey,
        systemInstruction,
        temperature,
      });
    case "perplexity":
      return await callPerplexity({
        model: modelId,
        messages,
        apiKey,
        systemInstruction,
        temperature,
      });
    default: {
      const err = new Error(`Unhandled provider adapter for ${provider.id}`);
      err.statusCode = 500;
      throw err;
    }
  }
}
