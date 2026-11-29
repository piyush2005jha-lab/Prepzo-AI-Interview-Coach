import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  FileText,
  Eye,
  Trash2,
  Settings,
  Info,
  Code,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  Target,
  FileCheck,
  Download,
  RotateCcw,
  ArrowRight,
  MessageSquare,
  Play,
  Upload,
  X,
  Bell,
  Check,
  ChevronDown,
  RefreshCw,
  FileUp,
  AlertCircle,
} from "lucide-react";
import { apiRequest } from "../../services/api";
import Sidebar from "../../components/dashboard/Sidebar";
import ChatWidget from "../../components/AI/ChatWidget";
import "../../styles/interview/resumeMock.css";

const ROLE_OPTIONS = [
  "Software Development Engineer (SDE)",
  "Backend Engineer",
  "Frontend Engineer",
  "Full Stack Engineer",
  "AI / Machine Learning Engineer",
  "Data Analyst / Data Scientist",
];

const PERSONAS = [
  {
    id: "Friendly HR",
    name: "Friendly HR",
    icon: "🤝",
    desc: "Supportive, culture-fit and behavioral questions using the STAR framework.",
  },
  {
    id: "Strict Tech Lead",
    name: "Strict Tech Lead",
    icon: "💻",
    desc: "Rigorous focus on data structures, algorithmic complexity, and clean code.",
  },
  {
    id: "Bar Raiser",
    name: "Bar Raiser",
    icon: "🎯",
    desc: "FAANG-style deep interrogation into scalability, system trade-offs, and ownership.",
  },
];

export default function ResumeMockPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const replaceFileInputRef = useRef(null);
  const jdFileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState("analysis"); // "analysis" | "questions" | "start"
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState("Uploading document...");
  const [downloading, setDownloading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [startingMock, setStartingMock] = useState(false);
  const [analysisData, setAnalysisData] = useState(null);
  const [selectedPersona, setSelectedPersona] = useState("Strict Tech Lead");
  const [selectedRole, setSelectedRole] = useState(ROLE_OPTIONS[0]);

  // Drag and drop state
  const [isDragOver, setIsDragOver] = useState(false);

  // Notification / Toast state
  const [notification, setNotification] = useState(null);

  // View Resume Modal state
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [previewTab, setPreviewTab] = useState("document"); // "document" | "text"
  const [previewBlobUrl, setPreviewBlobUrl] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Delete Confirmation Modal state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [expandedNotes, setExpandedNotes] = useState({});
  const [user, setUser] = useState(null);

  // Sync user from localStorage
  useEffect(() => {
    try {
      const rawUser = localStorage.getItem("user");
      if (rawUser) {
        setUser(JSON.parse(rawUser));
      }
    } catch {
      // Ignore
    }
  }, []);

  // Auto-dismiss notification after 5s
  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // Fetch or initialize latest analysis
  const fetchAnalysis = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const res = await apiRequest("/resume/latest", { token });
      if (res?.success && res.exists && res.data) {
        setAnalysisData(res.data);
        if (res.data.targetRole) {
          setSelectedRole(res.data.targetRole);
        }
      } else {
        setAnalysisData(null);
      }
    } catch (err) {
      console.error("Failed to fetch resume analysis:", err);
      setAnalysisData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Resume-Based Mock Interview — Prepzo";
    fetchAnalysis();
  }, [fetchAnalysis]);

  // Handle Resume File Validation & Upload
  const handleFileUpload = async (file) => {
    if (!file) return;

    // Validate extension
    const name = file.name.toLowerCase();
    const isPdf = name.endsWith(".pdf");
    const isDocx = name.endsWith(".docx") || name.endsWith(".doc");

    if (!isPdf && !isDocx) {
      setNotification({
        type: "error",
        text: "Unsupported file format. Please upload a PDF or DOCX file.",
      });
      return;
    }

    // Validate size (max 10MB)
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      setNotification({
        type: "error",
        text: "File size exceeds 10MB limit. Please upload a smaller file.",
      });
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      setNotification({
        type: "error",
        text: "Please sign in to upload and analyze your resume.",
      });
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("targetRole", selectedRole);

    try {
      setUploading(true);
      setUploadProgressText("Uploading document...");

      // Small UX step transitions
      const t1 = setTimeout(() => setUploadProgressText("Parsing text and document structure..."), 600);
      const t2 = setTimeout(() => setUploadProgressText("Computing ATS score and personalized interview questions..."), 1300);

      const res = await apiRequest("/resume/upload", {
        method: "POST",
        token,
        body: formData,
      });

      clearTimeout(t1);
      clearTimeout(t2);

      if (res?.success && res.data) {
        setAnalysisData(res.data);
        if (res.data.targetRole) setSelectedRole(res.data.targetRole);
        setNotification({
          type: "success",
          text: `Resume "${file.name}" uploaded and analyzed successfully!`,
        });
      } else {
        throw new Error(res?.message || "Failed to analyze resume.");
      }
    } catch (err) {
      setNotification({
        type: "error",
        text: err.message || "Failed to upload and parse resume.",
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (replaceFileInputRef.current) replaceFileInputRef.current.value = "";
    }
  };

  // Drag and Drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileUpload(e.dataTransfer.files[0]);
    }
  };

  // Handle Target Role Change
  const handleRoleChange = async (newRole) => {
    setSelectedRole(newRole);
    if (!analysisData) return;

    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      setLoading(true);
      const res = await apiRequest("/resume/target-role", {
        method: "POST",
        token,
        body: { targetRole: newRole },
      });
      if (res?.success && res.data) {
        setAnalysisData(res.data);
      }
    } catch (err) {
      console.error("Failed to update target role:", err);
    } finally {
      setLoading(false);
    }
  };

  // Handle JD File Upload
  const handleJdUpload = async (file) => {
    if (!file) return;
    const token = localStorage.getItem("token");
    if (!token) return;

    const formData = new FormData();
    formData.append("file", file);

    try {
      setLoading(true);
      const res = await apiRequest("/resume/jd", {
        method: "POST",
        token,
        body: formData,
      });
      if (res?.success && res.data) {
        setAnalysisData(res.data);
        setNotification({
          type: "success",
          text: `Job description "${file.name}" matched successfully.`,
        });
      }
    } catch (err) {
      setNotification({
        type: "error",
        text: err.message || "Failed to upload JD.",
      });
    } finally {
      setLoading(false);
      if (jdFileInputRef.current) jdFileInputRef.current.value = "";
    }
  };

  // Handle Remove JD
  const handleRemoveJd = async () => {
    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      setLoading(true);
      const res = await apiRequest("/resume/jd", {
        method: "DELETE",
        token,
      });
      if (res?.success && res.data) {
        setAnalysisData(res.data);
      }
    } catch (err) {
      console.error("Failed to remove JD:", err);
    } finally {
      setLoading(false);
    }
  };

  // Handle Regenerate Analysis
  const handleRegenerate = async () => {
    if (!analysisData) return;
    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      setRegenerating(true);
      const res = await apiRequest("/resume/regenerate", {
        method: "POST",
        token,
      });
      if (res?.success && res.data) {
        setAnalysisData(res.data);
        setNotification({
          type: "success",
          text: "ATS Analysis regenerated successfully.",
        });
      }
    } catch (err) {
      console.error("Failed to regenerate:", err);
    } finally {
      setRegenerating(false);
    }
  };

  // Handle Download PDF Report
  const handleDownloadReport = async () => {
    if (!analysisData) return;
    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      setDownloading(true);
      const baseUrl = (
        import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api"
      ).replace(/\/+$/, "");

      const response = await fetch(`${baseUrl}/resume/report/download`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) throw new Error("Report generation failed.");

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Prepzo_ATS_Report_${(analysisData?.fileName || "Resume").replace(/\.[^/.]+$/, "")}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setNotification({
        type: "error",
        text: err.message || "Could not download report.",
      });
    } finally {
      setDownloading(false);
    }
  };

  // Handle Download Original File
  const handleDownloadOriginal = async () => {
    if (!analysisData) return;
    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      const baseUrl = (
        import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api"
      ).replace(/\/+$/, "");

      const response = await fetch(`${baseUrl}/resume/file?download=true`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) throw new Error("Could not download original document.");

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = analysisData.fileName || "Resume.pdf";
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setNotification({
        type: "error",
        text: err.message || "Failed to download original resume.",
      });
    }
  };

  // Handle Start Resume-Based Mock Interview
  const handleStartMock = async () => {
    if (!analysisData) {
      setNotification({
        type: "error",
        text: "Please upload your resume first to start a personalized mock interview.",
      });
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      setStartingMock(true);
      const res = await apiRequest("/resume/start-mock", {
        method: "POST",
        token,
        body: {
          persona: selectedPersona,
          targetRole: analysisData?.targetRole || selectedRole,
        },
      });

      if (res?.success && res.sessionId) {
        navigate(`/interview?sessionId=${res.sessionId}`, {
          state: { activeSession: res.session },
        });
      } else {
        throw new Error(res?.message || "Failed to initialize interview.");
      }
    } catch (err) {
      setNotification({
        type: "error",
        text: err.message || "Error starting interview session.",
      });
    } finally {
      setStartingMock(false);
    }
  };

  // Handle Delete Resume Confirmation
  const handleConfirmDelete = async () => {
    const token = localStorage.getItem("token");
    if (!token) return;

    try {
      setDeleting(true);
      const res = await apiRequest("/resume", { method: "DELETE", token });
      if (res?.success) {
        setAnalysisData(null);
        if (previewBlobUrl) {
          URL.revokeObjectURL(previewBlobUrl);
          setPreviewBlobUrl(null);
        }
        setShowDeleteModal(false);
        setNotification({
          type: "success",
          text: "Resume and associated ATS analysis removed successfully.",
        });
      }
    } catch (err) {
      setNotification({
        type: "error",
        text: err.message || "Failed to delete resume.",
      });
    } finally {
      setDeleting(false);
    }
  };

  // Manage Preview Blob URL when View Modal Opens
  useEffect(() => {
    let activeUrl = null;
    if (showPreviewModal && analysisData?.fileName) {
      const isPdf =
        analysisData.fileName.toLowerCase().endsWith(".pdf") ||
        analysisData.fileType === "application/pdf";

      if (isPdf) {
        setPreviewLoading(true);
        const token = localStorage.getItem("token");
        const baseUrl = (
          import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api"
        ).replace(/\/+$/, "");

        fetch(`${baseUrl}/resume/file`, {
          headers: { Authorization: `Bearer ${token}` },
        })
          .then((res) => {
            if (!res.ok) throw new Error("Failed to load PDF file.");
            return res.blob();
          })
          .then((blob) => {
            const url = URL.createObjectURL(blob);
            activeUrl = url;
            setPreviewBlobUrl(url);
          })
          .catch((err) => {
            console.error("PDF preview error:", err);
            setPreviewTab("text");
          })
          .finally(() => {
            setPreviewLoading(false);
          });
      }
    }

    return () => {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [showPreviewModal, analysisData]);

  const hasResume = Boolean(analysisData && analysisData.fileName);

  // Dynamic values or clean empty defaults
  const atsScore = hasResume ? (analysisData.atsScore ?? 0) : 0;
  const rubric = hasResume
    ? analysisData.rubricBreakdown || {}
    : {
        skillsAndKeywords: { score: 0, max: 25 },
        experienceAndEducation: { score: 0, max: 15 },
        projectsAndAchievements: { score: 0, max: 20 },
        formattingAndReadability: { score: 0, max: 15 },
        roleRelevance: { score: 0, max: 25 },
      };

  const km = hasResume
    ? analysisData.keywordMatch || {
        matchPercentage: 0,
        matched: [],
        partial: [],
        missing: [],
      }
    : {
        matchPercentage: 0,
        matched: [],
        partial: [],
        missing: [],
      };

  const detectedSkills = hasResume ? analysisData.skillsDetected || [] : [];
  const strengths = hasResume ? analysisData.resumeStrengths || [] : [];
  const improvements = hasResume ? analysisData.areasForImprovement || [] : [];
  const suggestedDiff = hasResume && analysisData.suggestedImprovements?.length > 0
    ? analysisData.suggestedImprovements[0]
    : null;

  const readiness = hasResume
    ? analysisData.overallReadiness || {
        technicalReadiness: 0,
        interviewReadiness: 0,
        resumeReadiness: 0,
      }
    : {
        technicalReadiness: 0,
        interviewReadiness: 0,
        resumeReadiness: 0,
      };

  const fileName = analysisData?.fileName || "";
  const fileSize = analysisData?.fileSize || "";
  const isPdfFile = fileName.toLowerCase().endsWith(".pdf");
  const jdDoc = analysisData?.jobDescription;
  const questions = hasResume ? analysisData.generatedQuestions || [] : [];

  // Gauge calculation for semicircular arc (radius 60)
  const gaugePercent = Math.min(100, Math.max(0, atsScore));
  const arcLength = Math.PI * 60; // ~188.5
  const strokeDashoffset = arcLength - (arcLength * gaugePercent) / 100;

  return (
    <div className="resume-mock-page">
      {/* Sidebar with Interviews highlighted */}
      <Sidebar activeItem="Interviews" user={user} />

      <main className="resume-mock-main">
        <div className="rm-content-wrapper">
          {/* Topbar / Breadcrumbs */}
          <div className="rm-topbar">
            <div className="rm-breadcrumb">
              <Link to="/interview" className="rm-breadcrumb-back">
                ← Interviews
              </Link>
              <span className="rm-breadcrumb-sep">/</span>
              <span className="rm-breadcrumb-current">Resume-Based Mock</span>
            </div>

            <div className="rm-topbar-actions">
              <button className="rm-icon-btn" title="Notifications" type="button">
                <Bell size={17} />
              </button>
              <div className="rm-user-avatar">
                {user?.name ? user.name.slice(0, 2).toUpperCase() : "PJ"}
              </div>
            </div>
          </div>

          {/* Toast / Notification */}
          {notification && (
            <div className={`rm-toast ${notification.type}`}>
              <span>{notification.text}</span>
              <button
                type="button"
                className="rm-modal-close"
                onClick={() => setNotification(null)}
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Section Header */}
          <div className="rm-header">
            <div className="rm-header-icon-badge">
              <FileText size={24} />
            </div>
            <div className="rm-header-text">
              <h1>Resume-Based Mock Interview</h1>
              <p>
                Get a personalized mock interview, ATS analysis, and resume feedback powered by AI.
              </p>
            </div>
          </div>

          {/* Uploading State Banner */}
          {uploading && (
            <div className="rm-uploading-banner">
              <div className="rm-upload-spinner" />
              <div className="rm-uploading-info">
                <div className="rm-uploading-title">Analyzing Resume with AI Engine...</div>
                <div className="rm-uploading-step">{uploadProgressText}</div>
              </div>
            </div>
          )}

          {/* RESUME STATE: Active File Bar OR Empty Dropzone */}
          {hasResume ? (
            <div className="rm-resume-card">
              <div className="rm-resume-left">
                <span className={isPdfFile ? "rm-pdf-badge" : "rm-docx-badge"}>
                  {isPdfFile ? "PDF" : "DOCX"}
                </span>
                <div className="rm-resume-info">
                  <div className="rm-resume-name">{fileName}</div>
                  <div className="rm-resume-meta">{fileSize} · Uploaded just now</div>
                </div>
              </div>

              <div className="rm-resume-center">
                <span className="rm-status-badge">
                  <Check size={13} strokeWidth={2.8} />
                  Analysis Complete
                </span>
              </div>

              <div className="rm-resume-actions">
                <button
                  type="button"
                  className="rm-btn-view"
                  onClick={() => {
                    setPreviewTab(isPdfFile ? "document" : "text");
                    setShowPreviewModal(true);
                  }}
                >
                  <Eye size={15} />
                  View Resume
                </button>

                <button
                  type="button"
                  className="rm-btn-replace"
                  title="Replace with another resume"
                  onClick={() => replaceFileInputRef.current?.click()}
                >
                  <RefreshCw size={14} />
                  Replace
                </button>

                <button
                  type="button"
                  className="rm-btn-delete"
                  title="Delete resume and analysis"
                  onClick={() => setShowDeleteModal(true)}
                >
                  <Trash2 size={15} />
                </button>

                {/* Hidden Input for Resume Replacement */}
                <input
                  type="file"
                  ref={replaceFileInputRef}
                  style={{ display: "none" }}
                  accept=".pdf,.doc,.docx"
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
                  }}
                />
              </div>
            </div>
          ) : (
            <div
              className={`rm-empty-hero-card ${isDragOver ? "drag-active" : ""}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="rm-empty-hero-icon">
                <FileUp size={26} />
              </div>
              <div className="rm-empty-hero-title">No resume uploaded yet</div>
              <div className="rm-empty-hero-desc">
                Drag and drop your resume here, or browse files to generate a real-time ATS compatibility score,
                skills detection, and personalized interview questions grounded in your actual projects.
              </div>
              <button
                type="button"
                className="rm-empty-hero-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                <Upload size={16} />
                Upload Resume (PDF / DOCX)
              </button>
              <div className="rm-empty-hero-badges">
                <span className="rm-format-badge">PDF (Recommended)</span>
                <span className="rm-format-badge">DOCX</span>
                <span className="rm-format-badge">Max 10 MB</span>
              </div>

              <input
                type="file"
                ref={fileInputRef}
                style={{ display: "none" }}
                accept=".pdf,.doc,.docx"
                onChange={(e) => {
                  if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
                }}
              />
            </div>
          )}

          {/* Navigation Tabs */}
          <div className="rm-tabs-bar">
            <button
              type="button"
              className={`rm-tab-btn ${activeTab === "analysis" ? "active" : ""}`}
              onClick={() => setActiveTab("analysis")}
            >
              <FileText size={16} />
              Resume Analysis & ATS
            </button>

            <button
              type="button"
              className={`rm-tab-btn ${activeTab === "questions" ? "active" : ""}`}
              onClick={() => setActiveTab("questions")}
            >
              <MessageSquare size={16} />
              Generated Questions
              {questions.length > 0 && (
                <span className="rm-tab-count">{questions.length}</span>
              )}
            </button>

            <button
              type="button"
              className={`rm-tab-btn ${activeTab === "start" ? "active" : ""}`}
              onClick={() => setActiveTab("start")}
            >
              <Play size={16} />
              Start Mock Interview
            </button>
          </div>

          {/* TAB 1: RESUME ANALYSIS & ATS */}
          {activeTab === "analysis" && (
            <div className="rm-grid">
              {/* Left Column: ATS Rubric, Keywords, Strengths, Suggestions */}
              <div className="rm-left-col">
                {/* ATS Compatibility Score Card */}
                <div className="rm-card">
                  <div className="rm-card-header">
                    <div className="rm-card-title">
                      <Settings size={18} className="rm-icon-gold" />
                      ATS Compatibility Score
                    </div>
                    <Info
                      size={16}
                      className="rm-card-info-icon"
                      title="Evaluated against top tech hiring standards"
                    />
                  </div>

                  <div className="rm-ats-container">
                    {/* Semicircular SVG Gauge */}
                    <div className="rm-gauge-box">
                      <svg className="rm-gauge-svg" viewBox="0 0 160 90">
                        {/* Background arc */}
                        <path
                          d="M 20 80 A 60 60 0 0 1 140 80"
                          fill="none"
                          stroke="#25272e"
                          strokeWidth="11"
                          strokeLinecap="round"
                        />
                        {/* Active progress arc */}
                        <path
                          d="M 20 80 A 60 60 0 0 1 140 80"
                          fill="none"
                          stroke={hasResume ? "#c89b3c" : "#3f3f46"}
                          strokeWidth="11"
                          strokeDasharray={arcLength}
                          strokeDashoffset={hasResume ? strokeDashoffset : arcLength}
                          strokeLinecap="round"
                          style={{ transition: "stroke-dashoffset 0.8s ease" }}
                        />
                      </svg>

                      <div className="rm-gauge-text">
                        <div className="rm-gauge-score">
                          {hasResume ? atsScore : "—"}
                          <span className="rm-gauge-max">/100</span>
                        </div>
                        <div className="rm-gauge-label">
                          {hasResume ? "ATS Score" : "Awaiting Resume"}
                        </div>
                      </div>
                    </div>

                    {/* Summary Text */}
                    <div className="rm-ats-summary-text">
                      {hasResume
                        ? analysisData?.summary ||
                          "Your resume is well-structured and matches the role requirements."
                        : "Upload your resume above to calculate your real-time ATS compatibility score and 5-category rubric breakdown."}
                    </div>

                    {/* 5-part Rubric Breakdown */}
                    <div className="rm-rubric-list">
                      <div className="rm-rubric-row">
                        <div className="rm-rubric-header">
                          <span className="rm-rubric-name">Skills & Keywords</span>
                          <span className="rm-rubric-val">
                            {hasResume ? `${rubric.skillsAndKeywords?.score ?? 0} / ${rubric.skillsAndKeywords?.max ?? 25}` : "— / 25"}
                          </span>
                        </div>
                        <div className="rm-rubric-track">
                          <div
                            className="rm-rubric-fill"
                            style={{
                              width: hasResume
                                ? `${((rubric.skillsAndKeywords?.score ?? 0) / (rubric.skillsAndKeywords?.max ?? 25)) * 100}%`
                                : "0%",
                            }}
                          />
                        </div>
                      </div>

                      <div className="rm-rubric-row">
                        <div className="rm-rubric-header">
                          <span className="rm-rubric-name">Experience & Education</span>
                          <span className="rm-rubric-val">
                            {hasResume ? `${rubric.experienceAndEducation?.score ?? 0} / ${rubric.experienceAndEducation?.max ?? 15}` : "— / 15"}
                          </span>
                        </div>
                        <div className="rm-rubric-track">
                          <div
                            className="rm-rubric-fill"
                            style={{
                              width: hasResume
                                ? `${((rubric.experienceAndEducation?.score ?? 0) / (rubric.experienceAndEducation?.max ?? 15)) * 100}%`
                                : "0%",
                            }}
                          />
                        </div>
                      </div>

                      <div className="rm-rubric-row">
                        <div className="rm-rubric-header">
                          <span className="rm-rubric-name">Projects & Achievements</span>
                          <span className="rm-rubric-val">
                            {hasResume ? `${rubric.projectsAndAchievements?.score ?? 0} / ${rubric.projectsAndAchievements?.max ?? 20}` : "— / 20"}
                          </span>
                        </div>
                        <div className="rm-rubric-track">
                          <div
                            className="rm-rubric-fill"
                            style={{
                              width: hasResume
                                ? `${((rubric.projectsAndAchievements?.score ?? 0) / (rubric.projectsAndAchievements?.max ?? 20)) * 100}%`
                                : "0%",
                            }}
                          />
                        </div>
                      </div>

                      <div className="rm-rubric-row">
                        <div className="rm-rubric-header">
                          <span className="rm-rubric-name">Formatting & Readability</span>
                          <span className="rm-rubric-val">
                            {hasResume ? `${rubric.formattingAndReadability?.score ?? 0} / ${rubric.formattingAndReadability?.max ?? 15}` : "— / 15"}
                          </span>
                        </div>
                        <div className="rm-rubric-track">
                          <div
                            className="rm-rubric-fill"
                            style={{
                              width: hasResume
                                ? `${((rubric.formattingAndReadability?.score ?? 0) / (rubric.formattingAndReadability?.max ?? 15)) * 100}%`
                                : "0%",
                            }}
                          />
                        </div>
                      </div>

                      <div className="rm-rubric-row">
                        <div className="rm-rubric-header">
                          <span className="rm-rubric-name">Role Relevance ({selectedRole.split(" ")[0]})</span>
                          <span className="rm-rubric-val">
                            {hasResume ? `${rubric.roleRelevance?.score ?? 0} / ${rubric.roleRelevance?.max ?? 25}` : "— / 25"}
                          </span>
                        </div>
                        <div className="rm-rubric-track">
                          <div
                            className="rm-rubric-fill"
                            style={{
                              width: hasResume
                                ? `${((rubric.roleRelevance?.score ?? 0) / (rubric.roleRelevance?.max ?? 25)) * 100}%`
                                : "0%",
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Row 2: Keyword Match + Skills Detected */}
                <div className="rm-two-col-row">
                  {/* Keyword Match */}
                  <div className="rm-card">
                    <div className="rm-card-header">
                      <div className="rm-card-title">
                        <Code size={17} className="rm-icon-gold" />
                        Keyword Match ({selectedRole.split(" ")[0]} Role)
                      </div>
                      <Info size={15} className="rm-card-info-icon" />
                    </div>

                    <div className="rm-km-stat">
                      <span className="rm-km-pct">{hasResume ? `${km.matchPercentage ?? 0}%` : "—%"}</span>
                      <span className="rm-km-label">Matched Keywords</span>
                    </div>

                    <div className="rm-km-bar">
                      <div
                        className="rm-km-seg-matched"
                        style={{ width: `${km.matchPercentage ?? 0}%` }}
                      />
                      <div
                        className="rm-km-seg-partial"
                        style={{ width: hasResume ? "12%" : "0%" }}
                      />
                      <div
                        className="rm-km-seg-missing"
                        style={{ width: hasResume ? "12%" : "0%" }}
                      />
                    </div>

                    <div className="rm-km-legend">
                      <div className="rm-km-legend-item">
                        <span className="rm-dot matched" />
                        Matched ({km.matched?.length ?? 0})
                      </div>
                      <div className="rm-km-legend-item">
                        <span className="rm-dot partial" />
                        Partial ({km.partial?.length ?? 0})
                      </div>
                      <div className="rm-km-legend-item">
                        <span className="rm-dot missing" />
                        Missing ({km.missing?.length ?? 0})
                      </div>
                    </div>
                  </div>

                  {/* Skills Detected */}
                  <div className="rm-card">
                    <div className="rm-card-header">
                      <div className="rm-card-title">
                        <Code size={17} className="rm-icon-gold" />
                        Skills Detected
                      </div>
                    </div>

                    <div className="rm-skills-tag-wrap">
                      {detectedSkills.length > 0 ? (
                        detectedSkills.map((sk) => (
                          <span key={sk} className="rm-skill-pill">
                            {sk}
                          </span>
                        ))
                      ) : (
                        <div style={{ color: "#71717a", fontSize: 13, fontStyle: "italic", padding: "8px 0" }}>
                          {hasResume
                            ? "No explicit technical frameworks detected in text."
                            : "No skills detected yet. Upload a resume to automatically scan for 140+ frameworks and skills."}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Row 3: Resume Strengths + Areas for Improvement */}
                <div className="rm-two-col-row">
                  {/* Resume Strengths */}
                  <div className="rm-card rm-strengths-card">
                    <div className="rm-card-header">
                      <div className="rm-card-title">
                        <CheckCircle2 size={17} />
                        Resume Strengths
                      </div>
                    </div>

                    <ul className="rm-bullets-list">
                      {strengths.length > 0 ? (
                        strengths.map((st, i) => (
                          <li key={i} className="rm-bullet-item">
                            <span className="rm-bullet-dot green" />
                            <span>{st}</span>
                          </li>
                        ))
                      ) : (
                        <li className="rm-bullet-item" style={{ color: "#71717a" }}>
                          <span className="rm-bullet-dot" style={{ background: "#3f3f46" }} />
                          <span>Strengths will be extracted from your actual projects and experience.</span>
                        </li>
                      )}
                    </ul>
                  </div>

                  {/* Areas for Improvement */}
                  <div className="rm-card rm-improvements-card">
                    <div className="rm-card-header">
                      <div className="rm-card-title">
                        <AlertTriangle size={17} />
                        Areas for Improvement
                      </div>
                    </div>

                    <ul className="rm-bullets-list">
                      {improvements.length > 0 ? (
                        improvements.map((imp, i) => (
                          <li key={i} className="rm-bullet-item">
                            <span className="rm-bullet-dot amber" />
                            <span>{imp}</span>
                          </li>
                        ))
                      ) : (
                        <li className="rm-bullet-item" style={{ color: "#71717a" }}>
                          <span className="rm-bullet-dot" style={{ background: "#3f3f46" }} />
                          <span>Actionable keyword and impact suggestions will appear here.</span>
                        </li>
                      )}
                    </ul>
                  </div>
                </div>

                {/* Row 4: Suggested Resume Improvements */}
                <div className="rm-card">
                  <div className="rm-card-header">
                    <div className="rm-card-title">
                      <Lightbulb size={18} className="rm-icon-gold" />
                      Suggested Resume Improvements
                    </div>
                  </div>

                  <div className="rm-suggestions-container">
                    <div className="rm-suggestion-box current">
                      <div className="rm-sugg-label">Current (from your resume)</div>
                      <div className="rm-sugg-content">
                        {suggestedDiff ? `"${suggestedDiff.current}"` : "Upload your resume with project bullets."}
                      </div>
                    </div>

                    <div className="rm-sugg-arrow">→</div>

                    <div className="rm-suggestion-box suggested">
                      <div className="rm-sugg-label">Suggested</div>
                      <div className="rm-sugg-content">
                        {suggestedDiff
                          ? `"${suggestedDiff.suggested}"`
                          : "AI-enhanced phrasing with quantified impact and technical ownership."}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Target Role Analysis Panel */}
              <div className="rm-role-panel">
                <div className="rm-card">
                  <div className="rm-card-header">
                    <div className="rm-card-title">
                      <Target size={18} className="rm-icon-gold" />
                      Target Role Analysis
                    </div>
                  </div>

                  {/* Role Selector */}
                  <select
                    className="rm-role-select"
                    value={selectedRole}
                    onChange={(e) => handleRoleChange(e.target.value)}
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>

                  <div className="rm-jd-subheading">vs. Job Description (Optional)</div>

                  {/* JD Box */}
                  {jdDoc?.fileName ? (
                    <div className="rm-jd-card">
                      <div className="rm-jd-info">
                        <FileCheck size={18} className="rm-jd-doc-icon" />
                        <div>
                          <div className="rm-jd-name">{jdDoc.fileName}</div>
                          <div className="rm-jd-match-tag">
                            {jdDoc.roleMatchPercentage ?? 70}% role match
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="rm-jd-remove"
                        onClick={handleRemoveJd}
                        title="Remove Job Description"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ) : (
                    <div
                      className="rm-jd-card"
                      style={{ cursor: "pointer", borderStyle: "dashed" }}
                      onClick={() => {
                        if (!hasResume) {
                          setNotification({
                            type: "error",
                            text: "Please upload your resume first before adding a Job Description.",
                          });
                          return;
                        }
                        jdFileInputRef.current?.click();
                      }}
                    >
                      <div className="rm-jd-info">
                        <Upload size={16} className="rm-jd-doc-icon" />
                        <div>
                          <div className="rm-jd-name">Upload Target JD (PDF/DOCX)</div>
                          <div className="rm-jd-match-tag">Compare keyword match</div>
                        </div>
                      </div>
                    </div>
                  )}

                  <input
                    type="file"
                    ref={jdFileInputRef}
                    style={{ display: "none" }}
                    accept=".pdf,.doc,.docx"
                    onChange={(e) => {
                      if (e.target.files?.[0]) handleJdUpload(e.target.files[0]);
                    }}
                  />

                  {/* Overall Readiness Bars */}
                  <div className="rm-readiness-title">Overall Readiness</div>

                  <div className="rm-readiness-list">
                    <div className="rm-readiness-item">
                      <div className="rm-readiness-icon">
                        <Code size={16} />
                      </div>
                      <div className="rm-readiness-details">
                        <div className="rm-readiness-top">
                          <span className="rm-readiness-name">Technical Readiness</span>
                          <span className="rm-readiness-pct">
                            {hasResume ? `${readiness.technicalReadiness ?? 0}%` : "—%"}
                          </span>
                        </div>
                        <div className="rm-readiness-track">
                          <div
                            className="rm-readiness-fill"
                            style={{ width: `${readiness.technicalReadiness ?? 0}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rm-readiness-item">
                      <div className="rm-readiness-icon">
                        <MessageSquare size={16} />
                      </div>
                      <div className="rm-readiness-details">
                        <div className="rm-readiness-top">
                          <span className="rm-readiness-name">Interview Readiness</span>
                          <span className="rm-readiness-pct">
                            {hasResume ? `${readiness.interviewReadiness ?? 0}%` : "—%"}
                          </span>
                        </div>
                        <div className="rm-readiness-track">
                          <div
                            className="rm-readiness-fill"
                            style={{ width: `${readiness.interviewReadiness ?? 0}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rm-readiness-item">
                      <div className="rm-readiness-icon">
                        <FileText size={16} />
                      </div>
                      <div className="rm-readiness-details">
                        <div className="rm-readiness-top">
                          <span className="rm-readiness-name">Resume Readiness</span>
                          <span className="rm-readiness-pct">
                            {hasResume ? `${readiness.resumeReadiness ?? 0}%` : "—%"}
                          </span>
                        </div>
                        <div className="rm-readiness-track">
                          <div
                            className="rm-readiness-fill"
                            style={{ width: `${readiness.resumeReadiness ?? 0}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="rm-action-buttons">
                    {hasResume ? (
                      <button
                        type="button"
                        className="rm-btn-primary"
                        onClick={handleStartMock}
                        disabled={startingMock}
                      >
                        {startingMock ? "Preparing Mock..." : "Start Resume-Based Mock →"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="rm-btn-primary"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload size={15} style={{ marginRight: 6 }} />
                        Upload Resume to Begin Mock
                      </button>
                    )}

                    <button
                      type="button"
                      className="rm-btn-secondary"
                      onClick={handleDownloadReport}
                      disabled={!hasResume || downloading}
                      title={!hasResume ? "Upload a resume first to generate report" : ""}
                    >
                      <Download size={15} />
                      {downloading ? "Generating PDF..." : "Download Analysis Report"}
                    </button>

                    <button
                      type="button"
                      className="rm-btn-ghost"
                      onClick={handleRegenerate}
                      disabled={!hasResume || regenerating}
                      title={!hasResume ? "Upload a resume first" : ""}
                    >
                      <RotateCcw size={13} className={regenerating ? "animate-spin" : ""} />
                      {regenerating ? "Regenerating..." : "Regenerate Analysis"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: GENERATED QUESTIONS */}
          {activeTab === "questions" && (
            <div className="rm-questions-tab">
              {hasResume ? (
                <>
                  <div className="rm-card" style={{ marginBottom: 20 }}>
                    <div className="rm-card-header">
                      <div className="rm-card-title">
                        <MessageSquare size={18} className="rm-icon-gold" />
                        Personalized Interview Questions Grounded in Your Resume
                      </div>
                      <button
                        type="button"
                        className="rm-btn-primary"
                        style={{ width: "auto", padding: "8px 16px" }}
                        onClick={handleStartMock}
                      >
                        Start Practice Session →
                      </button>
                    </div>
                    <p style={{ color: "#a1a1aa", fontSize: 13.5, margin: 0 }}>
                      These questions were extracted by AI analyzing your projects, tech stack, and targeted
                      role requirements. Expect questions of this depth in tech company rounds.
                    </p>
                  </div>

                  <div className="rm-questions-list">
                    {questions.map((q, idx) => {
                      const isNotesOpen = expandedNotes[q.id || idx];
                      return (
                        <div key={q.id || idx} className="rm-question-card">
                          <div className="rm-q-meta">
                            <span className="rm-q-cat-badge">{q.category}</span>
                            <span className={`rm-q-diff-badge ${q.difficulty}`}>{q.difficulty}</span>
                            <span className="rm-q-source">• Source: {q.sourceContext}</span>
                          </div>

                          <div className="rm-q-text">{q.question}</div>

                          {q.sampleAnswerNotes && (
                            <div>
                              <button
                                type="button"
                                className="rm-q-notes-toggle"
                                onClick={() =>
                                  setExpandedNotes((prev) => ({
                                    ...prev,
                                    [q.id || idx]: !prev[q.id || idx],
                                  }))
                                }
                              >
                                <ChevronDown
                                  size={14}
                                  style={{
                                    transform: isNotesOpen ? "rotate(180deg)" : "rotate(0deg)",
                                    transition: "transform 0.15s ease",
                                  }}
                                />
                                {isNotesOpen
                                  ? "Hide Recommended Concepts"
                                  : "View Recommended Concepts"}
                              </button>

                              {isNotesOpen && (
                                <div className="rm-q-notes-box">{q.sampleAnswerNotes}</div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="rm-card" style={{ textAlign: "center", padding: "48px 24px" }}>
                  <MessageSquare size={36} style={{ color: "#c89b3c", margin: "0 auto 16px auto" }} />
                  <h3 style={{ color: "#ffffff", fontSize: 18, marginBottom: 8 }}>
                    No Interview Questions Generated Yet
                  </h3>
                  <p style={{ color: "#a1a1aa", fontSize: 14, maxWidth: 520, margin: "0 auto 20px auto" }}>
                    Prepzo generates interview questions grounded in your actual projects, tech stack, and target role.
                    Upload your resume to view your personalized question bank.
                  </p>
                  <button
                    type="button"
                    className="rm-btn-primary"
                    style={{ maxWidth: 280, margin: "0 auto" }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={15} style={{ marginRight: 6 }} />
                    Upload Resume Now
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: START MOCK INTERVIEW */}
          {activeTab === "start" && (
            <div className="rm-start-tab">
              <div className="rm-card" style={{ marginBottom: 24 }}>
                <div className="rm-card-header">
                  <div className="rm-card-title">
                    <Play size={18} className="rm-icon-gold" />
                    Configure Resume-Based Mock Interview
                  </div>
                </div>
                <p style={{ color: "#a1a1aa", fontSize: 13.5, margin: "0 0 20px 0" }}>
                  Select an interviewer persona. The AI coach will evaluate your actual project
                  details, tech stack trade-offs, and communication skills accordingly.
                </p>

                {/* Persona Cards */}
                <div className="rm-persona-grid">
                  {PERSONAS.map((p) => (
                    <div
                      key={p.id}
                      className={`rm-persona-card ${selectedPersona === p.id ? "active" : ""}`}
                      onClick={() => setSelectedPersona(p.id)}
                    >
                      <div className="rm-persona-icon">{p.icon}</div>
                      <div className="rm-persona-name">{p.name}</div>
                      <div className="rm-persona-desc">{p.desc}</div>
                    </div>
                  ))}
                </div>

                {/* Target Role & Session Overview */}
                <div
                  style={{
                    background: "#141518",
                    padding: "16px 20px",
                    borderRadius: 10,
                    border: "1px solid rgba(255,255,255,0.06)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 16,
                    marginBottom: 20,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12, color: "#8e8f96" }}>Target Role</div>
                    <div style={{ fontSize: 14.5, fontWeight: 600, color: "#ffffff", marginTop: 2 }}>
                      {selectedRole}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 12, color: "#8e8f96" }}>Interview Questions</div>
                    <div style={{ fontSize: 14.5, fontWeight: 600, color: "#c89b3c", marginTop: 2 }}>
                      {hasResume ? `${questions.length} Questions Prepared` : "Awaiting Resume"}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 12, color: "#8e8f96" }}>Interviewer Persona</div>
                    <div style={{ fontSize: 14.5, fontWeight: 600, color: "#4ade80", marginTop: 2 }}>
                      {selectedPersona}
                    </div>
                  </div>
                </div>

                {hasResume ? (
                  <button
                    type="button"
                    className="rm-btn-primary"
                    style={{ maxWidth: 360, margin: "0 auto" }}
                    onClick={handleStartMock}
                    disabled={startingMock}
                  >
                    {startingMock ? "Starting Session..." : "Begin Interview Session →"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="rm-btn-primary"
                    style={{ maxWidth: 360, margin: "0 auto" }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={15} style={{ marginRight: 6 }} />
                    Upload Resume to Begin Session
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Floating Prepzo AI Assistant */}
      <ChatWidget userName={user?.name || "Candidate"} />

      {/* View Resume Modal */}
      {showPreviewModal && (
        <div className="rm-modal-backdrop" onClick={() => setShowPreviewModal(false)}>
          <div className="rm-modal-content rm-modal-content-large" onClick={(e) => e.stopPropagation()}>
            <div className="rm-modal-header">
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className={isPdfFile ? "rm-pdf-badge" : "rm-docx-badge"}>
                  {isPdfFile ? "PDF" : "DOCX"}
                </span>
                <div className="rm-modal-title">{fileName}</div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button
                  type="button"
                  className="rm-btn-download-modal"
                  onClick={handleDownloadOriginal}
                  title="Download original uploaded resume document"
                >
                  <Download size={14} />
                  Download Original
                </button>
                <button
                  type="button"
                  className="rm-modal-close"
                  onClick={() => setShowPreviewModal(false)}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Tabs: Document View vs. Extracted Text */}
            <div className="rm-modal-tabs">
              <button
                type="button"
                className={`rm-modal-tab ${previewTab === "document" ? "active" : ""}`}
                onClick={() => setPreviewTab("document")}
              >
                Document Viewer
              </button>
              <button
                type="button"
                className={`rm-modal-tab ${previewTab === "text" ? "active" : ""}`}
                onClick={() => setPreviewTab("text")}
              >
                Extracted Text
              </button>
            </div>

            <div className="rm-modal-body" style={{ display: "flex", flexDirection: "column", flex: 1, padding: 16 }}>
              {previewTab === "document" ? (
                isPdfFile ? (
                  previewLoading ? (
                    <div style={{ textAlign: "center", padding: "60px 0", color: "#a1a1aa" }}>
                      <div className="rm-upload-spinner" style={{ margin: "0 auto 16px auto" }} />
                      Loading PDF document viewer...
                    </div>
                  ) : previewBlobUrl ? (
                    <iframe
                      src={previewBlobUrl}
                      className="rm-pdf-iframe"
                      title="Uploaded Resume PDF Preview"
                    />
                  ) : (
                    <div style={{ textAlign: "center", padding: "40px 0", color: "#a1a1aa" }}>
                      Could not render PDF preview. Please download original or view extracted text.
                    </div>
                  )
                ) : analysisData?.parsedHtml ? (
                  <div
                    className="rm-docx-rendered"
                    dangerouslySetInnerHTML={{ __html: analysisData.parsedHtml }}
                  />
                ) : (
                  <pre style={{ whiteSpace: "pre-wrap", color: "#d4d4d8", margin: 0 }}>
                    {analysisData?.parsedText || "No document content."}
                  </pre>
                )
              ) : (
                <pre style={{ whiteSpace: "pre-wrap", color: "#d4d4d8", margin: 0 }}>
                  {analysisData?.parsedText || "No text parsed from resume."}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Resume Confirmation Modal */}
      {showDeleteModal && (
        <div className="rm-modal-backdrop" onClick={() => !deleting && setShowDeleteModal(false)}>
          <div className="rm-delete-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="rm-delete-icon-box">
              <Trash2 size={24} />
            </div>
            <div className="rm-delete-title">Delete Resume & ATS Data?</div>
            <div className="rm-delete-desc">
              Are you sure you want to permanently delete <strong>{fileName}</strong>?
              This will remove your stored document, ATS score ({atsScore}/100), and all
              AI-generated interview questions.
            </div>
            <div className="rm-delete-actions">
              <button
                type="button"
                className="rm-btn-cancel"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rm-btn-danger"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Yes, Delete Resume"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
