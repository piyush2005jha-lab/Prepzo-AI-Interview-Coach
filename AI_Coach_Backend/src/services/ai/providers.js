// Multi-provider AI Integration for Prepzo AI Interview Coach
// Supports OpenAI (ChatGPT), Anthropic (Claude), and Perplexity

export const SUPPORTED_PROVIDERS = {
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
Provide clear, structured, encouraging, and actionable guidance.
When providing code, write clean, well-commented code using appropriate markdown syntax.
When evaluating answers or system designs, highlight strengths, identify concrete gaps, and provide optimal follow-up strategies.
Keep responses concise, readable, and directly relevant to the user's questions.`;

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
// Provider-specific HTTP adapters using official REST APIs
// ---------------------------------------------------------------------------

async function callOpenAI({ model, messages, apiKey }) {
  const isReasoningModel = model.startsWith("o1") || model.startsWith("o3");

  const formattedMessages = [
    { role: isReasoningModel ? "user" : "system", content: isReasoningModel ? `Instructions:\n${SYSTEM_PROMPT}` : SYSTEM_PROMPT },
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
    payload.temperature = 0.7;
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

async function callAnthropic({ model, messages, apiKey }) {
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
    system: SYSTEM_PROMPT,
    max_tokens: 2048,
    temperature: 0.7,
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

async function callPerplexity({ model, messages, apiKey }) {
  const formattedMessages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...messages.map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: String(m.content || "").trim(),
    })),
  ];

  const payload = {
    model,
    messages: formattedMessages,
    max_tokens: 2048,
    temperature: 0.2,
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

export async function generateAIResponse({ providerId, modelId, messages }) {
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
    case "openai":
      return await callOpenAI({ model: modelId, messages, apiKey });
    case "anthropic":
      return await callAnthropic({ model: modelId, messages, apiKey });
    case "perplexity":
      return await callPerplexity({ model: modelId, messages, apiKey });
    default: {
      const err = new Error(`Unhandled provider adapter for ${provider.id}`);
      err.statusCode = 500;
      throw err;
    }
  }
}
