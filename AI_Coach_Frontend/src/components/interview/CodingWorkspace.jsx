import { useState, useEffect, useRef, useCallback } from "react";
import Editor from "@monaco-editor/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Play,
  Send,
  RotateCcw,
  CheckCircle,
  XCircle,
  Clock,
  Code2,
  Terminal,
  Cpu,
  Sparkles,
  AlertTriangle,
  AlertCircle,
  WifiOff,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Check,
  X,
  ShieldCheck,
  FileCode,
  Copy,
  Layers,
  HelpCircle,
} from "lucide-react";
import WorkspaceErrorBoundary from "./WorkspaceErrorBoundary";
import { apiRequest } from "../../services/api";
import "../../styles/interview/codingWorkspace.css";

const SUPPORTED_LANGUAGES = [
  { id: "python", label: "Python 3", monacoId: "python", disabled: false },
  { id: "javascript", label: "JavaScript (Node.js)", monacoId: "javascript", disabled: false },
  { id: "java", label: "Java", monacoId: "java", disabled: false },
  { id: "cpp", label: "C++ (Unavailable — Linux Sandbox Required)", monacoId: "cpp", disabled: true },
];

/**
 * Formats problem statement markdown cleanly.
 * Strips duplicate unparsed headers (Example 1, Constraints) when they appear raw at the end,
 * restores full bullet steps for algorithmic definitions (like Happy Number),
 * and ensures markdown paragraphs have double-newlines so ReactMarkdown does not squash them.
 */
function formatProblemDescription(desc, title = "") {
  if (!desc) return "No description available.";

  let cleaned = desc;

  // 1. Remove raw trailing example/constraint headers if they lack content
  cleaned = cleaned.replace(/(?:\r?\n)+(?:Example\s*\d*:|Constraints:|Input:|Output:)+[\s\S]*$/i, (match) => {
    if (!match.includes("1 <=") && !match.includes("Output: ") && !match.includes("Input: ")) {
      return "";
    }
    return match.replace(/(?:Example\s*\d*:?\s*|Constraints:?\s*)+$/gi, "").trim();
  });

  // 2. Expand truncated process steps for Happy Number
  if (
    (title?.toLowerCase().includes("happy number") || cleaned.includes("A happy number is a number defined by the following process")) &&
    !cleaned.includes("sum of the squares")
  ) {
    cleaned = cleaned.replace(
      /A happy number is a number defined by the following process:[\s\S]*?(Return true if n is a happy number)/i,
      `A **happy number** is a number defined by the following process:\n\n- Starting with any positive integer, replace the number by the sum of the squares of its digits.\n- Repeat the process until the number equals 1 (where it will stay), or it loops endlessly in a cycle which does not include 1.\n- Those numbers for which this process ends in 1 are happy.\n\n$1`
    );
  }

  // 3. Ensure double newlines between single newline paragraphs
  const rawParagraphs = cleaned.split(/\r?\n\r?\n/);
  const formatted = rawParagraphs.map((p) => {
    if (!p.includes("- ") && !p.includes("* ") && !p.includes("1. ") && !p.startsWith("#")) {
      return p.split(/\r?\n/).filter(Boolean).join("\n\n");
    }
    return p;
  });

  return formatted.join("\n\n");
}

export default function CodingWorkspace({
  session,
  question,
  onFinalized,
}) {
  const sessionId = session?.id || session?.sessionId || session?._id;
  const token = localStorage.getItem("token");

  // ---------------------------------------------------------------------------
  // Workspace Layout & Resizing State
  // ---------------------------------------------------------------------------
  const workspaceRef = useRef(null);
  const rightPanelRef = useRef(null);

  // Horizontal Problem Panel width (percentage 25% - 65%)
  const [problemWidthPct, setProblemWidthPct] = useState(42);
  const [isProblemCollapsed, setIsProblemCollapsed] = useState(false);
  const [isDraggingH, setIsDraggingH] = useState(false);

  // Vertical Output Drawer height (pixels 140px - 550px)
  const [outputHeightPx, setOutputHeightPx] = useState(280);
  const [isOutputCollapsed, setIsOutputCollapsed] = useState(false);
  const [isOutputHidden, setIsOutputHidden] = useState(false);
  const [isOutputMaximized, setIsOutputMaximized] = useState(false);
  const [isDraggingV, setIsDraggingV] = useState(false);

  // Responsive Mobile View Switcher: "problem" | "editor" | "output"
  const [mobileTab, setMobileTab] = useState("editor");

  // Confirmation Modals
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // ---------------------------------------------------------------------------
  // Language & Code State
  // ---------------------------------------------------------------------------
  const [selectedLanguage, setSelectedLanguage] = useState("python");
  const [codePerLanguage, setCodePerLanguage] = useState(() => {
    // Check localStorage cache for session recovery
    if (sessionId) {
      const saved = localStorage.getItem(`prepzo_code_${sessionId}`);
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          // ignore
        }
      }
    }
    return {
      python: question?.starterCode?.python || "# Write your Python solution here\nclass Solution:\n    pass\n",
      javascript: question?.starterCode?.javascript || "// Write your JavaScript solution here\nvar solution = function() {\n    \n};\n",
      java: question?.starterCode?.java || "// Write your Java solution here\nclass Solution {\n    \n}\n",
      cpp: question?.starterCode?.cpp || "// Write your C++ solution here\nclass Solution {\npublic:\n    \n};\n",
    };
  });

  const currentCode = codePerLanguage[selectedLanguage] || "";

  // ---------------------------------------------------------------------------
  // Output Drawer State
  // ---------------------------------------------------------------------------
  const [activeTab, setActiveTab] = useState("testcases"); // "testcases" | "runOutput" | "submission"
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [evaluationJob, setEvaluationJob] = useState(null);
  const [submissionError, setSubmissionError] = useState(null);
  const [runResult, setRunResult] = useState(null);

  // Real-time disclosed editor integrity telemetry (Monaco onDidPaste / onDidChangeModelContent + tab switches)
  const telemetryRef = useRef({
    startedAt: Date.now(),
    pasteEvents: 0,
    pastedChars: 0,
    manualTypedChars: 0,
    deletedChars: 0,
    largeInsertions: 0,
    tabSwitches: 0,
    lastPasteAt: 0,
    codeTimeline: [],
  });
  const editorDisposablesRef = useRef([]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        telemetryRef.current.tabSwitches += 1;
        if (telemetryRef.current.codeTimeline.length < 60) {
          telemetryRef.current.codeTimeline.push({
            ts: Date.now(),
            eventType: "tab_switch",
            deltaChars: 0,
          });
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      editorDisposablesRef.current.forEach((d) => d?.dispose?.());
      editorDisposablesRef.current = [];
    };
  }, []);

  const handleEditorDidMount = (editor) => {
    editorDisposablesRef.current.forEach((d) => d?.dispose?.());
    editorDisposablesRef.current = [];

    const pasteSub = editor.onDidPaste((e) => {
      const model = editor.getModel();
      const pastedText = model && e?.range ? model.getValueInRange(e.range) : "";
      const pastedLen = pastedText.length;
      const t = telemetryRef.current;
      t.pasteEvents += 1;
      t.pastedChars += pastedLen;
      t.lastPasteAt = Date.now();
      if (pastedLen >= 40) {
        t.largeInsertions += 1;
      }
      if (t.codeTimeline.length < 60) {
        t.codeTimeline.push({
          ts: t.lastPasteAt,
          eventType: "paste",
          deltaChars: pastedLen,
          totalChars: model ? model.getValue().length : 0,
        });
      }
    });

    const changeSub = editor.onDidChangeModelContent((e) => {
      if (e.isFlush) return; // Ignore initial starter-template hydration
      const now = Date.now();
      const t = telemetryRef.current;
      const isRightAfterPaste = now - t.lastPasteAt < 120;
      let added = 0;
      let removed = 0;
      for (const change of e.changes || []) {
        added += (change.text || "").length;
        removed += change.rangeLength || 0;
      }
      if (removed > 0) {
        t.deletedChars += removed;
      }
      if (!isRightAfterPaste && added > 0) {
        if (added >= 40) {
          // Large single-event insertion (e.g. drag-drop or paste fallback)
          t.largeInsertions += 1;
          t.pastedChars += added;
          t.pasteEvents += 1;
          if (t.codeTimeline.length < 60) {
            t.codeTimeline.push({
              ts: now,
              eventType: "large_insertion",
              deltaChars: added,
            });
          }
        } else {
          t.manualTypedChars += added;
          if (t.codeTimeline.length < 60 && (t.codeTimeline.length === 0 || now - t.codeTimeline[t.codeTimeline.length - 1].ts > 3000)) {
            t.codeTimeline.push({
              ts: now,
              eventType: "manual_edit",
              deltaChars: added,
            });
          }
        }
      }
    });

    editorDisposablesRef.current = [pasteSub, changeSub];
  };

  const buildIntegrityTelemetryPayload = () => {
    const t = telemetryRef.current;
    const starterLen = (question?.starterCode?.[selectedLanguage] || "").trim().length;
    const finalLen = currentCode.trim().length;
    const nonStarterLen = Math.max(1, finalLen - (currentCode.includes((question?.starterCode?.[selectedLanguage] || "").trim()) ? starterLen : 0));
    const retainedPastePct =
      finalLen === 0
        ? 0
        : Math.min(100, Math.round((Math.min(t.pastedChars, nonStarterLen) / nonStarterLen) * 100));

    return {
      consentGiven: true,
      pasteEvents: t.pasteEvents,
      pastedChars: t.pastedChars,
      manualTypedChars: t.manualTypedChars,
      deletedChars: t.deletedChars,
      starterTemplateChars: starterLen,
      finalCodeChars: finalLen,
      pastePercentage: retainedPastePct,
      unusualInsertions: t.largeInsertions,
      largeInsertions: t.largeInsertions,
      tabSwitches: t.tabSwitches,
      answerDurationSec: Math.max(1, Math.round((Date.now() - t.startedAt) / 1000)),
      codeHistorySnapshots: t.codeTimeline.length,
      codeTimeline: t.codeTimeline.slice(-40),
    };
  };
  const [runError, setRunError] = useState(null);
  const [submissionResult, setSubmissionResult] = useState(() => {
    const fb = question?.codingSubmission?.aiFeedback || null;
    if (fb && !fb.originality && (question?.codingSubmission?.originality || question?.originality)) {
      return {
        ...fb,
        originality: question?.codingSubmission?.originality || question?.originality,
      };
    }
    return fb;
  });
  const [selectedTestCaseIdx, setSelectedTestCaseIdx] = useState(0);
  const [copiedInput, setCopiedInput] = useState(false);

  // Sync starter codes when question changes
  useEffect(() => {
    if (question?.starterCode) {
      setCodePerLanguage((prev) => ({
        python: prev.python || question.starterCode.python || "",
        javascript: prev.javascript || question.starterCode.javascript || "",
        java: prev.java || question.starterCode.java || "",
        cpp: prev.cpp || question.starterCode.cpp || "",
      }));
    }
  }, [question]);

  // Persist edits to localStorage per session
  useEffect(() => {
    if (sessionId) {
      try {
        localStorage.setItem(`prepzo_code_${sessionId}`, JSON.stringify(codePerLanguage));
      } catch (e) {
        // ignore
      }
    }
  }, [codePerLanguage, sessionId]);

  // ---------------------------------------------------------------------------
  // Horizontal Resizer (Problem Panel <-> Editor)
  // ---------------------------------------------------------------------------
  const startResizingH = useCallback((e) => {
    e.preventDefault();
    setIsDraggingH(true);
  }, []);

  useEffect(() => {
    if (!isDraggingH) return;

    const handleMouseMove = (e) => {
      if (!workspaceRef.current) return;
      const rect = workspaceRef.current.getBoundingClientRect();
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      // Clamp between 25% and 65%
      const clamped = Math.max(25, Math.min(65, rawPct));
      setProblemWidthPct(clamped);
      setIsProblemCollapsed(false);
    };

    const handleMouseUp = () => {
      setIsDraggingH(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDraggingH]);

  // ---------------------------------------------------------------------------
  // Vertical Resizer (Editor <-> Output Drawer)
  // ---------------------------------------------------------------------------
  const startResizingV = useCallback((e) => {
    e.preventDefault();
    setIsDraggingV(true);
  }, []);

  useEffect(() => {
    if (!isDraggingV) return;

    const handleMouseMove = (e) => {
      if (!rightPanelRef.current) return;
      const rect = rightPanelRef.current.getBoundingClientRect();
      const rawHeight = rect.bottom - e.clientY;
      // Clamp between 140px and 70% of panel height
      const maxHeight = rect.height * 0.72;
      const clamped = Math.max(140, Math.min(maxHeight, rawHeight));
      setOutputHeightPx(clamped);
      setIsOutputCollapsed(false);
      setIsOutputHidden(false);
      setIsOutputMaximized(false);
    };

    const handleMouseUp = () => {
      setIsDraggingV(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDraggingV]);

  // Handle editor code change
  const handleCodeChange = (newVal) => {
    setCodePerLanguage((prev) => ({
      ...prev,
      [selectedLanguage]: newVal || "",
    }));
  };

  // Switch programming language
  const handleLanguageChange = (e) => {
    const nextLang = e.target.value;
    setSelectedLanguage(nextLang);
  };

  // Reset code to starter template
  const handleConfirmReset = () => {
    const original = question?.starterCode?.[selectedLanguage] || "";
    setCodePerLanguage((prev) => ({
      ...prev,
      [selectedLanguage]: original,
    }));
    setShowResetConfirm(false);
  };

  // Configure Monaco Theme
  const handleEditorWillMount = (monaco) => {
    monaco.editor.defineTheme("prepzoDark", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "comment", foreground: "6e7681", fontStyle: "italic" },
        { token: "keyword", foreground: "C89B3C", fontStyle: "bold" },
        { token: "string", foreground: "7ee787" },
        { token: "number", foreground: "79c0ff" },
        { token: "type", foreground: "ffa657" },
        { token: "delimiter", foreground: "8b949e" },
      ],
      colors: {
        "editor.background": "#14161a",
        "editor.foreground": "#e6edf3",
        "editorLineNumber.foreground": "#484f58",
        "editorLineNumber.activeForeground": "#C89B3C",
        "editor.selectionBackground": "rgba(200, 155, 60, 0.25)",
        "editor.lineHighlightBackground": "#181b22",
        "editorCursor.foreground": "#C89B3C",
        "editorWhitespace.foreground": "#21262d",
        "editorIndentGuide.background": "#21262d",
        "editorIndentGuide.activeBackground": "#30363d",
      },
    });
  };

  // ---------------------------------------------------------------------------
  // Run Code (Public Test Cases Sandbox)
  // ---------------------------------------------------------------------------
  const handleRunCode = async () => {
    if (!sessionId || isRunning || isSubmitting) return;

    setIsRunning(true);
    setRunError(null);
    setActiveTab("runOutput");
    setIsOutputHidden(false);
    setIsOutputCollapsed(false);

    try {
      const res = await apiRequest(`/interviews/${sessionId}/run-code`, {
        method: "POST",
        token,
        body: {
          code: currentCode || "",
          language: selectedLanguage,
          questionIndex: 0,
        },
      });

      if (!res?.success && !res?.executionResult && !res?.result) {
        throw new Error(res?.message || "Execution failed");
      }

      const rawResult = res?.result || res?.executionResult || {};

      // Normalize rawResult to ensure valid structure and prevent any undefined crashes
      const normalizedResult = {
        success: Boolean(rawResult.success),
        compilationError: rawResult.compilationError || null,
        allPassed: Boolean(rawResult.allPassed),
        totalTestCases:
          typeof rawResult.totalTestCases === "number"
            ? rawResult.totalTestCases
            : Array.isArray(rawResult.results)
            ? rawResult.results.length
            : 0,
        passedTestCases:
          typeof rawResult.passedTestCases === "number"
            ? rawResult.passedTestCases
            : 0,
        failedTestCases:
          typeof rawResult.failedTestCases === "number"
            ? rawResult.failedTestCases
            : 0,
        isUnimplemented: Boolean(rawResult.isUnimplemented),
        executionStatus:
          rawResult.executionStatus ||
          (rawResult.compilationError
            ? "Compilation Error"
            : rawResult.allPassed
            ? "Accepted"
            : "Wrong Answer"),
        message: rawResult.message || null,
        results: Array.isArray(rawResult.results) ? rawResult.results : [],
      };

      setRunResult(normalizedResult);
      setSelectedTestCaseIdx(0);
    } catch (err) {
      console.error("[CodingWorkspace] Run code error:", err);
      const isNetwork =
        err?.status === 0 || (err?.message || "").includes("Cannot connect");
      const errMsg = err?.message || "Failed to execute code in sandbox";
      setRunError(errMsg);
      setRunResult({
        success: false,
        compilationError: errMsg,
        allPassed: false,
        totalTestCases: 0,
        passedTestCases: 0,
        failedTestCases: 0,
        isUnimplemented: false,
        isNetworkError: isNetwork,
        executionStatus: isNetwork ? "NETWORK_ERROR" : "ERROR",
        results: [],
      });
    } finally {
      setIsRunning(false);
    }
  };

  // ---------------------------------------------------------------------------
  const STAGE_LABELS = {
    SUBMISSION_RECEIVED: "Submission Received",
    QUEUED: "Queued for Evaluation Worker",
    VALIDATING: "Validating Submission",
    EXECUTING_TEST_CASES: "Executing Public & Hidden Test Cases",
    ANALYZING_PLAGIARISM: "Analyzing Originality & Integrity",
    GEMINI_EVALUATION: "Running Gemini AI Deep Evaluation",
    VALIDATING_AI_RESPONSE: "Validating Structured AI Response",
    CALCULATING_SCORES: "Calculating Final Rubric Scores",
    SAVING_REPORT: "Persisting Final Report",
    COMPLETED: "Evaluation Completed",
    FAILED: "Evaluation Failed",
  };

  const applyCompletedJobResult = (jobPayload) => {
    const res = jobPayload?.result || jobPayload;
    if (!res) return;
    const mergedEval = {
      ...(res.aiEvaluation || {}),
      executionResult: res.executionResult,
      executionTimeMs: res.executionResult?.executionTimeMs,
      originality: res.originality || res.aiEvaluation?.originality || null,
      integrityEvaluation: res.integrityEvaluation || null,
      reviewStatus: res.reviewStatus || res.aiEvaluation?.reviewStatus || "clear",
    };
    setSubmissionResult(mergedEval);
    setSubmissionError(null);
    setIsSubmitting(false);
    if (sessionId) {
      try {
        sessionStorage.removeItem(`prepzo_active_eval_${sessionId}`);
      } catch {}
    }
    if (typeof onFinalized === "function") {
      onFinalized(res.interview || res);
    }
  };

  // Reconnect to any active/failed/completed evaluation job after a page refresh
  useEffect(() => {
    if (!sessionId || !token) return;
    let cancelled = false;
    (async () => {
      try {
        const statusData = await apiRequest(`/interviews/${sessionId}/evaluation-status`, {
          method: "GET",
          token,
          timeoutMs: 15000,
        });
        if (cancelled || !statusData?.hasEvaluationJob) return;
        setEvaluationJob(statusData);
        if (statusData.status === "active") {
          setIsSubmitting(true);
          setActiveTab("submission");
          setIsOutputHidden(false);
          setIsOutputCollapsed(false);
        } else if (statusData.status === "failed") {
          setIsSubmitting(false);
          setActiveTab("submission");
          setSubmissionError(statusData.failure?.failureReason || "Evaluation failed. Please retry.");
        } else if (statusData.status === "completed" && statusData.result && !submissionResult) {
          applyCompletedJobResult(statusData);
        }
      } catch {
        // ignore reconnect probe error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, token]);

  // Poll active background evaluation job for real backend stages
  useEffect(() => {
    const evalId = evaluationJob?.evaluationId;
    if (!evalId || evaluationJob?.status !== "active" || !token) return;

    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const data = await apiRequest(`/interviews/evaluations/${evalId}`, {
          method: "GET",
          token,
          timeoutMs: 15000,
        });
        if (cancelled) return;
        setEvaluationJob(data);
        if (data.status === "completed") {
          clearInterval(timer);
          applyCompletedJobResult(data);
        } else if (data.status === "failed") {
          clearInterval(timer);
          setIsSubmitting(false);
          setSubmissionError(
            data.failure?.failureReason || "Evaluation pipeline failed. You can retry without losing your code."
          );
        }
      } catch {
        // transient poll error — keep polling next tick
      }
    }, 1200);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [evaluationJob?.evaluationId, evaluationJob?.status, token]);

  // Submit Solution (Async HTTP 202 Queue + Live Stage Polling)
  // ---------------------------------------------------------------------------
  const handleSubmitCode = async () => {
    if (!sessionId || isRunning || isSubmitting) return;

    setIsSubmitting(true);
    setSubmissionError(null);
    setActiveTab("submission");
    setIsOutputHidden(false);
    setIsOutputCollapsed(false);

    try {
      const res = await apiRequest(`/interviews/${sessionId}/submit-code`, {
        method: "POST",
        token,
        timeoutMs: 20000,
        body: {
          code: currentCode,
          sourceCode: currentCode,
          language: selectedLanguage,
          programmingLanguage: selectedLanguage,
          answerType: "CODE",
          questionIndex: 0,
          telemetry: buildIntegrityTelemetryPayload(),
        },
      });

      if (!res?.success) {
        throw new Error(res?.message || "Submission error");
      }

      if (res.status === "completed" && (res.aiEvaluation || res.result)) {
        applyCompletedJobResult(res);
        return;
      }

      // Async HTTP 202 Accepted — track evaluationId & poll real backend progress
      const jobState = {
        evaluationId: res.evaluationId,
        status: "active",
        stage: res.stage || "QUEUED",
        stageHistory: res.stageHistory || [],
        failure: null,
      };
      setEvaluationJob(jobState);
      try {
        sessionStorage.setItem(`prepzo_active_eval_${sessionId}`, res.evaluationId);
      } catch {}
    } catch (err) {
      setIsSubmitting(false);
      setSubmissionError(err.message || "Failed to enqueue submission.");
    }
  };

  const handleRetryEvaluation = async () => {
    const evalId = evaluationJob?.evaluationId;
    if (!evalId || !token || isSubmitting) return;
    setIsSubmitting(true);
    setSubmissionError(null);
    try {
      const res = await apiRequest(`/interviews/evaluations/${evalId}/retry`, {
        method: "POST",
        token,
        timeoutMs: 20000,
      });
      setEvaluationJob((prev) => ({
        ...(prev || {}),
        evaluationId: res.evaluationId || evalId,
        status: "active",
        stage: res.stage || "QUEUED",
        failure: null,
      }));
    } catch (err) {
      setIsSubmitting(false);
      setSubmissionError(err.message || "Retry request failed.");
    }
  };

  // Copy sample input helper
  const handleCopyInput = (text) => {
    navigator.clipboard?.writeText(text);
    setCopiedInput(true);
    setTimeout(() => setCopiedInput(false), 2000);
  };

  const publicTestCases = (question?.testCases || []).filter((tc) => !tc.isHidden);
  const activeTestCase = publicTestCases[selectedTestCaseIdx] || publicTestCases[0];

  const diffClass =
    question?.difficulty?.toLowerCase() === "easy"
      ? "iv-diff-easy"
      : question?.difficulty?.toLowerCase() === "hard"
      ? "iv-diff-hard"
      : "iv-diff-medium";

  const isCompleted = session?.status === "completed" || Boolean(submissionResult);

  // Compute actual height for output panel
  let drawerHeightStyle = "auto";
  if (isOutputHidden) {
    drawerHeightStyle = "0px";
  } else if (isOutputCollapsed) {
    drawerHeightStyle = "42px";
  } else if (isOutputMaximized) {
    drawerHeightStyle = "85%";
  } else {
    drawerHeightStyle = `${outputHeightPx}px`;
  }

  return (
    <div
      className={`dsa-workspace ${isDraggingH || isDraggingV ? "dsa-resizing" : ""}`}
      ref={workspaceRef}
    >
      {/* -------------------------------------------------------------------- */}
      {/* RESET CODE CONFIRMATION MODAL                                        */}
      {/* -------------------------------------------------------------------- */}
      {showResetConfirm && (
        <div
          className="dsa-modal-backdrop"
          onClick={() => setShowResetConfirm(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="dsa-modal-card"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") setShowResetConfirm(false);
            }}
          >
            <div className="dsa-modal-header">
              <div className="dsa-modal-title-wrap">
                <RotateCcw size={18} className="dsa-modal-warn-icon" />
                <h3>Reset {selectedLanguage.toUpperCase()} Code?</h3>
              </div>
              <button
                type="button"
                className="dsa-modal-close-btn"
                onClick={() => setShowResetConfirm(false)}
                title="Close"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="dsa-modal-body">
              <p>
                Are you sure you want to discard your current changes for{" "}
                <strong>{selectedLanguage.toUpperCase()}</strong> and restore the original starter template?
              </p>
            </div>
            <div className="dsa-modal-actions">
              <button
                type="button"
                className="dsa-btn-secondary"
                onClick={() => setShowResetConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="dsa-btn-danger"
                onClick={handleConfirmReset}
              >
                Reset Code
              </button>
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* MOBILE WORKSPACE SWITCHER (< 860px)                                  */}
      {/* -------------------------------------------------------------------- */}
      <div className="dsa-mobile-nav">
        <button
          type="button"
          className={`dsa-mobile-tab-btn ${mobileTab === "problem" ? "active" : ""}`}
          onClick={() => setMobileTab("problem")}
        >
          <FileCode size={14} /> Problem
        </button>
        <button
          type="button"
          className={`dsa-mobile-tab-btn ${mobileTab === "editor" ? "active" : ""}`}
          onClick={() => setMobileTab("editor")}
        >
          <Code2 size={14} /> Code Editor
        </button>
        <button
          type="button"
          className={`dsa-mobile-tab-btn ${mobileTab === "output" ? "active" : ""}`}
          onClick={() => {
            setMobileTab("output");
            setIsOutputHidden(false);
            setIsOutputCollapsed(false);
          }}
        >
          <Terminal size={14} /> Console & Results
        </button>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* LEFT PANEL: Problem Statement & Documentation                       */}
      {/* -------------------------------------------------------------------- */}
      {!isProblemCollapsed ? (
        <aside
          className={`dsa-left-panel ${mobileTab === "problem" ? "mobile-active" : ""}`}
          style={{ width: `${problemWidthPct}%` }}
        >
          {/* Problem Header */}
          <div className="dsa-problem-header">
            <div className="dsa-title-row">
              <div className="dsa-title-group">
                <span className="dsa-qid-badge">
                  {question?.externalId || question?.questionKey || "DSA-1"}
                </span>
                <h1 className="dsa-title">
                  {question?.questionText || "Two Sum"}
                </h1>
              </div>

              <div className="dsa-title-actions">
                <span className={`iv-diff-badge ${diffClass}`}>
                  {question?.difficulty || "Medium"}
                </span>
                <button
                  type="button"
                  className="dsa-panel-toggle-btn"
                  onClick={() => setIsProblemCollapsed(true)}
                  title="Collapse Problem Description"
                  aria-label="Collapse Problem Description"
                >
                  <ChevronLeft size={16} />
                </button>
              </div>
            </div>

            <div className="dsa-meta-row">
              <span className="dsa-tag dsa-cat-tag">
                {question?.category || "Data Structures & Algorithms"}
              </span>
              {question?.topic && (
                <span className="dsa-tag dsa-topic-tag">
                  {question.topic}
                </span>
              )}
              {Array.isArray(question?.tags) &&
                question.tags.slice(0, 3).map((tag, i) => (
                  <span key={i} className="dsa-tag dsa-subtopic-tag">
                    {tag}
                  </span>
                ))}
              {(question?.companies || ["Google", "Amazon", "Meta"]).slice(0, 3).map((comp, i) => (
                <span key={i} className="dsa-tag dsa-company-tag">
                  {comp}
                </span>
              ))}
            </div>
          </div>

          {/* Problem Body (Markdown) */}
          <div className="dsa-problem-content custom-scrollbar">
            {/* Main Description */}
            <div className="dsa-markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {formatProblemDescription(question?.description || question?.questionText, question?.title)}
              </ReactMarkdown>
            </div>

            {/* Input & Output Specifications */}
            {(question?.inputFormat || question?.outputFormat) && (
              <div className="dsa-io-format">
                {question.inputFormat && (
                  <div className="dsa-format-card">
                    <h4 className="dsa-subheading">Input Format</h4>
                    <p>{question.inputFormat}</p>
                  </div>
                )}
                {question.outputFormat && (
                  <div className="dsa-format-card">
                    <h4 className="dsa-subheading">Output Format</h4>
                    <p>{question.outputFormat}</p>
                  </div>
                )}
              </div>
            )}

            {/* Examples */}
            {Array.isArray(question?.examples) && question.examples.length > 0 && (
              <div className="dsa-examples-section">
                <h3 className="dsa-section-title">Examples</h3>
                {question.examples.map((ex, idx) => (
                  <div key={idx} className="dsa-example-card">
                    <div className="dsa-example-header">
                      <span className="dsa-example-label">
                        Example {ex.exampleNumber || idx + 1}
                      </span>
                      {ex.inputText && (
                        <button
                          type="button"
                          className="dsa-copy-btn"
                          onClick={() => handleCopyInput(ex.inputText)}
                          title="Copy input to clipboard"
                        >
                          {copiedInput ? <Check size={13} /> : <Copy size={13} />}
                          {copiedInput ? "Copied" : "Copy Input"}
                        </button>
                      )}
                    </div>
                    <div className="dsa-example-body">
                      {ex.inputText && (
                        <div className="dsa-io-line">
                          <strong className="dsa-io-label">Input:</strong>
                          <code className="dsa-io-code">{ex.inputText}</code>
                        </div>
                      )}
                      {ex.outputText && (
                        <div className="dsa-io-line">
                          <strong className="dsa-io-label">Output:</strong>
                          <code className="dsa-io-code">{ex.outputText}</code>
                        </div>
                      )}
                      {ex.explanation && (
                        <div className="dsa-io-line dsa-explanation">
                          <strong className="dsa-io-label">Explanation:</strong>
                          <span>{ex.explanation}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Constraints */}
            {Array.isArray(question?.constraints) && question.constraints.length > 0 && (
              <div className="dsa-constraints-section">
                <h3 className="dsa-section-title">Constraints</h3>
                <ul className="dsa-constraints-list">
                  {question.constraints.map((c, idx) => (
                    <li key={idx}>
                      <code>{c}</code>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>
      ) : (
        /* Collapsed Problem Strip */
        <aside
          className="dsa-problem-collapsed-bar"
          onClick={() => setIsProblemCollapsed(false)}
          title="Click to expand problem statement"
        >
          <button
            type="button"
            className="dsa-expand-tab-btn"
            onClick={() => setIsProblemCollapsed(false)}
            aria-label="Expand Problem Statement"
          >
            <ChevronRight size={14} />
            <span className="dsa-vertical-text">Problem Statement</span>
          </button>
        </aside>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* HORIZONTAL DRAG DIVIDER (Between Problem Panel & Editor)             */}
      {/* -------------------------------------------------------------------- */}
      {!isProblemCollapsed && (
        <div
          className={`dsa-h-divider ${isDraggingH ? "dragging" : ""}`}
          onMouseDown={startResizingH}
          onDoubleClick={() => setProblemWidthPct(42)}
          title="Drag to resize panels (Double click to reset to 42%)"
        >
          <div className="dsa-h-handle" />
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* RIGHT PANEL: Monaco Code Editor & Resizable Output Drawer            */}
      {/* -------------------------------------------------------------------- */}
      <section
        className={`dsa-right-panel ${
          mobileTab === "editor" || mobileTab === "output" ? "mobile-active" : ""
        }`}
        ref={rightPanelRef}
      >
        {/* Editor Toolbar */}
        <div className="dsa-editor-toolbar">
          <div className="dsa-toolbar-left">
            {/* Language Selector */}
            <div className="dsa-lang-selector-wrap" title="Select programming language">
              <Code2 size={15} className="dsa-lang-icon" />
              <select
                className="dsa-lang-select"
                value={selectedLanguage}
                onChange={handleLanguageChange}
                disabled={isRunning || isSubmitting || isCompleted}
                aria-label="Programming Language"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.id} value={lang.id} disabled={Boolean(lang.disabled)}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Reset Code Button */}
            <button
              type="button"
              className="dsa-tool-btn"
              onClick={() => setShowResetConfirm(true)}
              title="Reset code back to starter template"
              disabled={isRunning || isSubmitting || isCompleted}
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>

            {/* Console / Output Toggle Button */}
            <button
              type="button"
              className={`dsa-tool-btn ${!isOutputHidden ? "active" : ""}`}
              onClick={() => {
                if (isOutputHidden) {
                  setIsOutputHidden(false);
                  setIsOutputCollapsed(false);
                } else {
                  setIsOutputHidden(true);
                }
              }}
              title={isOutputHidden ? "Open Console & Test Results" : "Hide Console"}
            >
              <Terminal size={13} />
              <span>Console</span>
              {runResult && (
                <span
                  className={`dsa-mini-dot ${
                    runResult.allPassed ? "dot-pass" : "dot-fail"
                  }`}
                />
              )}
            </button>
          </div>

          <div className="dsa-toolbar-right">
            {/* Run Code Button */}
            <button
              type="button"
              className="dsa-run-btn"
              onClick={handleRunCode}
              disabled={isRunning || isSubmitting || isCompleted}
              title="Execute code against sample public test cases"
            >
              <Play size={14} className={isRunning ? "spin" : ""} />
              <span>{isRunning ? "Executing Sandbox..." : "Run Code"}</span>
            </button>

            {/* Submit Solution Button */}
            <button
              type="button"
              className="dsa-submit-btn"
              onClick={handleSubmitCode}
              disabled={isRunning || isSubmitting || isCompleted}
              title="Submit solution for full test suite validation & AI evaluation"
            >
              <Send size={14} className={isSubmitting ? "spin" : ""} />
              <span>
                {isSubmitting
                  ? "Evaluating..."
                  : isCompleted
                  ? "Completed"
                  : "Submit Solution"}
              </span>
            </button>
          </div>
        </div>

        {/* Monaco Editor Container */}
        <div className="dsa-monaco-container">
          <Editor
            height="100%"
            language={
              SUPPORTED_LANGUAGES.find((l) => l.id === selectedLanguage)?.monacoId || "python"
            }
            theme="prepzoDark"
            value={currentCode}
            onChange={handleCodeChange}
            beforeMount={handleEditorWillMount}
            onMount={handleEditorDidMount}
            options={{
              fontSize: 14,
              fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace",
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              lineNumbers: "on",
              automaticLayout: true,
              tabSize: selectedLanguage === "python" ? 4 : 2,
              insertSpaces: true,
              renderLineHighlight: "all",
              readOnly: isCompleted,
              padding: { top: 12, bottom: 12 },
              contextmenu: true,
              cursorBlinking: "smooth",
              formatOnPaste: true,
              bracketPairColorization: { enabled: true },
            }}
          />
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* VERTICAL DRAG DIVIDER (Between Editor & Output Drawer)              */}
        {/* ------------------------------------------------------------------ */}
        {!isOutputHidden && !isOutputCollapsed && !isOutputMaximized && (
          <div
            className={`dsa-v-divider ${isDraggingV ? "dragging" : ""}`}
            onMouseDown={startResizingV}
            onDoubleClick={() => setOutputHeightPx(280)}
            title="Drag to resize output console (Double click to reset height)"
          >
            <div className="dsa-v-handle" />
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* BOTTOM DRAWER: Test Cases & Execution Results                      */}
        {/* ------------------------------------------------------------------ */}
        {!isOutputHidden && (
          <div
            className={`dsa-drawer ${isOutputMaximized ? "maximized" : ""} ${
              isOutputCollapsed ? "collapsed" : ""
            }`}
            style={{ height: drawerHeightStyle }}
          >
            {/* Drawer Tab Bar */}
            <div className="dsa-drawer-tabs">
              <div className="dsa-drawer-tabs-left">
                <button
                  type="button"
                  className={`dsa-tab-btn ${activeTab === "testcases" ? "active" : ""}`}
                  onClick={() => {
                    setActiveTab("testcases");
                    if (isOutputCollapsed) setIsOutputCollapsed(false);
                  }}
                  title="View sample test cases"
                >
                  <Terminal size={14} />
                  <span>Test Cases ({publicTestCases.length})</span>
                </button>

                <button
                  type="button"
                  className={`dsa-tab-btn ${activeTab === "runOutput" ? "active" : ""}`}
                  onClick={() => {
                    setActiveTab("runOutput");
                    if (isOutputCollapsed) setIsOutputCollapsed(false);
                  }}
                  title="View execution stdout and errors"
                >
                  <Cpu size={14} />
                  <span>Run Output</span>
                  {runResult && (
                    <span
                      className={`dsa-tab-badge ${
                        runResult.isUnimplemented
                          ? "badge-warn"
                          : runResult.compilationError
                          ? "badge-fail"
                          : runResult.allPassed
                          ? "badge-pass"
                          : "badge-fail"
                      }`}
                    >
                      {runResult.isUnimplemented
                        ? "UNIMPLEMENTED"
                        : runResult.compilationError
                        ? "ERROR"
                        : runResult.allPassed
                        ? "PASSED"
                        : "FAILED"}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  className={`dsa-tab-btn ${activeTab === "submission" ? "active" : ""}`}
                  onClick={() => {
                    setActiveTab("submission");
                    if (isOutputCollapsed) setIsOutputCollapsed(false);
                  }}
                  title="View submission scores and AI feedback"
                >
                  <Sparkles size={14} />
                  <span>Submission & Evaluation</span>
                  {submissionResult && (
                    <span
                      className={`dsa-tab-badge ${
                        submissionResult.overallScore === 0 ? "badge-fail" : "badge-gold"
                      }`}
                    >
                      {submissionResult.overallScore}/100
                    </span>
                  )}
                </button>
              </div>

              {/* Panel Control Buttons */}
              <div className="dsa-drawer-controls">
                {/* Maximize / Restore Toggle */}
                <button
                  type="button"
                  className="dsa-panel-ctrl-btn"
                  onClick={() => {
                    setIsOutputMaximized(!isOutputMaximized);
                    if (isOutputCollapsed) setIsOutputCollapsed(false);
                  }}
                  title={isOutputMaximized ? "Restore panel size" : "Maximize panel"}
                  aria-label={isOutputMaximized ? "Restore panel size" : "Maximize panel"}
                >
                  {isOutputMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                </button>

                {/* Minimize / Expand Toggle */}
                <button
                  type="button"
                  className="dsa-panel-ctrl-btn"
                  onClick={() => {
                    setIsOutputCollapsed(!isOutputCollapsed);
                    if (isOutputMaximized) setIsOutputMaximized(false);
                  }}
                  title={isOutputCollapsed ? "Expand panel" : "Minimize to tab bar"}
                  aria-label={isOutputCollapsed ? "Expand panel" : "Minimize to tab bar"}
                >
                  {isOutputCollapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>

                {/* Close Panel Button */}
                <button
                  type="button"
                  className="dsa-panel-ctrl-btn dsa-close-btn"
                  onClick={() => setIsOutputHidden(true)}
                  title="Close console panel (can be restored from toolbar)"
                  aria-label="Close console panel"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Drawer Body (Hidden when collapsed) */}
            {!isOutputCollapsed && (
              <div className="dsa-drawer-body custom-scrollbar">
                <WorkspaceErrorBoundary
                  scope="drawer"
                  onReset={() => {
                    setRunResult(null);
                    setRunError(null);
                  }}
                >
                  {/* ---------------------------------------------------------- */}
                  {/* TAB 1: Test Cases Drawer                                   */}
                  {/* ---------------------------------------------------------- */}
                  {activeTab === "testcases" && (
                    <div className="dsa-tc-view">
                      <div className="dsa-tc-pills">
                        {publicTestCases.map((tc, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className={`dsa-tc-pill ${
                              selectedTestCaseIdx === idx ? "active" : ""
                            }`}
                            onClick={() => setSelectedTestCaseIdx(idx)}
                          >
                            Case {idx + 1}
                          </button>
                        ))}
                      </div>

                      {activeTestCase && (
                        <div className="dsa-tc-detail">
                          <div className="dsa-tc-field">
                            <span className="dsa-field-title">Input:</span>
                            <pre className="dsa-pre">{activeTestCase.input}</pre>
                          </div>
                          <div className="dsa-tc-field">
                            <span className="dsa-field-title">Expected Output:</span>
                            <pre className="dsa-pre">{activeTestCase.expectedOutput}</pre>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ---------------------------------------------------------- */}
                  {/* TAB 2: Run Output Drawer                                   */}
                  {/* ---------------------------------------------------------- */}
                  {activeTab === "runOutput" && (
                    <div className="dsa-output-view">
                      {isRunning ? (
                        <div className="dsa-empty-state">
                          <Cpu size={32} className="spin" style={{ color: "#C89B3C" }} />
                          <h4>Executing in Sandbox...</h4>
                          <p>
                            Running your solution against sample test cases in an isolated subprocess...
                          </p>
                        </div>
                      ) : !runResult ? (
                        <div className="dsa-empty-state">
                          <Terminal size={32} />
                          <h4>Ready to Execute</h4>
                          <p>
                            Click <strong>"Run Code"</strong> above to execute your solution against
                            sample test cases in the sandbox.
                          </p>
                        </div>
                      ) : runResult.isUnimplemented || runResult.executionStatus === "EMPTY_OR_UNIMPLEMENTED" ? (
                        <div className="dsa-unimplemented-err">
                          <div className="dsa-err-header warn-header">
                            <AlertCircle size={18} />
                            <span>Unimplemented Solution Detected</span>
                          </div>
                          <p className="dsa-unimplemented-msg">
                            No solution implementation detected. Please write and submit your solution.
                          </p>
                          <div className="dsa-tc-detail" style={{ marginTop: "10px" }}>
                            <div className="dsa-tc-field">
                              <span className="dsa-field-title">Status:</span>
                              <pre className="dsa-pre pre-fail">EMPTY_OR_UNIMPLEMENTED</pre>
                            </div>
                            <div className="dsa-tc-field">
                              <span className="dsa-field-title">Diagnostic Note:</span>
                              <pre className="dsa-pre">The submitted code matches the default starter template. A class or function signature alone does not constitute an algorithmic solution.</pre>
                            </div>
                          </div>
                        </div>
                      ) : runResult.executionStatus === "NOT_EXECUTABLE" ? (
                        <div className="dsa-compilation-err">
                          <div className="dsa-err-header warn-header">
                            <AlertTriangle size={16} />
                            <span>Language Toolchain Notice</span>
                          </div>
                          <pre className="dsa-err-pre">{runResult.compilationError}</pre>
                        </div>
                      ) : runResult.executionStatus === "NETWORK_ERROR" || runResult.isNetworkError ? (
                        <div className="dsa-compilation-err">
                          <div className="dsa-err-header warn-header">
                            <WifiOff size={16} />
                            <span>Network Communication Error</span>
                          </div>
                          <p style={{ margin: "0 0 10px 0", fontSize: "0.85rem", color: "#e6edf3" }}>
                            {runResult.compilationError || "Unable to reach the Prepzo execution server. Please ensure the backend is running."}
                          </p>
                          <button
                            type="button"
                            className="dsa-btn-secondary"
                            onClick={handleRunCode}
                            style={{ padding: "4px 12px", fontSize: "0.8rem", width: "auto" }}
                          >
                            Retry Execution
                          </button>
                        </div>
                      ) : runResult.compilationError ? (
                        <div className="dsa-compilation-err">
                          <div className="dsa-err-header">
                            <AlertTriangle size={16} />
                            <span>Compilation Error</span>
                          </div>
                          <pre className="dsa-err-pre">{runResult.compilationError}</pre>
                        </div>
                      ) : (
                        <div>
                          {/* Summary Bar */}
                          <div className="dsa-exec-summary">
                            {(() => {
                              const hasRuntimeErr = (runResult.results || []).some(
                                (r) => r.error && r.error !== "Wrong Answer"
                              );
                              const hasTimeout = (runResult.results || []).some(
                                (r) =>
                                  (r.error || "").toLowerCase().includes("timeout") ||
                                  (r.error || "").toLowerCase().includes("time limit")
                              );
                              if (runResult.allPassed) {
                                return (
                                  <span className="dsa-status-tag tag-accepted">
                                    <CheckCircle size={15} /> All Sample Cases Passed
                                  </span>
                                );
                              }
                              if (hasTimeout) {
                                return (
                                  <span className="dsa-status-tag tag-timeout">
                                    <Clock size={15} /> Time Limit Exceeded
                                  </span>
                                );
                              }
                              if (hasRuntimeErr) {
                                return (
                                  <span className="dsa-status-tag tag-failed">
                                    <AlertTriangle size={15} /> Runtime Error
                                  </span>
                                );
                              }
                              return (
                                <span className="dsa-status-tag tag-failed">
                                  <XCircle size={15} /> Sample Cases Failed
                                </span>
                              );
                            })()}

                            <div className="dsa-exec-stats-group">
                              <span className="dsa-stat">
                                Passed:{" "}
                                <strong>
                                  {runResult.passedTestCases} / {runResult.totalTestCases}
                                </strong>
                              </span>
                              <span className="dsa-stat">
                                <Clock size={12} /> Total Runtime:{" "}
                                <strong>
                                  {runResult.results?.reduce(
                                    (acc, r) => acc + (r.runtimeMs || 0),
                                    0
                                  ) || 0}{" "}
                                  ms
                                </strong>
                              </span>
                            </div>
                          </div>

                          {/* Test Case Selectors */}
                          {Array.isArray(runResult.results) && runResult.results.length > 0 && (
                            <div className="dsa-tc-pills">
                              {runResult.results.map((res, idx) => (
                                <button
                                  key={idx}
                                  type="button"
                                  className={`dsa-tc-pill ${
                                    res.passed ? "pill-pass" : "pill-fail"
                                  } ${selectedTestCaseIdx === idx ? "active" : ""}`}
                                  onClick={() => setSelectedTestCaseIdx(idx)}
                                >
                                  Case {idx + 1} {res.passed ? "✓" : "✗"}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Selected Test Case Inspection */}
                          {Array.isArray(runResult.results) && runResult.results[selectedTestCaseIdx] && (
                            <div className="dsa-tc-detail">
                              <div className="dsa-tc-field">
                                <span className="dsa-field-title">Input:</span>
                                <pre className="dsa-pre">
                                  {runResult.results[selectedTestCaseIdx].input ?? "No input"}
                                </pre>
                              </div>
                              <div className="dsa-tc-field">
                                <span className="dsa-field-title">Expected:</span>
                                <pre className="dsa-pre">
                                  {runResult.results[selectedTestCaseIdx].expectedOutput ?? "No expected output"}
                                </pre>
                              </div>
                              <div className="dsa-tc-field">
                                <span className="dsa-field-title">Actual Output:</span>
                                <pre
                                  className={`dsa-pre ${
                                    runResult.results[selectedTestCaseIdx].passed
                                      ? "pre-pass"
                                      : "pre-fail"
                                  }`}
                                >
                                  {runResult.results[selectedTestCaseIdx].actualOutput ?? "null"}
                                </pre>
                              </div>
                              {runResult.results[selectedTestCaseIdx].error && (
                                <div className="dsa-tc-field">
                                  <span className="dsa-field-title" style={{ color: "#ff7b72" }}>
                                    Error:
                                  </span>
                                  <pre className="dsa-pre pre-fail">
                                    {runResult.results[selectedTestCaseIdx].error}
                                  </pre>
                                </div>
                              )}
                              <div className="dsa-meta-time">
                                <Clock size={12} /> Execution time:{" "}
                                {runResult.results[selectedTestCaseIdx].runtimeMs || 0} ms
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ---------------------------------------------------------- */}
                  {/* TAB 3: Submission & AI Evaluation Drawer                   */}
                  {/* ---------------------------------------------------------- */}
                  {activeTab === "submission" && (
                    <div className="dsa-eval-view">
                      {isSubmitting && evaluationJob?.status === "active" ? (
                        <div className="dsa-empty-state" style={{ textAlign: "left", maxWidth: "560px", margin: "12px auto" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
                            <Sparkles size={20} className="spin" />
                            <h4 style={{ margin: 0 }}>
                              {STAGE_LABELS[evaluationJob.stage] || evaluationJob.stage}
                            </h4>
                          </div>
                          <p style={{ fontSize: "12px", color: "#aaa", marginBottom: "12px" }}>
                            Evaluation ID: <code>{evaluationJob.evaluationId}</code> — Safe to refresh; progress is persisted on the server.
                          </p>
                          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                            {(evaluationJob.stageHistory || []).map((entry, idx) => (
                              <div
                                key={`${entry.stage}-${idx}`}
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  fontSize: "12px",
                                  padding: "6px 10px",
                                  borderRadius: "8px",
                                  background: entry.status === "running" ? "rgba(228, 199, 120, 0.14)" : "rgba(255,255,255,0.04)",
                                  border: entry.status === "running" ? "1px solid rgba(228, 199, 120, 0.4)" : "1px solid rgba(255,255,255,0.08)",
                                }}
                              >
                                <span>{STAGE_LABELS[entry.stage] || entry.stage}</span>
                                <span style={{ color: entry.status === "completed" ? "#48bb78" : "#E4C778" }}>
                                  {entry.status === "completed"
                                    ? `Done${typeof entry.durationMs === "number" ? ` (${entry.durationMs}ms)` : ""}`
                                    : "In progress..."}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : submissionError ? (
                        <div className="dsa-compilation-err" style={{ margin: "12px" }}>
                          <div className="dsa-err-header">
                            <AlertTriangle size={16} />
                            <span>
                              Evaluation Failed
                              {evaluationJob?.failure?.failedStage
                                ? ` at ${STAGE_LABELS[evaluationJob.failure.failedStage] || evaluationJob.failure.failedStage}`
                                : ""}
                            </span>
                          </div>
                          <p style={{ fontSize: "13px", color: "#ddd", margin: "8px 0 12px" }}>
                            {submissionError}
                          </p>
                          {evaluationJob?.preservedExecutionSummary && (
                            <p style={{ fontSize: "12px", color: "#48bb78", marginBottom: "12px" }}>
                              Completed test results preserved:{" "}
                              {evaluationJob.preservedExecutionSummary.passedTestCases} /{" "}
                              {evaluationJob.preservedExecutionSummary.totalTestCases} passed.
                            </p>
                          )}
                          <button
                            type="button"
                            className="dsa-submit-btn"
                            onClick={evaluationJob?.evaluationId ? handleRetryEvaluation : handleSubmitCode}
                            disabled={isSubmitting}
                          >
                            Retry Evaluation
                          </button>
                        </div>
                      ) : !submissionResult ? (
                        <div className="dsa-empty-state">
                          <Sparkles size={32} />
                          <h4>Awaiting Solution Submission</h4>
                          <p>
                            Click <strong>"Submit Solution"</strong> when you are ready for full
                            private test suite execution, algorithmic complexity verification, and
                            holistic AI feedback.
                          </p>
                        </div>
                      ) : (
                        <div className="dsa-eval-content">
                          {/* Score Overview Card */}
                          {(() => {
                            const orig = submissionResult.originality || question?.codingSubmission?.originality || question?.originality || null;
                            const origStatus = orig?.status || "unavailable";
                            const showSimPct = orig?.showSimilarityPercentage === true || origStatus === "completed";
                            const simPct = typeof orig?.similarityScore === "number" ? orig.similarityScore : null;
                            const confPct = typeof orig?.confidence === "number" ? orig.confidence : null;
                            const isFlagged = Boolean(orig?.isFlagged);
                            const isWarning = isFlagged || (showSimPct && simPct >= 45);
                            const statusLabel =
                              orig?.displayLabel ||
                              orig?.statusLabel ||
                              (origStatus === "pending"
                                ? "Originality analysis pending"
                                : origStatus === "insufficient_data"
                                ? "Insufficient comparison data"
                                : origStatus === "unavailable" || origStatus === "failed"
                                ? "Analysis unavailable"
                                : origStatus === "manual_review_required" || submissionResult.reviewStatus === "pending_manual_review"
                                ? "Manual review required"
                                : isFlagged || (simPct !== null && simPct >= 75)
                                ? "High similarity detected"
                                : simPct !== null && simPct >= 45
                                ? "Potential similarity detected"
                                : "No matches detected");

                            const badgeClass =
                              isFlagged || origStatus === "manual_review_required"
                                ? "dsa-plagiarism-badge badge-danger"
                                : isWarning
                                ? "dsa-plagiarism-badge badge-warning"
                                : origStatus === "insufficient_data" || origStatus === "unavailable" || origStatus === "pending" || origStatus === "failed"
                                ? "dsa-plagiarism-badge badge-neutral"
                                : "dsa-plagiarism-badge badge-success";

                            return (
                              <>
                                <div className="dsa-eval-header-card">
                                  <div className="dsa-eval-score-ring">
                                    <span className="dsa-score-val">
                                      {submissionResult.overallScore}
                                    </span>
                                    <span className="dsa-score-max">/ 100</span>
                                  </div>
                                  <div className="dsa-eval-header-meta">
                                    <div className="dsa-eval-status-row">
                                      <h3 className="dsa-eval-status">
                                        {submissionResult.executionStatus || "Accepted"}
                                      </h3>
                                      <span className={badgeClass}>
                                        {isFlagged || origStatus === "manual_review_required" ? (
                                          <AlertTriangle size={14} />
                                        ) : origStatus === "insufficient_data" || origStatus === "unavailable" ? (
                                          <HelpCircle size={14} />
                                        ) : (
                                          <ShieldCheck size={14} />
                                        )}
                                        Originality: {statusLabel}
                                        {showSimPct && simPct !== null ? ` (${simPct}% Similarity)` : ""}
                                      </span>
                                    </div>
                                    <p className="dsa-eval-summary-text">
                                      {submissionResult.summary}
                                    </p>
                                  </div>
                                </div>

                                {/* Originality & Similarity Breakdown Card */}
                                {orig && (
                                  <div className={`dsa-originality-card ${isFlagged ? "orig-flagged" : isWarning ? "orig-warn" : ""}`}>
                                    <div className="dsa-orig-header">
                                      <div className="dsa-orig-title-row">
                                        <ShieldCheck size={15} className="dsa-orig-icon" />
                                        <h4 className="dsa-orig-title">Code Originality & Similarity Analysis</h4>
                                      </div>
                                      <span className="dsa-orig-source-pill">
                                        Source: {orig.matchedSourceCategory || "None"}
                                      </span>
                                    </div>

                                    {(isFlagged || submissionResult.reviewStatus === "pending_manual_review") && (
                                      <div className="dsa-orig-warning-banner">
                                        <AlertTriangle size={15} />
                                        <span>
                                          {orig.explanation ||
                                            "High structural or token similarity detected. This submission is flagged for manual review."}
                                        </span>
                                      </div>
                                    )}

                                    <div className="dsa-orig-metrics-row">
                                      <div className="dsa-orig-stat">
                                        <span className="dsa-orig-stat-label">Status</span>
                                        <span className="dsa-orig-stat-val">{statusLabel}</span>
                                      </div>
                                      <div className="dsa-orig-stat">
                                        <span className="dsa-orig-stat-label">Similarity</span>
                                        <span className="dsa-orig-stat-val">
                                          {showSimPct && simPct !== null ? `${simPct}%` : "N/A"}
                                        </span>
                                      </div>
                                      <div className="dsa-orig-stat">
                                        <span className="dsa-orig-stat-label">Confidence</span>
                                        <span className="dsa-orig-stat-val">
                                          {confPct !== null ? `${confPct}%` : "N/A"}
                                        </span>
                                      </div>
                                      <div className="dsa-orig-stat">
                                        <span className="dsa-orig-stat-label">Exact Match</span>
                                        <span className="dsa-orig-stat-val">
                                          {showSimPct && typeof orig.analysis?.exactMatch === "number"
                                            ? `${orig.analysis.exactMatch}%`
                                            : "N/A"}
                                        </span>
                                      </div>
                                      <div className="dsa-orig-stat">
                                        <span className="dsa-orig-stat-label">Token Overlap</span>
                                        <span className="dsa-orig-stat-val">
                                          {showSimPct && typeof orig.analysis?.tokenSimilarity === "number"
                                            ? `${orig.analysis.tokenSimilarity}%`
                                            : "N/A"}
                                        </span>
                                      </div>
                                      <div className="dsa-orig-stat">
                                        <span className="dsa-orig-stat-label">AST Structure</span>
                                        <span className="dsa-orig-stat-val">
                                          {orig.analysis?.astAvailable === false || orig.analysis?.astStatus === "unavailable"
                                            ? "Unavailable"
                                            : showSimPct && typeof orig.analysis?.astSimilarity === "number"
                                            ? `${orig.analysis.astSimilarity}%`
                                            : "N/A"}
                                        </span>
                                      </div>
                                    </div>

                                    {!isFlagged && orig.explanation && (
                                      <p className="dsa-orig-explanation">{orig.explanation}</p>
                                    )}

                                    {Array.isArray(orig.limitations) && orig.limitations.length > 0 && (
                                      <p className="dsa-orig-limitation">
                                        Note: {orig.limitations[0]}
                                      </p>
                                    )}
                                  </div>
                                )}
                              </>
                            );
                          })()}

                          {/* Complexity & Quality Metrics Grid */}
                          <div className="dsa-metrics-grid">
                            <div className="dsa-metric-card">
                              <span className="dsa-metric-label">Time Complexity</span>
                              <span className="dsa-metric-val gold-val">
                                {submissionResult.timeComplexity || "O(n)"}
                              </span>
                            </div>
                            <div className="dsa-metric-card">
                              <span className="dsa-metric-label">Space Complexity</span>
                              <span className="dsa-metric-val gold-val">
                                {submissionResult.spaceComplexity || "O(1)"}
                              </span>
                            </div>
                            {typeof submissionResult.executionTimeMs === "number" && (
                              <div className="dsa-metric-card">
                                <span className="dsa-metric-label">Execution Runtime</span>
                                <span className="dsa-metric-val">
                                  {submissionResult.executionTimeMs} ms
                                </span>
                              </div>
                            )}
                            <div className="dsa-metric-card">
                              <span className="dsa-metric-label">Functional Correctness</span>
                              <span className="dsa-metric-val">
                                {submissionResult.correctnessScore ?? 0} / 40
                              </span>
                            </div>
                            <div className="dsa-metric-card">
                              <span className="dsa-metric-label">Code Quality & Originality</span>
                              <span className="dsa-metric-val">
                                {submissionResult.qualityScore ?? 0} / 20
                              </span>
                            </div>
                          </div>

                          {/* Strengths */}
                          {submissionResult.strengths?.length > 0 && (
                            <div className="dsa-feedback-block">
                              <h4 className="dsa-fb-title green-title">Key Strengths</h4>
                              <ul className="dsa-fb-list">
                                {submissionResult.strengths.map((str, i) => (
                                  <li key={i}>{str}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Improvement Suggestions */}
                          {submissionResult.improvements?.length > 0 && (
                            <div className="dsa-feedback-block">
                              <h4 className="dsa-fb-title gold-title">Targeted Improvements</h4>
                              <ul className="dsa-fb-list">
                                {submissionResult.improvements.map((imp, i) => (
                                  <li key={i}>{imp}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </WorkspaceErrorBoundary>
              </div>
            )}
          </div>
        )}

        {/* Console Restore Bar (When output drawer is hidden) */}
        {isOutputHidden && (
          <div className="dsa-status-bar">
            <button
              type="button"
              className="dsa-restore-console-btn"
              onClick={() => {
                setIsOutputHidden(false);
                setIsOutputCollapsed(false);
              }}
              title="Restore Console Panel"
            >
              <Terminal size={13} />
              <span>Restore Console</span>
              {runResult && (
                <span
                  className={`dsa-tab-badge ${
                    runResult.allPassed ? "badge-pass" : "badge-fail"
                  }`}
                >
                  {runResult.allPassed ? "PASSED" : "FAILED"}
                </span>
              )}
            </button>
            <div className="dsa-status-meta">
              <span>Encoding: UTF-8</span>
              <span>Lang: {selectedLanguage.toUpperCase()}</span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
