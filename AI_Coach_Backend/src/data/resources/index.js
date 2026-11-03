import { dsaResource } from "./dsaResource.js";
import { systemDesignResource } from "./systemDesignResource.js";
import { frontendResource } from "./frontendResource.js";
import { backendResource } from "./backendResource.js";
import { playbookResource } from "./playbookResource.js";
import { patternsResource } from "./patternsResource.js";

export const RESOURCE_CATEGORIES = [
  "All Resources",
  "DSA",
  "System Design",
  "Frontend",
  "Backend",
  "Interview Prep",
];

function buildDeterministicChapterQuiz(resource, chapter) {
  const quizId = `${chapter.chapterId}-quiz`;
  if (chapter.quiz && Array.isArray(chapter.quiz.questions) && chapter.quiz.questions.length > 0) {
    return {
      quizId: chapter.quiz.quizId || quizId,
      title: chapter.quiz.title || `${chapter.title} Quiz`,
      questions: chapter.quiz.questions.map((q, idx) => ({
        id: q.id || `${quizId}-q${idx + 1}`,
        type: q.type || "conceptual",
        prompt: q.prompt || q.question,
        options: q.options,
        correctIndex: typeof q.correctIndex === "number" ? q.correctIndex : 0,
        topic: q.topic || chapter.title,
        explanation: q.explanation || "",
      })),
    };
  }

  const questions = [];
  const topics = Array.isArray(chapter.topics) ? chapter.topics : [];

  topics.slice(0, 4).forEach((t, idx) => {
    const firstMistake =
      Array.isArray(t.commonMistakes) && t.commonMistakes.length > 0
        ? t.commonMistakes[0]
        : "Skipping edge-case validation and complexity bounds before coding.";
    const firstQA =
      Array.isArray(t.interviewQuestions) && t.interviewQuestions.length > 0
        ? t.interviewQuestions[0]
        : null;

    if (t.timeComplexity) {
      const correctComp = t.timeComplexity;
      const distractors = [
        "O(n^3) exponential brute-force scan",
        "O(2^n) unmemoized recursion with full state duplication",
        "O(n!) permutation enumeration without pruning",
      ].filter((d) => d !== correctComp);

      const options = [correctComp, ...distractors.slice(0, 3)];
      questions.push({
        id: `${quizId}-q${questions.length + 1}`,
        type: "complexity",
        prompt: `What is the target time complexity profile for ${t.title}?`,
        options,
        correctIndex: 0,
        topic: t.title,
        explanation: `Correct complexity for ${t.title}: ${correctComp}. Space complexity: ${
          t.spaceComplexity || "Optimal auxiliary space"
        }.`,
      });
    }

    if (firstQA) {
      const conciseCorrect =
        firstQA.answer.length > 220 ? `${firstQA.answer.slice(0, 217)}...` : firstQA.answer;
      const options = [
        conciseCorrect,
        `By ignoring ${t.title} invariants and relying on unindexed linear scans in production.`,
        `By disabling concurrency controls and hardcoding static memory buffers regardless of load.`,
        `By deferring all validation to the client browser without server-side or algorithmic guarantees.`,
      ];
      questions.push({
        id: `${quizId}-q${questions.length + 1}`,
        type: "interview-scenario",
        prompt: firstQA.question,
        options,
        correctIndex: 0,
        topic: t.title,
        explanation: firstQA.answer,
      });
    } else {
      questions.push({
        id: `${quizId}-q${questions.length + 1}`,
        type: "pitfall",
        prompt: `Which of the following is a critical interview pitfall to avoid when working with ${t.title}?`,
        options: [
          firstMistake,
          "Clarifying input constraints and edge cases with the interviewer before writing code.",
          "Analyzing both time and auxiliary space complexity after implementing the solution.",
          "Writing modular, testable helper functions with clear variable names.",
        ],
        correctIndex: 0,
        topic: t.title,
        explanation: `Common pitfall in ${t.title}: ${firstMistake} Core principle: ${t.intuition || t.definition}`,
      });
    }
  });

  return {
    quizId,
    title: `${chapter.title} Mastery Quiz`,
    questions: questions.slice(0, 5),
  };
}

function normalizeResource(rawResource) {
  const defaultRefs = [
    {
      title: "LeetCode Problem Set & Patterns",
      url: "https://leetcode.com/problemset/",
      source: "LeetCode",
    },
    {
      title: "Oracle Java SE 21 API Specification",
      url: "https://docs.oracle.com/en/java/javase/21/docs/api/",
      source: "Official Java Documentation",
    },
  ];

  const chapters = (rawResource.chapters || []).map((ch, idx) => {
    const normalizedChapter = {
      ...ch,
      chapterId: ch.chapterId || `${rawResource.slug}-ch-${idx + 1}`,
      number: ch.number || idx + 1,
      estimatedMinutes: ch.estimatedMinutes || 35,
      revisionSummary: Array.isArray(ch.revisionSummary)
        ? ch.revisionSummary
        : [ch.summary || ch.title],
      topics: (ch.topics || []).map((t, tIdx) => ({
        ...t,
        topicId: t.topicId || `${ch.chapterId || rawResource.slug}-t-${tIdx + 1}`,
        codeLanguage: t.codeLanguage || "java",
        commonMistakes: Array.isArray(t.commonMistakes) ? t.commonMistakes : [],
        interviewQuestions: Array.isArray(t.interviewQuestions) ? t.interviewQuestions : [],
        practiceProblems: Array.isArray(t.practiceProblems) ? t.practiceProblems : [],
      })),
    };
    normalizedChapter.quiz = buildDeterministicChapterQuiz(rawResource, normalizedChapter);
    return normalizedChapter;
  });

  const questionBank = (rawResource.questionBank || []).map((q, idx) => ({
    ...q,
    questionId: q.questionId || q.id || `${rawResource.slug}-qb-${idx + 1}`,
    id: q.id || q.questionId || `${rawResource.slug}-qb-${idx + 1}`,
    difficulty: q.difficulty || "Intermediate",
    topic: q.topic || rawResource.title,
    question: q.question,
    sampleAnswer: q.sampleAnswer || q.explanation || "",
    explanation: q.explanation || q.sampleAnswer || "",
    expectedConcepts: Array.isArray(q.expectedConcepts)
      ? q.expectedConcepts
      : Array.isArray(q.keyConcepts)
      ? q.keyConcepts
      : [],
    followUpQuestions: Array.isArray(q.followUpQuestions) ? q.followUpQuestions : [],
  }));

  return {
    ...rawResource,
    externalReferences:
      Array.isArray(rawResource.externalReferences) && rawResource.externalReferences.length > 0
        ? rawResource.externalReferences
        : defaultRefs,
    chapters,
    questionBank,
  };
}

export const ALL_RESOURCES = [
  dsaResource,
  systemDesignResource,
  frontendResource,
  backendResource,
  playbookResource,
  patternsResource,
].map(normalizeResource);

export function getResourceBySlugOrId(identifier) {
  if (identifier === null || identifier === undefined) return null;
  const raw = String(identifier).trim().toLowerCase();
  const numId = Number(raw);
  return (
    ALL_RESOURCES.find(
      (r) =>
        r.slug.toLowerCase() === raw ||
        (Number.isFinite(numId) && r.id === numId) ||
        r.title.toLowerCase() === raw
    ) || null
  );
}

export function getChapterById(resource, chapterId) {
  if (!resource || !Array.isArray(resource.chapters)) return null;
  if (!chapterId) return resource.chapters[0] || null;
  const clean = String(chapterId).trim().toLowerCase();
  return (
    resource.chapters.find(
      (ch) =>
        ch.chapterId.toLowerCase() === clean ||
        `ch-${ch.number}` === clean ||
        String(ch.number) === clean
    ) || null
  );
}

export function getQuizById(quizId) {
  if (!quizId) return null;
  const clean = String(quizId).trim().toLowerCase();
  for (const resource of ALL_RESOURCES) {
    for (const chapter of resource.chapters) {
      if (
        chapter.quiz &&
        (chapter.quiz.quizId.toLowerCase() === clean ||
          chapter.chapterId.toLowerCase() === clean)
      ) {
        return {
          resource,
          chapter,
          quiz: chapter.quiz,
        };
      }
    }
  }
  return null;
}

export function getResourceCatalogSummary(resource) {
  const totalChapters = resource.chapters.length;
  const totalTopics = resource.chapters.reduce(
    (sum, ch) => sum + (Array.isArray(ch.topics) ? ch.topics.length : 0),
    0
  );
  const totalPracticeProblems = resource.chapters.reduce(
    (sum, ch) =>
      sum +
      (ch.topics || []).reduce(
        (tSum, t) => tSum + (Array.isArray(t.practiceProblems) ? t.practiceProblems.length : 0),
        0
      ),
    0
  );

  return {
    id: resource.id,
    slug: resource.slug,
    category: resource.category,
    type: resource.type,
    title: resource.title,
    description: resource.description,
    topics: resource.topics,
    level: resource.level,
    time: resource.time,
    estimatedHours: resource.estimatedHours,
    icon: resource.icon,
    tags: resource.tags || [],
    totalChapters,
    totalTopics,
    totalPracticeProblems,
    chapterTitles: resource.chapters.map((ch) => ({
      chapterId: ch.chapterId,
      number: ch.number,
      title: ch.title,
      topicTitles: (ch.topics || []).map((t) => t.title),
    })),
  };
}

export function matchesResourceSearch(resource, searchQuery) {
  if (!searchQuery || !String(searchQuery).trim()) return true;
  const terms = String(searchQuery)
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const searchableParts = [
    resource.title,
    resource.description,
    resource.category,
    resource.type,
    resource.topics,
    resource.level,
    ...(resource.tags || []),
    ...(resource.keywords || []),
  ];

  for (const ch of resource.chapters || []) {
    searchableParts.push(ch.title, ch.summary);
    for (const t of ch.topics || []) {
      searchableParts.push(t.title, t.definition, t.whenToRecognize);
    }
  }

  const haystack = searchableParts.filter(Boolean).join(" ").toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

export function findBestResourceAndChapterForTopic(topicText) {
  const raw = String(topicText || "").trim().toLowerCase();
  if (!raw) {
    return {
      resourceSlug: "data-structures-and-algorithms",
      resourceTitle: "Data Structures & Algorithms",
      chapterId: "dsa-ch-1",
      chapterTitle: "Chapter 1 — Complexity Analysis",
      label: "Data Structures & Algorithms",
    };
  }

  // Exact or substring match against chapter/topic titles first
  for (const resource of ALL_RESOURCES) {
    for (const ch of resource.chapters) {
      if (ch.title.toLowerCase().includes(raw)) {
        return {
          resourceSlug: resource.slug,
          resourceTitle: resource.title,
          chapterId: ch.chapterId,
          chapterTitle: ch.title,
          label: ch.title.replace(/^Chapter\s+\d+\s*[—-]\s*/i, ""),
        };
      }
      for (const t of ch.topics) {
        if (t.title.toLowerCase().includes(raw)) {
          return {
            resourceSlug: resource.slug,
            resourceTitle: resource.title,
            chapterId: ch.chapterId,
            chapterTitle: ch.title,
            label: ch.title.replace(/^Chapter\s+\d+\s*[—-]\s*/i, ""),
          };
        }
      }
    }
  }

  // Keyword mapping for common AI Insights / Interview topics
  if (raw.includes("dynamic programming") || raw.includes("dp") || raw.includes("knapsack") || raw.includes("memo")) {
    return {
      resourceSlug: "data-structures-and-algorithms",
      resourceTitle: "Data Structures & Algorithms",
      chapterId: "dsa-ch-10",
      chapterTitle: "Chapter 10 — Dynamic Programming",
      label: "Dynamic Programming",
    };
  }
  if (raw.includes("sliding window") || raw.includes("two pointer") || raw.includes("pattern")) {
    return {
      resourceSlug: "top-50-interview-patterns",
      resourceTitle: "Top 50 Interview Patterns",
      chapterId: "pat-ch-1",
      chapterTitle: "Chapter 1 — Arrays and Strings (Patterns 1–10)",
      label: "Top 50 Interview Patterns",
    };
  }
  if (raw.includes("graph") || raw.includes("bfs") || raw.includes("dfs") || raw.includes("dijkstra") || raw.includes("topological")) {
    return {
      resourceSlug: "data-structures-and-algorithms",
      resourceTitle: "Data Structures & Algorithms",
      chapterId: "dsa-ch-8",
      chapterTitle: "Chapter 8 — Graphs",
      label: "Graph Algorithms",
    };
  }
  if (raw.includes("tree") || raw.includes("bst") || raw.includes("lca")) {
    return {
      resourceSlug: "data-structures-and-algorithms",
      resourceTitle: "Data Structures & Algorithms",
      chapterId: "dsa-ch-6",
      chapterTitle: "Chapter 6 — Trees and Binary Trees",
      label: "Trees & BSTs",
    };
  }
  if (
    raw.includes("system design") ||
    raw.includes("scalab") ||
    raw.includes("sharding") ||
    raw.includes("load balanc") ||
    raw.includes("cap ") ||
    raw.includes("distributed") ||
    raw.includes("rate limit") ||
    raw.includes("caching")
  ) {
    return {
      resourceSlug: "system-design-fundamentals",
      resourceTitle: "System Design Fundamentals",
      chapterId: "sd-ch-1",
      chapterTitle: "Chapter 1 — System Design Introduction",
      label: "System Design",
    };
  }
  if (raw.includes("react") || raw.includes("frontend") || raw.includes("dom") || raw.includes("css") || raw.includes("javascript") || raw.includes("closure")) {
    return {
      resourceSlug: "frontend-interview-roadmap",
      resourceTitle: "Frontend Interview Roadmap",
      chapterId: "fe-ch-3",
      chapterTitle: "Chapter 3 — JavaScript Fundamentals",
      label: "Frontend Architecture",
    };
  }
  if (raw.includes("backend") || raw.includes("node") || raw.includes("express") || raw.includes("mongo") || raw.includes("sql") || raw.includes("jwt") || raw.includes("auth") || raw.includes("api")) {
    return {
      resourceSlug: "backend-engineering-essentials",
      resourceTitle: "Backend Engineering Essentials",
      chapterId: "be-ch-2",
      chapterTitle: "Chapter 2 — Node.js and Express",
      label: "Backend Engineering",
    };
  }
  if (raw.includes("behavior") || raw.includes("star") || raw.includes("communicat") || raw.includes("oop") || raw.includes("dbms") || raw.includes("operating system")) {
    return {
      resourceSlug: "technical-interview-playbook",
      resourceTitle: "Technical Interview Playbook",
      chapterId: "pb-ch-7",
      chapterTitle: "Chapter 7 — Behavioral Interview Preparation",
      label: "Technical Interview Playbook",
    };
  }

  return {
    resourceSlug: "data-structures-and-algorithms",
    resourceTitle: "Data Structures & Algorithms",
    chapterId: "dsa-ch-2",
    chapterTitle: "Chapter 2 — Arrays and Strings",
    label: topicText,
  };
}
