import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../services/api";

let idCounter = 0;
const nextId = () => `msg_${Date.now()}_${idCounter++}`;

export const DEFAULT_PROVIDERS = [
  {
    id: "gemini",
    name: "Google Gemini",
    displayName: "Google Gemini (Free Tier)",
    description: "Official Google Gemini models with generous free-tier quotas for interview coaching & DSA",
    isConfigured: false,
    defaultModel: "gemini-3-flash-preview",
    models: [
      { id: "gemini-3-flash-preview", name: "Gemini 3 Flash Preview", description: "Latest fast model eligible for Gemini API free tier", category: "Free Tier Recommended" },
      { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash Lite", description: "Ultra-low latency model with high free-tier rate limits", category: "Free Tier Fast" },
      { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", description: "High-intelligence flagship Gemini model for deep DSA & architecture", category: "Free Tier Flagship" },
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    displayName: "OpenAI (ChatGPT)",
    description: "Industry-standard reasoning and conversational intelligence",
    isConfigured: false,
    defaultModel: "gpt-4o",
    models: [
      { id: "gpt-4o", name: "GPT-4o", description: "Flagship high-intelligence multimodal model", category: "Flagship" },
      { id: "gpt-4o-mini", name: "GPT-4o mini", description: "Fast, cost-efficient model", category: "Fast" },
      { id: "o3-mini", name: "o3-mini", description: "Specialized STEM reasoning model for DSA", category: "Reasoning" },
      { id: "o1", name: "o1", description: "Advanced deep reasoning model", category: "Reasoning" },
      { id: "gpt-4-turbo", name: "GPT-4 Turbo", description: "High-capability coding expertise", category: "Standard" },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    displayName: "Anthropic (Claude)",
    description: "Exceptional code synthesis, technical nuances & long context",
    isConfigured: false,
    defaultModel: "claude-3-5-sonnet-20241022",
    models: [
      { id: "claude-3-7-sonnet-20250219", name: "Claude 3.7 Sonnet", description: "Hybrid reasoning & high-accuracy flagship", category: "Flagship" },
      { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet", description: "Elite coding, architecture analysis & detailed mock reviews", category: "Flagship" },
      { id: "claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku", description: "Ultra-fast response latency for drills", category: "Fast" },
      { id: "claude-3-opus-20240229", name: "Claude 3 Opus", description: "Deep analytical intelligence", category: "Analytical" },
    ],
  },
  {
    id: "perplexity",
    name: "Perplexity",
    displayName: "Perplexity",
    description: "Real-time web knowledge, current engineering trends & interview benchmarks",
    isConfigured: false,
    defaultModel: "sonar-pro",
    models: [
      { id: "sonar-pro", name: "Sonar Pro", description: "Advanced search intelligence with deep live synthesis", category: "Search & Synthesis" },
      { id: "sonar", name: "Sonar", description: "Fast, grounded online search", category: "Fast Search" },
      { id: "sonar-reasoning-pro", name: "Sonar Reasoning Pro", description: "Real-time search paired with chain-of-thought logic", category: "Reasoning & Search" },
      { id: "sonar-reasoning", name: "Sonar Reasoning", description: "Search-augmented technical problem solving", category: "Reasoning" },
    ],
  },
];

export const SUGGESTIONS = [
  {
    id: "generate-interview",
    icon: "target",
    label: "Generate Interview",
    prompt: "Generate a mock SDE interview for me based on my recent performance.",
  },
  {
    id: "review-resume",
    icon: "file",
    label: "Review Resume",
    prompt: "Review my resume and tell me what to improve for SDE internship applications.",
  },
  {
    id: "explain-dsa",
    icon: "code",
    label: "Explain DSA",
    prompt: "Explain sliding window technique with an example problem.",
  },
  {
    id: "analyze-performance",
    icon: "chart",
    label: "Analyze Performance",
    prompt: "How can I improve? Analyze my interview performance so far.",
  },
  {
    id: "system-design",
    icon: "layers",
    label: "System Design",
    prompt: "Walk me through designing a URL shortener.",
  },
  {
    id: "hr-interview",
    icon: "mic",
    label: "HR Interview",
    prompt: "Give me 5 common HR interview questions with strong sample answers.",
  },
];

function makeConversation(title = "New chat") {
  return {
    id: `conv_${Date.now()}_${idCounter++}`,
    title,
    createdAt: Date.now(),
    messages: [],
  };
}

export function useChat() {
  const [providers, setProviders] = useState(DEFAULT_PROVIDERS);
  const [loadingProviders, setLoadingProviders] = useState(true);

  const [selectedProvider, setSelectedProviderState] = useState(() => {
    const explicitlyChosen = localStorage.getItem("prepzo_ai_user_selected") === "true";
    const stored = localStorage.getItem("prepzo_ai_provider");
    // Migration: automatically default existing sessions to "gemini" unless user explicitly selected another provider
    if (!explicitlyChosen || (stored === "openai" && !explicitlyChosen)) {
      localStorage.setItem("prepzo_ai_provider", "gemini");
      return "gemini";
    }
    return stored || "gemini";
  });

  const [selectedModel, setSelectedModelState] = useState(() => {
    const explicitlyChosen = localStorage.getItem("prepzo_ai_user_selected") === "true";
    const storedModel = localStorage.getItem("prepzo_ai_model");
    if (
      !explicitlyChosen ||
      !storedModel ||
      storedModel.includes("2.5") ||
      storedModel.includes("2.0") ||
      storedModel.includes("1.5") ||
      storedModel === "gpt-4o"
    ) {
      localStorage.setItem("prepzo_ai_model", "gemini-3-flash-preview");
      return "gemini-3-flash-preview";
    }
    return storedModel || "gemini-3-flash-preview";
  });

  const [conversations, setConversations] = useState([
    makeConversation("Welcome"),
  ]);

  const [activeId, setActiveId] = useState(() => conversations[0]?.id);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef(null);

  // Fetch provider configuration status from backend
  const refreshProviders = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      setLoadingProviders(true);
      const res = await apiRequest("/ai/providers", { token });
      if (res?.success && Array.isArray(res.providers)) {
        setProviders(res.providers);

        const explicitlyChosen = localStorage.getItem("prepzo_ai_user_selected") === "true";
        const currentP = res.providers.find((p) => p.id === selectedProvider);
        const shouldSwitchToDefault =
          !currentP ||
          (!explicitlyChosen && res.defaultProvider && res.defaultProvider !== selectedProvider) ||
          (!currentP.isConfigured && res.defaultProvider && res.defaultProvider !== selectedProvider);

        if (shouldSwitchToDefault) {
          const fallback = res.defaultProvider || res.providers[0]?.id || "gemini";
          setSelectedProviderState(fallback);
          localStorage.setItem("prepzo_ai_provider", fallback);

          const fallbackP = res.providers.find((p) => p.id === fallback);
          if (fallbackP) {
            const targetModel = res.defaultModel || fallbackP.defaultModel || fallbackP.models[0]?.id;
            setSelectedModelState(targetModel);
            localStorage.setItem("prepzo_ai_model", targetModel);
          }
        }
      }
    } catch (err) {
      console.warn("Could not fetch AI providers from backend:", err.message);
    } finally {
      setLoadingProviders(false);
    }
  }, [selectedProvider]);

  useEffect(() => {
    refreshProviders();
  }, [refreshProviders]);

  const currentProviderObj = providers.find((p) => p.id === selectedProvider) || providers[0];
  const availableModels = currentProviderObj?.models || [];
  const currentModelObj = availableModels.find((m) => m.id === selectedModel) || availableModels[0];

  const setProvider = useCallback(
    (providerId) => {
      const p = providers.find((item) => item.id === providerId);
      if (!p) return;

      setSelectedProviderState(p.id);
      localStorage.setItem("prepzo_ai_provider", p.id);
      localStorage.setItem("prepzo_ai_user_selected", "true");

      const newModel = p.defaultModel || p.models[0]?.id;
      if (newModel) {
        setSelectedModelState(newModel);
        localStorage.setItem("prepzo_ai_model", newModel);
      }
    },
    [providers]
  );

  const setModel = useCallback((modelId) => {
    setSelectedModelState(modelId);
    localStorage.setItem("prepzo_ai_model", modelId);
    localStorage.setItem("prepzo_ai_user_selected", "true");
  }, []);

  const active =
    conversations.find((c) => c.id === activeId) || conversations[0];
  const messages = active?.messages || [];

  const updateActive = useCallback(
    (updater) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeId ? { ...c, ...updater(c) } : c
        )
      );
    },
    [activeId]
  );

  const send = useCallback(
    async (text) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;

      const userMsg = {
        id: nextId(),
        role: "user",
        content: trimmed,
        createdAt: Date.now(),
      };

      const assistantMsg = {
        id: nextId(),
        role: "assistant",
        content: "",
        createdAt: Date.now(),
        provider: selectedProvider,
        model: selectedModel,
      };

      // Add messages to active conversation
      updateActive((c) => ({
        messages: [...c.messages, userMsg, assistantMsg],
        title: c.messages.length === 0 ? trimmed.slice(0, 40) : c.title,
      }));

      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      const token = localStorage.getItem("token");

      // Format conversation history for AI context
      const historyToSend = [
        ...messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        { role: "user", content: trimmed },
      ];

      try {
        const response = await apiRequest("/ai/chat", {
          method: "POST",
          token,
          body: {
            provider: selectedProvider,
            model: selectedModel,
            messages: historyToSend,
          },
          signal: controller.signal,
        });

        if (response?.success && response.message?.content) {
          updateActive((c) => {
            const msgs = [...c.messages];
            const last = msgs[msgs.length - 1];
            if (last && last.role === "assistant") {
              msgs[msgs.length - 1] = {
                ...last,
                content: response.message.content,
                citations: response.citations || [],
                provider: response.provider,
                model: response.model,
              };
            }
            return { messages: msgs };
          });
        } else {
          throw new Error(response?.message || "Failed to receive response from AI service.");
        }
      } catch (err) {
        if (err.name === "AbortError") {
          updateActive((c) => {
            const msgs = [...c.messages];
            const last = msgs[msgs.length - 1];
            if (last && last.role === "assistant" && !last.content) {
              msgs[msgs.length - 1] = {
                ...last,
                content: "Generation was cancelled.",
              };
            }
            return { messages: msgs };
          });
        } else {
          const errMsg = err.message || "Failed to generate AI response.";
          const isNotConfigured = err.data?.isNotConfigured || errMsg.includes("not configured");
          const isQuota =
            err.data?.isQuotaError ||
            errMsg.includes("quota") ||
            errMsg.includes("rate limit") ||
            errMsg.includes("credit_balance_exhausted");

          updateActive((c) => {
            const msgs = [...c.messages];
            const last = msgs[msgs.length - 1];
            if (last && last.role === "assistant") {
              let helpfulText = `**Error:** ${errMsg}\n\nPlease try again or select a different model in settings.`;
              if (isNotConfigured) {
                helpfulText = `**${currentProviderObj.displayName} is not configured.**\n\nTo use this provider, please add \`${
                  currentProviderObj.id.toUpperCase()
                }_API_KEY\` to your backend \`.env\` file and restart the server.\n\nYou can click the settings icon above to choose another AI provider.`;
              } else if (isQuota && selectedProvider === "openai") {
                helpfulText = `**OpenAI rate limit or quota exceeded.**\n\nYour OpenAI account credit balance is exhausted. Google Gemini Free Tier is available and configured on Prepzo. Click the settings icon above to select **Google Gemini (Free Tier)** to continue interview prep without interruption.`;
              }

              msgs[msgs.length - 1] = {
                ...last,
                content: helpfulText,
                isError: true,
                isNotConfigured,
              };
            }
            return { messages: msgs };
          });
        }
      } finally {
        setIsStreaming(false);
        abortRef.current = null;
      }
    },
    [isStreaming, messages, selectedProvider, selectedModel, updateActive, currentProviderObj]
  );

  const stop = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
  }, []);

  const regenerate = useCallback(() => {
    if (isStreaming) return;

    let lastUserContent = null;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        lastUserContent = messages[i].content;
        break;
      }
    }

    if (!lastUserContent) return;

    // Remove the last assistant response
    updateActive((c) => {
      const msgs = [...c.messages];
      if (msgs.length > 0 && msgs[msgs.length - 1].role === "assistant") {
        msgs.pop();
      }
      return { messages: msgs };
    });

    send(lastUserContent);
  }, [isStreaming, messages, send, updateActive]);

  const newChat = useCallback(() => {
    const conv = makeConversation("New chat");
    setConversations((prev) => [conv, ...prev]);
    setActiveId(conv.id);
  }, []);

  const clearChat = useCallback(() => {
    updateActive(() => ({
      messages: [],
      title: "New chat",
    }));
  }, [updateActive]);

  const selectConversation = useCallback((id) => setActiveId(id), []);

  const deleteConversation = useCallback(
    (id) => {
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (next.length === 0) {
          const conv = makeConversation("New chat");
          setActiveId(conv.id);
          return [conv];
        }
        if (id === activeId) setActiveId(next[0].id);
        return next;
      });
    },
    [activeId]
  );

  return {
    providers,
    loadingProviders,
    selectedProvider,
    selectedModel,
    currentProviderObj,
    currentModelObj,
    availableModels,
    setProvider,
    setModel,
    refreshProviders,
    conversations,
    activeConversation: active,
    messages,
    isStreaming,
    send,
    stop,
    regenerate,
    newChat,
    clearChat,
    selectConversation,
    deleteConversation,
    suggestions: SUGGESTIONS,
  };
}
