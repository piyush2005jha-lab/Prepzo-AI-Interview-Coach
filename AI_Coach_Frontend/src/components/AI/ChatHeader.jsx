import { Settings, History, X, Bot } from "lucide-react";

export default function ChatHeader({
  onOpenHistory,
  onOpenSettings,
  onClose,
  showClose,
  currentProvider,
  currentModel,
}) {
  const providerLabel = currentProvider?.displayName || currentProvider?.name || "Google Gemini";
  const modelLabel = currentModel?.name || "Gemini 3 Flash Preview";
  const isReady = Boolean(currentProvider?.isConfigured);

  return (
    <div className="ai-header">
      <div className="ai-header-left">
        <div className="ai-header-icon">
          <Bot size={16} />
        </div>

        <div>
          <p className="ai-header-title">Prepzo Copilot</p>

          <div
            className="ai-header-meta clickable"
            onClick={onOpenSettings}
            title="Click to configure AI Provider and Model"
            role="button"
            tabIndex={0}
          >
            <span
              className={`ai-status-dot ${isReady ? "online" : "unconfigured"}`}
            />
            <span>{isReady ? "Ready" : "Config Needed"}</span>

            <span>·</span>

            <span className="ai-model">{providerLabel}: {modelLabel}</span>
          </div>
        </div>
      </div>

      <div className="ai-header-actions">
        <button
          className="ai-icon-btn"
          onClick={onOpenHistory}
          aria-label="Conversation history"
          title="History (Ctrl+K)"
        >
          <History size={15} />
        </button>

        <button
          className="ai-icon-btn"
          onClick={onOpenSettings}
          aria-label="AI Provider & Model Settings"
          title="AI Settings & Providers"
        >
          <Settings size={15} />
        </button>

        {showClose && (
          <button
            className="ai-icon-btn close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
