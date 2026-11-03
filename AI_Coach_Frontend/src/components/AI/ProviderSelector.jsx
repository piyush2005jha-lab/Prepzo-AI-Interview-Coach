import { Bot, Check, AlertCircle, ChevronDown, Sparkles } from "lucide-react";

export default function ProviderSelector({
  providers,
  selectedProvider,
  selectedModel,
  onSelectProvider,
  onSelectModel,
  variant = "compact", // "compact" | "full"
}) {
  const currentProvider = providers.find((p) => p.id === selectedProvider) || providers[0];
  const availableModels = currentProvider?.models || [];
  const currentModel = availableModels.find((m) => m.id === selectedModel) || availableModels[0];

  if (variant === "compact") {
    return (
      <div className="ai-selector-bar">
        <div className="ai-select-wrap">
          <select
            className="ai-select provider-select"
            value={selectedProvider}
            onChange={(e) => onSelectProvider(e.target.value)}
            aria-label="Select AI Provider"
          >
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.displayName} {p.isConfigured ? "✓" : "(Not Configured)"}
              </option>
            ))}
          </select>
          <ChevronDown size={11} className="ai-select-arrow" />
        </div>

        <div className="ai-select-wrap">
          <select
            className="ai-select model-select"
            value={selectedModel}
            onChange={(e) => onSelectModel(e.target.value)}
            aria-label="Select AI Model"
          >
            {availableModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.category ? `· ${m.category}` : ""}
              </option>
            ))}
          </select>
          <ChevronDown size={11} className="ai-select-arrow" />
        </div>

        <span
          className={`ai-config-badge ${currentProvider?.isConfigured ? "ready" : "unconfigured"}`}
          title={
            currentProvider?.isConfigured
              ? `${currentProvider.displayName} API key is verified on the backend.`
              : `${currentProvider?.displayName} requires ${currentProvider?.id.toUpperCase()}_API_KEY in backend .env`
          }
        >
          {currentProvider?.isConfigured ? "● Ready" : "○ Not Configured"}
        </span>
      </div>
    );
  }

  // Full settings view
  return (
    <div className="ai-settings-content">
      <div className="ai-settings-section">
        <label className="ai-settings-label">Select AI Provider</label>
        <p className="ai-settings-desc">
          Choose which AI engine powers your Prepzo Copilot responses.
        </p>

        <div className="ai-provider-cards">
          {providers.map((p) => {
            const isSelected = p.id === selectedProvider;
            return (
              <div
                key={p.id}
                className={`ai-provider-card ${isSelected ? "selected" : ""} ${
                  p.isConfigured ? "configured" : "unconfigured"
                }`}
                onClick={() => onSelectProvider(p.id)}
                role="button"
                tabIndex={0}
              >
                <div className="ai-provider-card-head">
                  <div className="ai-provider-name-wrap">
                    <span className="ai-provider-name">{p.displayName}</span>
                    <span
                      className={`ai-status-pill ${p.isConfigured ? "ready" : "missing"}`}
                    >
                      {p.isConfigured ? "● Configured" : "○ Key Missing"}
                    </span>
                  </div>
                  {isSelected && <Check size={14} className="ai-check-icon" />}
                </div>

                <p className="ai-provider-desc">{p.description}</p>

                {!p.isConfigured && (
                  <div className="ai-key-hint">
                    <AlertCircle size={11} />
                    <span>Requires <code>{p.id.toUpperCase()}_API_KEY</code> in backend <code>.env</code></span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="ai-settings-section">
        <label className="ai-settings-label">
          Compatible Models for {currentProvider?.displayName}
        </label>
        <p className="ai-settings-desc">
          Only validated, supported models for the active provider are displayed.
        </p>

        <div className="ai-model-list">
          {availableModels.map((m) => {
            const isSelected = m.id === selectedModel;
            return (
              <div
                key={m.id}
                className={`ai-model-card ${isSelected ? "selected" : ""}`}
                onClick={() => onSelectModel(m.id)}
                role="button"
                tabIndex={0}
              >
                <div className="ai-model-head">
                  <span className="ai-model-title">{m.name}</span>
                  {m.category && (
                    <span className="ai-model-category">{m.category}</span>
                  )}
                  {isSelected && <Check size={13} className="ai-check-icon" />}
                </div>
                <p className="ai-model-card-desc">{m.description}</p>
                <span className="ai-model-id-tag">ID: {m.id}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="ai-security-callout">
        <Sparkles size={13} />
        <div>
          <strong>Backend-Secured Credentials:</strong>
          <span> All provider API keys remain strictly on the Prepzo server and are never sent to the browser or client storage.</span>
        </div>
      </div>
    </div>
  );
}
