import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import Sidebar from "../../components/dashboard/Sidebar";
import { apiRequest } from "../../services/api";

import "../../styles/Resources/Resources.css";
import "../../styles/Resources/ResourceDetail.css";

const TUTOR_QUICK_PROMPTS = [
  "Explain concept simply",
  "Give another example",
  "Explain time complexity",
  "Ask me a quiz question",
  "Give interview follow-up questions",
];

export default function ResourceDetail() {
  const { resourceSlug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const mainScrollRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [streak, setStreak] = useState(0);
  const [resource, setResource] = useState(null);
  const [activeChapterId, setActiveChapterId] = useState("");
  const [userProgress, setUserProgress] = useState({
    progressPercent: 0,
    completedChapterIds: [],
    completedTopicIds: [],
    startedChapterIds: [],
    completed: false,
  });

  const [activeTab, setActiveTab] = useState("study"); // study | quiz | questionBank | tutor | notes
  const [copiedTopicId, setCopiedTopicId] = useState("");

  // Bookmarks & Notes state
  const [bookmarks, setBookmarks] = useState([]);
  const [notes, setNotes] = useState([]);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteTargetType, setNoteTargetType] = useState("chapter");
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [noteStatusMsg, setNoteStatusMsg] = useState("");

  // Quiz state
  const [quizSelections, setQuizSelections] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [quizAttempts, setQuizAttempts] = useState([]);
  const [quizSubmitting, setQuizSubmitting] = useState(false);

  // Question Bank state
  const [qbDifficultyFilter, setQbDifficultyFilter] = useState("All");
  const [revealedSampleIds, setRevealedSampleIds] = useState({});
  const [practiceDrafts, setPracticeDrafts] = useState({});
  const [practiceEvaluations, setPracticeEvaluations] = useState({});
  const [evaluatingQuestionId, setEvaluatingQuestionId] = useState("");

  // AI Tutor state
  const [tutorQuestion, setTutorQuestion] = useState("");
  const [tutorHistory, setTutorHistory] = useState([]);
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState("");

  const requestedChapterFromUrl = searchParams.get("chapter");

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem("token");
    const tzOffset = new Date().getTimezoneOffset();
    const chapterQuery = requestedChapterFromUrl
      ? `&chapterId=${encodeURIComponent(requestedChapterFromUrl)}`
      : "";

    setLoading(true);
    setError("");

    apiRequest(`/resources/${encodeURIComponent(resourceSlug)}?tzOffset=${tzOffset}${chapterQuery}`, {
      token,
      signal: controller.signal,
    })
      .then((data) => {
        if (!data?.success || !data?.resource) {
          throw new Error(data?.message || "Failed to load resource");
        }
        setResource(data.resource);
        const resolvedChapterId =
          requestedChapterFromUrl ||
          data.activeChapterId ||
          data.resource.chapters?.[0]?.chapterId ||
          "";
        setActiveChapterId(resolvedChapterId);
        if (data.userProgress) setUserProgress(data.userProgress);
        if (Array.isArray(data.bookmarks)) setBookmarks(data.bookmarks);
        if (Array.isArray(data.notes)) setNotes(data.notes);
        if (Array.isArray(data.quizAttempts)) setQuizAttempts(data.quizAttempts);
        if (Array.isArray(data.tutorHistory)) setTutorHistory(data.tutorHistory);
        if (typeof data.streak === "number") setStreak(data.streak);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setError(err.message || "Unable to load resource content.");
        setLoading(false);
      });

    return () => controller.abort();
  }, [resourceSlug]);

  const chapters = useMemo(() => resource?.chapters || [], [resource]);

  const activeChapterIndex = useMemo(() => {
    if (!chapters.length) return 0;
    const idx = chapters.findIndex((ch) => ch.chapterId === activeChapterId);
    return idx >= 0 ? idx : 0;
  }, [chapters, activeChapterId]);

  const activeChapter = useMemo(
    () => chapters[activeChapterIndex] || null,
    [chapters, activeChapterIndex]
  );

  const handleSelectChapter = async (chapterId) => {
    setActiveChapterId(chapterId);
    setQuizSelections({});
    setQuizResult(null);
    setSearchParams({ chapter: chapterId }, { replace: true });
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }

    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/resources/progress", {
        method: "POST",
        token,
        body: {
          resourceSlug: resource.slug,
          chapterId,
          action: "visit_chapter",
        },
      });
      if (res?.userProgress) {
        setUserProgress(res.userProgress);
      }
    } catch {
      // Non-blocking visit state update
    }
  };

  const handleProgressAction = async ({
    chapterId = null,
    topicId = null,
    action = "toggle_chapter",
  }) => {
    if (!resource) return;
    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/resources/progress", {
        method: "POST",
        token,
        body: {
          resourceSlug: resource.slug,
          chapterId,
          topicId,
          action,
        },
      });
      if (res?.userProgress) {
        setUserProgress(res.userProgress);
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleToggleBookmark = async ({
    chapterId = null,
    topicId = null,
    targetType = "resource",
    title = "",
  }) => {
    if (!resource) return;
    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/resources/bookmarks", {
        method: "POST",
        token,
        body: {
          resourceSlug: resource.slug,
          chapterId,
          topicId,
          targetType,
          title,
        },
      });
      if (Array.isArray(res?.bookmarks)) {
        setBookmarks(
          res.bookmarks.filter((b) => b.resourceSlug === resource.slug)
        );
      }
    } catch {
      // Ignore error
    }
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!resource || !noteContent.trim()) return;
    const token = localStorage.getItem("token");

    try {
      if (editingNoteId) {
        const res = await apiRequest(`/resources/notes/${editingNoteId}`, {
          method: "PUT",
          token,
          body: {
            title: noteTitle,
            content: noteContent,
          },
        });
        if (res?.note) {
          setNotes((prev) =>
            prev.map((n) => (n.noteId === editingNoteId ? res.note : n))
          );
          setEditingNoteId(null);
          setNoteTitle("");
          setNoteContent("");
          setNoteStatusMsg("Note updated.");
        }
      } else {
        const res = await apiRequest("/resources/notes", {
          method: "POST",
          token,
          body: {
            resourceSlug: resource.slug,
            chapterId: activeChapter?.chapterId || null,
            targetType: noteTargetType,
            title:
              noteTitle.trim() ||
              `Notes — ${activeChapter?.title || resource.title}`,
            content: noteContent.trim(),
          },
        });
        if (res?.note) {
          setNotes((prev) => [res.note, ...prev]);
          setNoteTitle("");
          setNoteContent("");
          setNoteStatusMsg("Note saved to your study notebook.");
        }
      }
    } catch (err) {
      setNoteStatusMsg(err.message || "Failed to save note.");
    }
  };

  const handleDeleteNote = async (noteId) => {
    try {
      const token = localStorage.getItem("token");
      await apiRequest(`/resources/notes/${noteId}`, {
        method: "DELETE",
        token,
      });
      setNotes((prev) => prev.filter((n) => n.noteId !== noteId));
    } catch {
      // Ignore
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeChapter?.quiz) return;
    setQuizSubmitting(true);
    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest(
        `/resources/quiz/${encodeURIComponent(activeChapter.quiz.quizId)}/submit`,
        {
          method: "POST",
          token,
          body: {
            answers: quizSelections,
          },
        }
      );
      if (res?.success) {
        setQuizResult(res);
        setQuizAttempts((prev) => [
          {
            attemptId: res.attemptId,
            quizId: res.quizId,
            chapterId: res.chapterId,
            score: res.score,
            correctCount: res.correctCount,
            totalQuestions: res.totalQuestions,
            weakTopics: res.weakTopics,
            submittedAt: res.submittedAt,
          },
          ...prev,
        ]);
      }
    } catch {
      // Ignore
    } finally {
      setQuizSubmitting(false);
    }
  };

  const handleAskTutor = async (customPrompt = null) => {
    const promptToSend = String(customPrompt ?? tutorQuestion).trim();
    if (!promptToSend || !resource) return;

    setTutorLoading(true);
    setTutorError("");
    if (!customPrompt) setTutorQuestion("");

    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/resources/ai-tutor", {
        method: "POST",
        token,
        body: {
          resourceSlug: resource.slug,
          chapterId: activeChapter?.chapterId || null,
          question: promptToSend,
        },
      });
      if (res?.tutorResponse) {
        setTutorHistory((prev) => [...prev, res.tutorResponse]);
      }
    } catch (err) {
      setTutorError(err.message || "AI Resource Tutor could not process request.");
    } finally {
      setTutorLoading(false);
    }
  };

  const handleEvaluatePracticeAnswer = async (questionId) => {
    const draft = String(practiceDrafts[questionId] || "").trim();
    if (!draft || !resource) return;
    setEvaluatingQuestionId(questionId);
    try {
      const token = localStorage.getItem("token");
      const res = await apiRequest("/resources/question-bank/evaluate", {
        method: "POST",
        token,
        body: {
          resourceSlug: resource.slug,
          questionId,
          answerText: draft,
        },
      });
      if (res?.evaluation) {
        setPracticeEvaluations((prev) => ({
          ...prev,
          [questionId]: res.evaluation,
        }));
      }
    } catch (err) {
      setPracticeEvaluations((prev) => ({
        ...prev,
        [questionId]: {
          error: err.message || "Evaluation failed.",
        },
      }));
    } finally {
      setEvaluatingQuestionId("");
    }
  };

  const handleCopyCode = (topicId, code) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(code);
    }
    setCopiedTopicId(topicId);
    setTimeout(() => setCopiedTopicId(""), 1800);
  };

  const scrollToTopic = (topicId) => {
    setActiveTab("study");
    setTimeout(() => {
      const el = document.getElementById(`topic-${topicId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 50);
  };

  const isResourceBookmarked = bookmarks.some(
    (b) => b.targetType === "resource" && b.resourceSlug === resource?.slug
  );
  const isChapterBookmarked = bookmarks.some(
    (b) =>
      b.targetType === "chapter" && b.chapterId === activeChapter?.chapterId
  );
  const isChapterCompleted = (userProgress.completedChapterIds || []).includes(
    activeChapter?.chapterId
  );

  const filteredQuestionBank = useMemo(() => {
    const allQb = resource?.questionBank || [];
    if (qbDifficultyFilter === "All") return allQb;
    return allQb.filter(
      (q) => q.difficulty.toLowerCase() === qbDifficultyFilter.toLowerCase()
    );
  }, [resource, qbDifficultyFilter]);

  return (
    <div className="resources-page">
      <Sidebar activeItem="Resources" variant="mock-history-sidebar" />

      <main className="resources-main" ref={mainScrollRef}>
        {/* TOP BAR */}
        <header className="resources-topbar">
          <div />
          <div className="resources-topbar-right">
            <button
              type="button"
              className="resources-bell"
              aria-label="Notifications"
            >
              ♧
            </button>
            <div className="resources-streak">
              <span>Current streak</span>
              <strong>
                {streak} {streak === 1 ? "day" : "days"} 🔥
              </strong>
            </div>
          </div>
        </header>

        <section className="resource-detail-content">
          {/* TOP NAVIGATION & ACTIONS */}
          <div className="rd-top-nav">
            <button
              type="button"
              className="rd-back-btn"
              onClick={() => navigate("/resources")}
            >
              ← Back to Resources
            </button>

            {resource && (
              <div className="rd-top-actions">
                <button
                  type="button"
                  className={`rd-action-btn ${isResourceBookmarked ? "active" : ""}`}
                  onClick={() =>
                    handleToggleBookmark({
                      targetType: "resource",
                      title: resource.title,
                    })
                  }
                >
                  {isResourceBookmarked ? "★ Bookmarked Resource" : "☆ Bookmark Resource"}
                </button>

                <button
                  type="button"
                  className={`rd-action-btn ${userProgress.completed ? "gold" : ""}`}
                  onClick={() =>
                    handleProgressAction({
                      action: userProgress.completed
                        ? "reset_resource"
                        : "complete_resource",
                    })
                  }
                >
                  {userProgress.completed
                    ? "✓ Resource Completed (Reset)"
                    : "Mark Entire Resource Completed"}
                </button>
              </div>
            )}
          </div>

          {loading && (
            <div className="resources-empty">
              <span>◈</span>
              <h3>Loading preparation resource...</h3>
              <p>Preparing chapters, code examples, and study progress.</p>
            </div>
          )}

          {!loading && error && (
            <div className="resources-empty">
              <span>◇</span>
              <h3>{error}</h3>
              <p>Return to the Resources library and select a valid guide.</p>
            </div>
          )}

          {!loading && resource && activeChapter && (
            <>
              {/* HERO OVERVIEW */}
              <header className="rd-hero">
                <div className="rd-hero-left">
                  <div className="rd-badges">
                    <span className="rd-badge">{resource.category}</span>
                    <span className="rd-badge">{resource.type}</span>
                    <span className="rd-badge muted">
                      Difficulty: {resource.level}
                    </span>
                    <span className="rd-badge muted">
                      Study Time: {resource.time} ({resource.estimatedHours || "Full Guide"})
                    </span>
                    <span className="rd-badge muted">
                      {chapters.length} Chapters
                    </span>
                  </div>

                  <h1>{resource.title}</h1>
                  <p>{resource.overview || resource.description}</p>
                </div>

                <div className="rd-hero-right">
                  <div className="rd-progress-top">
                    <span>LEARNING PROGRESS</span>
                    <strong>{userProgress.progressPercent || 0}%</strong>
                  </div>
                  <div className="rd-progress-bar">
                    <div
                      className="rd-progress-fill"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(0, userProgress.progressPercent || 0)
                        )}%`,
                      }}
                    />
                  </div>
                  <span className="rd-progress-sub">
                    {(userProgress.completedChapterIds || []).length} of{" "}
                    {chapters.length} chapters completed
                  </span>
                </div>
              </header>

              {/* MODE TABS */}
              <nav className="rd-mode-tabs" aria-label="Resource workspace tabs">
                <button
                  type="button"
                  className={`rd-mode-tab ${activeTab === "study" ? "active" : ""}`}
                  onClick={() => setActiveTab("study")}
                >
                  📖 Chapter Study Guide
                </button>
                <button
                  type="button"
                  className={`rd-mode-tab ${activeTab === "quiz" ? "active" : ""}`}
                  onClick={() => setActiveTab("quiz")}
                >
                  ⚡ Chapter Mastery Quiz ({activeChapter.quiz?.questions?.length || 0})
                </button>
                <button
                  type="button"
                  className={`rd-mode-tab ${
                    activeTab === "questionBank" ? "active" : ""
                  }`}
                  onClick={() => setActiveTab("questionBank")}
                >
                  🎯 Interview Question Bank ({resource.questionBank?.length || 0})
                </button>
                <button
                  type="button"
                  className={`rd-mode-tab ${activeTab === "tutor" ? "active" : ""}`}
                  onClick={() => setActiveTab("tutor")}
                >
                  🤖 AI Resource Tutor
                </button>
                <button
                  type="button"
                  className={`rd-mode-tab ${activeTab === "notes" ? "active" : ""}`}
                  onClick={() => setActiveTab("notes")}
                >
                  📝 Bookmarks & Notes ({bookmarks.length + notes.length})
                </button>
              </nav>

              {/* TWO-COLUMN WORKSPACE */}
              <div className="rd-workspace">
                {/* LEFT CHAPTER & TOPIC NAVIGATION */}
                <aside className="rd-chapter-sidebar">
                  <div className="rd-sidebar-heading">
                    <span>CHAPTERS ({chapters.length})</span>
                    <span>
                      {(userProgress.completedChapterIds || []).length}/{chapters.length}
                    </span>
                  </div>

                  <div className="rd-chapter-list">
                    {chapters.map((ch) => {
                      const isDone = (
                        userProgress.completedChapterIds || []
                      ).includes(ch.chapterId);
                      const isCurrent = ch.chapterId === activeChapter.chapterId;

                      return (
                        <div key={ch.chapterId}>
                          <button
                            type="button"
                            className={`rd-chapter-item ${isCurrent ? "active" : ""}`}
                            onClick={() => handleSelectChapter(ch.chapterId)}
                          >
                            <div className="rd-chapter-item-top">
                              <span className="rd-chapter-num">
                                CH {String(ch.number).padStart(2, "0")} ·{" "}
                                {ch.estimatedMinutes || 35}m
                              </span>
                              {isDone && (
                                <span className="rd-chapter-check">✓ DONE</span>
                              )}
                            </div>
                            <span className="rd-chapter-title">{ch.title}</span>
                          </button>

                          {isCurrent &&
                            Array.isArray(ch.topics) &&
                            ch.topics.length > 0 && (
                              <div className="rd-topic-nav-list">
                                {ch.topics.map((t) => {
                                  const topicDone = (
                                    userProgress.completedTopicIds || []
                                  ).includes(t.topicId);
                                  return (
                                    <button
                                      key={t.topicId}
                                      type="button"
                                      className="rd-topic-jump"
                                      onClick={() => scrollToTopic(t.topicId)}
                                    >
                                      {topicDone ? "✓ " : "· "}
                                      {t.title}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                </aside>

                {/* RIGHT MAIN CONTENT AREA */}
                <div className="rd-main-panel">
                  {/* ACTIVE CHAPTER HEADER */}
                  <div className="rd-chapter-header-card">
                    <div className="rd-chapter-header-top">
                      <div>
                        <span className="rd-badge">
                          CHAPTER {activeChapter.number} OF {chapters.length} ·{" "}
                          {activeChapter.estimatedMinutes || 35} MIN READ
                        </span>
                        <h2>{activeChapter.title}</h2>
                      </div>

                      <div className="rd-top-actions">
                        <button
                          type="button"
                          className={`rd-action-btn ${
                            isChapterBookmarked ? "active" : ""
                          }`}
                          onClick={() =>
                            handleToggleBookmark({
                              chapterId: activeChapter.chapterId,
                              targetType: "chapter",
                              title: `${resource.title} — ${activeChapter.title}`,
                            })
                          }
                        >
                          {isChapterBookmarked ? "★ Bookmarked" : "☆ Bookmark Chapter"}
                        </button>

                        <button
                          type="button"
                          className={`rd-action-btn ${
                            isChapterCompleted ? "gold" : ""
                          }`}
                          onClick={() =>
                            handleProgressAction({
                              chapterId: activeChapter.chapterId,
                              action: "toggle_chapter",
                            })
                          }
                        >
                          {isChapterCompleted
                            ? "✓ Chapter Completed"
                            : "Mark Chapter Completed"}
                        </button>
                      </div>
                    </div>

                    <p className="rd-chapter-summary">{activeChapter.summary}</p>

                    {Array.isArray(activeChapter.revisionSummary) &&
                      activeChapter.revisionSummary.length > 0 && (
                        <div className="rd-revision-box">
                          <h4>Quick Revision Key Takeaways</h4>
                          <ul>
                            {activeChapter.revisionSummary.map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>

                  {/* TAB 1: STUDY GUIDE */}
                  {activeTab === "study" && (
                    <>
                      {(activeChapter.topics || []).map((topic, tIdx) => {
                        const isTopicCompleted = (
                          userProgress.completedTopicIds || []
                        ).includes(topic.topicId);
                        const isTopicBookmarked = bookmarks.some(
                          (b) =>
                            b.targetType === "topic" &&
                            b.topicId === topic.topicId
                        );

                        return (
                          <article
                            key={topic.topicId || tIdx}
                            id={`topic-${topic.topicId}`}
                            className="rd-topic-card"
                          >
                            <div className="rd-topic-card-header">
                              <div>
                                <span className="rd-section-label">
                                  TOPIC {tIdx + 1} OF {activeChapter.topics.length}
                                  {topic.difficulty ? ` · ${topic.difficulty}` : ""}
                                </span>
                                <h3>{topic.title}</h3>
                              </div>

                              <div className="rd-top-actions">
                                <button
                                  type="button"
                                  className={`rd-action-btn ${
                                    isTopicBookmarked ? "active" : ""
                                  }`}
                                  onClick={() =>
                                    handleToggleBookmark({
                                      chapterId: activeChapter.chapterId,
                                      topicId: topic.topicId,
                                      targetType: "topic",
                                      title: `${resource.title} — ${topic.title}`,
                                    })
                                  }
                                >
                                  {isTopicBookmarked ? "★ Saved" : "☆ Save Topic"}
                                </button>

                                <button
                                  type="button"
                                  className={`rd-action-btn ${
                                    isTopicCompleted ? "gold" : ""
                                  }`}
                                  onClick={() =>
                                    handleProgressAction({
                                      chapterId: activeChapter.chapterId,
                                      topicId: topic.topicId,
                                      action: "toggle_topic",
                                    })
                                  }
                                >
                                  {isTopicCompleted
                                    ? "✓ Topic Completed"
                                    : "Complete Topic"}
                                </button>
                              </div>
                            </div>

                            {/* DEFINITION */}
                            {topic.definition && (
                              <div className="rd-section-block">
                                <span className="rd-section-label">
                                  Concept Definition
                                </span>
                                <p className="rd-section-text">{topic.definition}</p>
                              </div>
                            )}

                            {/* INTUITION */}
                            {topic.intuition && (
                              <div className="rd-section-block">
                                <span className="rd-section-label">
                                  Why It Matters & Core Intuition
                                </span>
                                <p className="rd-section-text">{topic.intuition}</p>
                              </div>
                            )}

                            {/* DETAILED EXPLANATION / ARCHITECTURE */}
                            {topic.explanation && (
                              <div className="rd-section-block">
                                <span className="rd-section-label">
                                  Step-by-Step Technical Breakdown
                                </span>
                                <p className="rd-section-text">{topic.explanation}</p>
                              </div>
                            )}

                            {/* CODE EXAMPLE */}
                            {topic.codeExample && (
                              <div className="rd-code-container">
                                <div className="rd-code-header">
                                  <span>
                                    IMPLEMENTATION EXAMPLE (
                                    {(topic.codeLanguage || "JAVA").toUpperCase()})
                                  </span>
                                  <button
                                    type="button"
                                    className="rd-copy-btn"
                                    onClick={() =>
                                      handleCopyCode(topic.topicId, topic.codeExample)
                                    }
                                  >
                                    {copiedTopicId === topic.topicId
                                      ? "Copied ✓"
                                      : "Copy Code"}
                                  </button>
                                </div>
                                <pre className="rd-code-pre">
                                  <code>{topic.codeExample}</code>
                                </pre>
                              </div>
                            )}

                            {/* TIME & SPACE COMPLEXITY */}
                            {(topic.timeComplexity || topic.spaceComplexity) && (
                              <div className="rd-complexity-grid">
                                <div className="rd-complexity-box">
                                  <span>TIME COMPLEXITY / PERFORMANCE</span>
                                  <strong>{topic.timeComplexity || "Optimal"}</strong>
                                </div>
                                <div className="rd-complexity-box">
                                  <span>SPACE COMPLEXITY / STORAGE</span>
                                  <strong>{topic.spaceComplexity || "O(1)"}</strong>
                                </div>
                              </div>
                            )}

                            {/* COMMON MISTAKES */}
                            {Array.isArray(topic.commonMistakes) &&
                              topic.commonMistakes.length > 0 && (
                                <div className="rd-section-block">
                                  <span className="rd-section-label">
                                    Common Interview Mistakes & Edge Cases
                                  </span>
                                  <ul className="rd-mistakes-list">
                                    {topic.commonMistakes.map((m, idx) => (
                                      <li key={idx}>{m}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                            {/* INTERVIEW QUESTIONS & MODEL ANSWERS */}
                            {Array.isArray(topic.interviewQuestions) &&
                              topic.interviewQuestions.length > 0 && (
                                <div className="rd-section-block">
                                  <span className="rd-section-label">
                                    High-Frequency Interview Questions & Model Answers
                                  </span>
                                  {topic.interviewQuestions.map((qa, idx) => (
                                    <div key={idx} className="rd-qa-item">
                                      <p className="rd-qa-q">Q: {qa.question}</p>
                                      <p className="rd-qa-a">A: {qa.answer}</p>
                                    </div>
                                  ))}
                                </div>
                              )}

                            {/* VERIFIED PRACTICE PROBLEMS */}
                            {Array.isArray(topic.practiceProblems) &&
                              topic.practiceProblems.length > 0 && (
                                <div className="rd-section-block">
                                  <span className="rd-section-label">
                                    Verified Practice Problems & Exercises
                                  </span>
                                  <div className="rd-practice-grid">
                                    {topic.practiceProblems.map((prob, idx) => (
                                      <a
                                        key={idx}
                                        href={prob.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="rd-practice-link"
                                      >
                                        <span>
                                          {prob.title}{" "}
                                          <small style={{ color: "#8e897f" }}>
                                            ({prob.difficulty})
                                          </small>
                                        </span>
                                        <span>↗</span>
                                      </a>
                                    ))}
                                  </div>
                                </div>
                              )}
                          </article>
                        );
                      })}
                    </>
                  )}

                  {/* TAB 2: CHAPTER MASTERY QUIZ */}
                  {activeTab === "quiz" && activeChapter.quiz && (
                    <section className="rd-quiz-card">
                      <div className="rd-chapter-header-top">
                        <div>
                          <span className="rd-section-label">
                            INTERACTIVE CHAPTER ASSESSMENT
                          </span>
                          <h3 style={{ color: "#f0eee7", margin: "4px 0" }}>
                            {activeChapter.quiz.title}
                          </h3>
                        </div>
                        {quizResult && (
                          <span className="rd-badge">
                            Score: {quizResult.score}% ({quizResult.correctCount}/
                            {quizResult.totalQuestions})
                            {quizResult.improvementDelta !== null
                              ? ` · ${
                                  quizResult.improvementDelta >= 0 ? "+" : ""
                                }${quizResult.improvementDelta}% vs last`
                              : ""}
                          </span>
                        )}
                      </div>

                      {(activeChapter.quiz.questions || []).map((q, qIdx) => {
                        const graded = quizResult?.results?.find(
                          (r) => r.questionId === q.id
                        );
                        return (
                          <div key={q.id} className="rd-quiz-q-box">
                            <p className="rd-qa-q">
                              {qIdx + 1}. {q.prompt}
                            </p>
                            <div className="rd-quiz-options">
                              {q.options.map((opt, optIdx) => {
                                const isSelected = quizSelections[q.id] === optIdx;
                                let statusClass = "";
                                if (graded) {
                                  if (optIdx === graded.correctIndex) {
                                    statusClass = "correct";
                                  } else if (isSelected && !graded.isCorrect) {
                                    statusClass = "wrong";
                                  }
                                } else if (isSelected) {
                                  statusClass = "selected";
                                }

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    className={`rd-quiz-opt ${statusClass}`}
                                    onClick={() =>
                                      setQuizSelections((prev) => ({
                                        ...prev,
                                        [q.id]: optIdx,
                                      }))
                                    }
                                  >
                                    {String.fromCharCode(65 + optIdx)}. {opt}
                                  </button>
                                );
                              })}
                            </div>

                            {graded && (
                              <div className="rd-revision-box">
                                <h4>
                                  {graded.isCorrect
                                    ? "✓ Correct"
                                    : "✗ Review Explanation"}
                                </h4>
                                <p className="rd-qa-a">{graded.explanation}</p>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      <div className="rd-top-actions">
                        <button
                          type="button"
                          className="rd-action-btn gold"
                          disabled={quizSubmitting}
                          onClick={handleSubmitQuiz}
                        >
                          {quizSubmitting
                            ? "Grading Quiz..."
                            : "Submit Quiz Answers"}
                        </button>
                        {quizResult && (
                          <button
                            type="button"
                            className="rd-action-btn"
                            onClick={() => {
                              setQuizResult(null);
                              setQuizSelections({});
                            }}
                          >
                            Retake Quiz
                          </button>
                        )}
                      </div>

                      {quizResult?.weakTopics?.length > 0 && (
                        <div className="rd-revision-box">
                          <h4>Topics Recommended for Revision</h4>
                          <p className="rd-qa-a">
                            {quizResult.weakTopics.join(" · ")}
                          </p>
                        </div>
                      )}

                      {quizAttempts.length > 0 && (
                        <div className="rd-section-block">
                          <span className="rd-section-label">
                            Recent Quiz History in This Resource
                          </span>
                          {quizAttempts.slice(0, 5).map((att) => (
                            <div key={att.attemptId} className="rd-qa-item">
                              <p className="rd-qa-a">
                                <strong>{att.score}%</strong> ({att.correctCount}/
                                {att.totalQuestions} correct) · Chapter:{" "}
                                {att.chapterId} ·{" "}
                                {new Date(att.submittedAt).toLocaleDateString()}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {/* TAB 3: INTERVIEW QUESTION BANK */}
                  {activeTab === "questionBank" && (
                    <section className="rd-quiz-card">
                      <div className="rd-chapter-header-top">
                        <div>
                          <span className="rd-section-label">
                            CURATED INTERVIEW QUESTION BANK
                          </span>
                          <h3 style={{ color: "#f0eee7", margin: "4px 0" }}>
                            Practice Questions & Answer Evaluator
                          </h3>
                        </div>

                        <div className="rd-top-actions">
                          {["All", "Beginner", "Intermediate", "Advanced"].map(
                            (level) => (
                              <button
                                key={level}
                                type="button"
                                className={`rd-action-btn ${
                                  qbDifficultyFilter === level ? "active" : ""
                                }`}
                                onClick={() => setQbDifficultyFilter(level)}
                              >
                                {level}
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            className="rd-action-btn gold"
                            onClick={() => navigate("/interview/setup")}
                          >
                            Practice Live in Mock Studio →
                          </button>
                        </div>
                      </div>

                      {filteredQuestionBank.map((qb) => {
                        const qId = qb.questionId || qb.id;
                        const evalRes = practiceEvaluations[qId];
                        const isSampleOpen = Boolean(revealedSampleIds[qId]);

                        return (
                          <div key={qId} className="rd-quiz-q-box">
                            <div className="rd-badges">
                              <span className="rd-badge">{qb.difficulty}</span>
                              <span className="rd-badge muted">{qb.topic}</span>
                            </div>

                            <p className="rd-qa-q">{qb.question}</p>

                            <div className="rd-section-block" style={{ marginTop: 8 }}>
                              <textarea
                                className="rd-textarea"
                                placeholder="Write your structured interview response here to evaluate key concepts..."
                                value={practiceDrafts[qId] || ""}
                                onChange={(e) =>
                                  setPracticeDrafts((prev) => ({
                                    ...prev,
                                    [qId]: e.target.value,
                                  }))
                                }
                              />
                              <div className="rd-top-actions" style={{ marginTop: 6 }}>
                                <button
                                  type="button"
                                  className="rd-action-btn gold"
                                  disabled={evaluatingQuestionId === qId}
                                  onClick={() => handleEvaluatePracticeAnswer(qId)}
                                >
                                  {evaluatingQuestionId === qId
                                    ? "Evaluating..."
                                    : "Evaluate My Answer"}
                                </button>
                                <button
                                  type="button"
                                  className="rd-action-btn"
                                  onClick={() =>
                                    setRevealedSampleIds((prev) => ({
                                      ...prev,
                                      [qId]: !prev[qId],
                                    }))
                                  }
                                >
                                  {isSampleOpen
                                    ? "Hide Sample Answer"
                                    : "Show Model Answer & Follow-Ups"}
                                </button>
                              </div>
                            </div>

                            {evalRes && !evalRes.error && (
                              <div className="rd-revision-box">
                                <h4>
                                  Practice Score: {evalRes.score}% ·{" "}
                                  {evalRes.matchedConcepts?.length || 0} Core Concepts
                                  Matched
                                </h4>
                                <p className="rd-qa-a">{evalRes.feedback}</p>
                              </div>
                            )}

                            {isSampleOpen && (
                              <div className="rd-revision-box">
                                <h4>Model Interview Answer</h4>
                                <p className="rd-qa-a">{qb.sampleAnswer}</p>
                                {qb.followUpQuestions?.length > 0 && (
                                  <div style={{ marginTop: 8 }}>
                                    <h4>Follow-Up Questions</h4>
                                    <ul>
                                      {qb.followUpQuestions.map((fq, i) => (
                                        <li key={i}>{fq}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </section>
                  )}

                  {/* TAB 4: AI RESOURCE TUTOR */}
                  {activeTab === "tutor" && (
                    <section className="rd-quiz-card">
                      <div>
                        <span className="rd-section-label">
                          CONTEXTUAL CHAPTER AI MENTOR
                        </span>
                        <h3 style={{ color: "#f0eee7", margin: "4px 0" }}>
                          AI Resource Tutor — {activeChapter.title}
                        </h3>
                        <p className="rd-chapter-summary">
                          Ask a question about {activeChapter.title} or click a quick
                          action below for chapter-grounded explanations, examples, and
                          complexity analysis.
                        </p>
                      </div>

                      <div className="rd-prompt-chips">
                        {TUTOR_QUICK_PROMPTS.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            className="rd-action-btn"
                            disabled={tutorLoading}
                            onClick={() => handleAskTutor(chip)}
                          >
                            ✦ {chip}
                          </button>
                        ))}
                      </div>

                      <div className="rd-section-block">
                        <textarea
                          className="rd-textarea"
                          placeholder={`Ask anything about ${activeChapter.title}...`}
                          value={tutorQuestion}
                          onChange={(e) => setTutorQuestion(e.target.value)}
                        />
                        <div>
                          <button
                            type="button"
                            className="rd-action-btn gold"
                            disabled={tutorLoading || !tutorQuestion.trim()}
                            onClick={() => handleAskTutor()}
                          >
                            {tutorLoading ? "Generating Explanation..." : "Ask AI Tutor"}
                          </button>
                        </div>
                      </div>

                      {tutorError && (
                        <p style={{ color: "#e06c6c", fontSize: "9.5px" }}>
                          {tutorError}
                        </p>
                      )}

                      <div className="rd-section-block">
                        {tutorHistory
                          .slice()
                          .reverse()
                          .map((item, idx) => (
                            <div key={idx} className="rd-qa-item">
                              <p className="rd-qa-q">You: {item.question}</p>
                              <p
                                className="rd-section-text"
                                style={{ marginTop: 6 }}
                              >
                                {item.answer}
                              </p>
                            </div>
                          ))}
                      </div>
                    </section>
                  )}

                  {/* TAB 5: BOOKMARKS & PERSONAL NOTES */}
                  {activeTab === "notes" && (
                    <section className="rd-quiz-card">
                      <div>
                        <span className="rd-section-label">
                          PERSONAL STUDY NOTEBOOK
                        </span>
                        <h3 style={{ color: "#f0eee7", margin: "4px 0" }}>
                          Saved Bookmarks & Private Revision Notes
                        </h3>
                      </div>

                      <form onSubmit={handleSaveNote} className="rd-section-block">
                        <div className="rd-top-actions">
                          {["chapter", "topic", "concept", "question"].map((tType) => (
                            <button
                              key={tType}
                              type="button"
                              className={`rd-action-btn ${
                                noteTargetType === tType ? "active" : ""
                              }`}
                              onClick={() => setNoteTargetType(tType)}
                            >
                              Tag: {tType}
                            </button>
                          ))}
                        </div>

                        <input
                          type="text"
                          className="rd-input"
                          placeholder={`Note title (e.g., ${activeChapter.title} takeaways)`}
                          value={noteTitle}
                          onChange={(e) => setNoteTitle(e.target.value)}
                        />

                        <textarea
                          className="rd-textarea"
                          placeholder="Write your revision notes, key formulas, or edge cases..."
                          value={noteContent}
                          onChange={(e) => setNoteContent(e.target.value)}
                        />

                        <div className="rd-top-actions">
                          <button type="submit" className="rd-action-btn gold">
                            {editingNoteId ? "Update Note" : "Save Note"}
                          </button>
                          {editingNoteId && (
                            <button
                              type="button"
                              className="rd-action-btn"
                              onClick={() => {
                                setEditingNoteId(null);
                                setNoteTitle("");
                                setNoteContent("");
                              }}
                            >
                              Cancel Edit
                            </button>
                          )}
                          {noteStatusMsg && (
                            <span style={{ color: "#c9a24b", fontSize: "9px" }}>
                              {noteStatusMsg}
                            </span>
                          )}
                        </div>
                      </form>

                      {notes.length > 0 && (
                        <div className="rd-section-block">
                          <span className="rd-section-label">
                            Saved Notes for {resource.title} ({notes.length})
                          </span>
                          {notes.map((n) => (
                            <div key={n.noteId} className="rd-qa-item">
                              <div className="rd-chapter-header-top">
                                <p className="rd-qa-q">
                                  [{n.targetType?.toUpperCase()}] {n.title}
                                </p>
                                <div className="rd-top-actions">
                                  <button
                                    type="button"
                                    className="rd-action-btn"
                                    onClick={() => {
                                      setEditingNoteId(n.noteId);
                                      setNoteTitle(n.title);
                                      setNoteContent(n.content);
                                    }}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="rd-action-btn"
                                    onClick={() => handleDeleteNote(n.noteId)}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                              <p className="rd-section-text">{n.content}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {bookmarks.length > 0 && (
                        <div className="rd-section-block">
                          <span className="rd-section-label">
                            Saved Bookmarks ({bookmarks.length})
                          </span>
                          {bookmarks.map((bm) => (
                            <div key={bm.bookmarkId} className="rd-qa-item">
                              <div className="rd-chapter-header-top">
                                <span className="rd-qa-q">
                                  ★ {bm.title} ({bm.targetType})
                                </span>
                                {bm.chapterId && (
                                  <button
                                    type="button"
                                    className="rd-action-btn"
                                    onClick={() => {
                                      handleSelectChapter(bm.chapterId);
                                      setActiveTab("study");
                                    }}
                                  >
                                    Jump to Chapter →
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {/* PREVIOUS / NEXT CHAPTER FOOTER NAVIGATION */}
                  <footer className="rd-chapter-footer-nav">
                    <button
                      type="button"
                      className="rd-action-btn"
                      disabled={activeChapterIndex <= 0}
                      onClick={() =>
                        activeChapterIndex > 0 &&
                        handleSelectChapter(
                          chapters[activeChapterIndex - 1].chapterId
                        )
                      }
                    >
                      ← Previous Chapter
                    </button>

                    <button
                      type="button"
                      className={`rd-action-btn ${
                        isChapterCompleted ? "gold" : ""
                      }`}
                      onClick={() =>
                        handleProgressAction({
                          chapterId: activeChapter.chapterId,
                          action: "toggle_chapter",
                        })
                      }
                    >
                      {isChapterCompleted
                        ? "✓ Chapter Completed"
                        : "Mark Chapter Completed"}
                    </button>

                    <button
                      type="button"
                      className="rd-action-btn gold"
                      disabled={activeChapterIndex >= chapters.length - 1}
                      onClick={() =>
                        activeChapterIndex < chapters.length - 1 &&
                        handleSelectChapter(
                          chapters[activeChapterIndex + 1].chapterId
                        )
                      }
                    >
                      Next Chapter →
                    </button>
                  </footer>

                  {/* VERIFIED EXTERNAL REFERENCE LINKS */}
                  {Array.isArray(resource.externalReferences) &&
                    resource.externalReferences.length > 0 && (
                      <section className="rd-chapter-header-card">
                        <span className="rd-section-label">
                          OFFICIAL DOCUMENTATION & VERIFIED EXTERNAL REFERENCES
                        </span>
                        <div className="rd-practice-grid" style={{ marginTop: 8 }}>
                          {resource.externalReferences.map((ref, idx) => (
                            <a
                              key={idx}
                              href={ref.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rd-practice-link"
                            >
                              <span>
                                {ref.title}{" "}
                                <small style={{ color: "#8e897f" }}>
                                  ({ref.source})
                                </small>
                              </span>
                              <span>↗</span>
                            </a>
                          ))}
                        </div>
                      </section>
                    )}
                </div>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
