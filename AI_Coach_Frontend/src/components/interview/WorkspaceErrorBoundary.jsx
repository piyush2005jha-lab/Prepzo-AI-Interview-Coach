import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

/**
 * WorkspaceErrorBoundary
 * Scoped React Error Boundary that prevents component crashes from unmounting
 * the entire interview workspace. If a child component throws an unhandled error,
 * this boundary catches it and renders a localized recovery card while preserving
 * all parent state (interview header, session timer, Monaco editor, candidate code).
 */
export default class WorkspaceErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("[WorkspaceErrorBoundary] Caught render error:", error, errorInfo);
    if (typeof this.props.onError === "function") {
      this.props.onError(error, errorInfo);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    if (typeof this.props.onReset === "function") {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      const isDrawer = this.props.scope === "drawer";

      return (
        <div
          className={`dsa-error-boundary-card ${isDrawer ? "drawer-boundary" : "full-boundary"}`}
          style={{
            padding: isDrawer ? "16px 20px" : "32px",
            background: "#16181d",
            border: "1px solid rgba(248, 81, 73, 0.4)",
            borderRadius: "8px",
            margin: isDrawer ? "12px" : "20px auto",
            maxWidth: isDrawer ? "100%" : "680px",
            color: "#e6edf3",
            fontFamily: "inherit",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              marginBottom: "10px",
              color: "#f85149",
              fontWeight: "700",
              fontSize: "0.95rem",
            }}
          >
            <AlertTriangle size={18} />
            <span>
              {isDrawer ? "Console Display Notice" : "Workspace Display Notice"}
            </span>
          </div>

          <p style={{ margin: "0 0 12px 0", fontSize: "0.86rem", color: "#8b949e", lineHeight: 1.5 }}>
            {isDrawer
              ? "A display anomaly occurred while rendering the console panel. Your candidate code, problem statement, and interview session remain safe and preserved."
              : "An unexpected rendering anomaly occurred in the coding workspace. Your code and session timer remain intact."}
          </p>

          {this.state.error?.message && (
            <pre
              style={{
                background: "#0d1117",
                border: "1px solid #30363d",
                color: "#ff7b72",
                padding: "10px 12px",
                borderRadius: "6px",
                fontSize: "0.8rem",
                fontFamily: "'JetBrains Mono', Consolas, monospace",
                overflowX: "auto",
                marginBottom: "14px",
                whiteSpace: "pre-wrap",
              }}
            >
              {this.state.error.message}
            </pre>
          )}

          <button
            type="button"
            onClick={this.handleReset}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              background: "#21262d",
              border: "1px solid var(--dsa-border, #30363d)",
              color: "var(--dsa-gold, #C89B3C)",
              padding: "6px 14px",
              borderRadius: "6px",
              fontSize: "0.82rem",
              fontWeight: "600",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "#30363d";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "#21262d";
            }}
          >
            <RotateCcw size={13} />
            <span>{isDrawer ? "Reset Console View" : "Reload Workspace View"}</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
