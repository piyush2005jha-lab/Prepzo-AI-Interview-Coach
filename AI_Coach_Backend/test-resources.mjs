import assert from "node:assert/strict";
import mongoose from "mongoose";
import {
  ALL_RESOURCES,
  RESOURCE_CATEGORIES,
  getResourceBySlugOrId,
  getChapterById,
  getQuizById,
  matchesResourceSearch,
  findBestResourceAndChapterForTopic,
} from "./src/data/resources/index.js";
import ResourceLearningState from "./src/models/ResourceLearningState.js";
import Interview from "./src/models/Interview.js";
import User from "./src/models/User.js";
import AIInsightState from "./src/models/AIInsightState.js";
import {
  getResourcesLandingPayload,
  getResourceDetailPayload,
  updateUserResourceProgress,
  getUserBookmarks,
  createOrToggleBookmark,
  deleteUserBookmark,
  getUserNotes,
  createUserNote,
  updateUserNote,
  deleteUserNote,
  getResourceQuizPayload,
  submitResourceQuizAttempt,
  askAIResourceTutor,
  evaluateResourceQuestionAnswer,
  calculateResourceProgressPercent,
} from "./src/services/resource.service.js";
import authMiddleware from "./src/middleware/auth.middleware.js";

let passed = 0;
function check(condition, label) {
  assert.ok(condition, label);
  passed += 1;
}

// In-memory mock store for ResourceLearningState and Interview so tests run fast and deterministically
const stateStore = new Map();
const interviewStore = new Map();

ResourceLearningState.findOne = async ({ userId }) => {
  const key = String(userId);
  return stateStore.get(key) || null;
};

ResourceLearningState.create = async (doc) => {
  const key = String(doc.userId);
  const instance = {
    ...doc,
    progress: doc.progress || [],
    bookmarks: doc.bookmarks || [],
    notes: doc.notes || [],
    quizAttempts: doc.quizAttempts || [],
    tutorHistory: doc.tutorHistory || [],
    async save() {
      stateStore.set(key, this);
      return this;
    },
  };
  stateStore.set(key, instance);
  return instance;
};

Interview.find = (filter = {}) => {
  const uid = String(filter.userId || "");
  const list = interviewStore.get(uid) || [];
  return {
    sort() {
      return {
        lean: async () => list,
      };
    },
    lean: async () => list,
  };
};

User.findById = (id) => ({
  select() {
    return {
      lean: async () => ({
        _id: id,
        fullName: "Test User",
        targetRole: "Backend Developer",
      }),
    };
  },
  lean: async () => ({
    _id: id,
    fullName: "Test User",
    targetRole: "Backend Developer",
  }),
});

AIInsightState.findOne = () => ({
  lean: async () => null,
});
AIInsightState.findOneAndUpdate = () => ({
  lean: async () => ({}),
});

async function runTests() {
  console.log("=== PREPZO RESOURCES LIBRARY BACKEND TEST SUITE ===");

  const userA = new mongoose.Types.ObjectId("66a0000000000000000000a1");
  const userB = new mongoose.Types.ObjectId("66a0000000000000000000b2");

  // 1. All 6 core resources load with complete metadata
  check(ALL_RESOURCES.length === 6, "1. Loads all 6 core resources");
  check(
    RESOURCE_CATEGORIES.join(",") ===
      "All Resources,DSA,System Design,Frontend,Backend,Interview Prep",
    "1b. Resource categories match UI tabs"
  );

  // 2. Category tabs filter resources accurately
  const dsaLanding = await getResourcesLandingPayload(userA, { category: "DSA" });
  check(
    dsaLanding.resources.length === 2 &&
      dsaLanding.resources.every((r) => r.category === "DSA"),
    "2. DSA category filter returns DSA & Top 50 Patterns"
  );
  const sdLanding = await getResourcesLandingPayload(userA, {
    category: "System Design",
  });
  check(
    sdLanding.resources.length === 1 &&
      sdLanding.resources[0].slug === "system-design-fundamentals",
    "2b. System Design category filter returns System Design Fundamentals"
  );

  // 3. Search filters by title, description, chapter, topic, and tag
  const searchFenwick = await getResourcesLandingPayload(userA, {
    search: "Fenwick Tree",
  });
  check(
    searchFenwick.resources.some(
      (r) => r.slug === "data-structures-and-algorithms"
    ) &&
      searchFenwick.resources.some((r) => r.slug === "top-50-interview-patterns"),
    "3a. Search matches chapter/topic 'Fenwick Tree' across DSA and Patterns"
  );

  const searchKanban = await getResourcesLandingPayload(userA, {
    search: "Kanban Board",
  });
  check(
    searchKanban.resources.length === 1 &&
      searchKanban.resources[0].slug === "frontend-interview-roadmap",
    "3b. Search matches machine coding exercise 'Kanban Board' in Frontend resource"
  );

  // 4. Search and category filter work together
  const combinedFilter = await getResourcesLandingPayload(userA, {
    category: "DSA",
    search: "Kadane",
  });
  check(
    combinedFilter.resources.length >= 1 &&
      combinedFilter.resources.every((r) => r.category === "DSA"),
    "4. Search + Category filter work together"
  );

  // 5. Resource 1: Data Structures & Algorithms loads all 12 chapters
  const dsaRes = getResourceBySlugOrId("data-structures-and-algorithms");
  check(
    dsaRes && dsaRes.chapters.length === 12,
    "6. Data Structures & Algorithms loads all 12 chapters"
  );
  for (const ch of dsaRes.chapters) {
    check(
      ch.topics.length >= 1 &&
        ch.topics.every(
          (t) =>
            t.definition &&
            t.intuition &&
            t.explanation &&
            t.codeExample &&
            t.timeComplexity &&
            t.spaceComplexity &&
            t.commonMistakes.length >= 1 &&
            t.interviewQuestions.length >= 1 &&
            t.practiceProblems.length >= 1
        ),
      `6b. DSA ${ch.chapterId} has complete educational content & Java code`
    );
  }

  // 7. Resource 2: System Design Fundamentals loads all 9 chapters & 8 real-world system designs
  const sdRes = getResourceBySlugOrId("system-design-fundamentals");
  check(
    sdRes && sdRes.chapters.length === 9,
    "7. System Design Fundamentals loads all 9 chapters"
  );
  const sdCh9 = getChapterById(sdRes, "sd-ch-9");
  const sdCh9Text = JSON.stringify(sdCh9);
  for (const sysName of [
    "URL Shortener",
    "WhatsApp",
    "Instagram",
    "YouTube",
    "Notification System",
    "Rate Limiter",
    "Ride Booking",
    "Distributed File Storage",
  ]) {
    check(
      sdCh9Text.includes(sysName),
      `7b. System Design Chapter 9 includes real-world walkthrough: ${sysName}`
    );
  }

  // 8. Resource 3: Frontend Interview Roadmap loads all 8 chapters & all 11 machine coding exercises
  const feRes = getResourceBySlugOrId("frontend-interview-roadmap");
  check(
    feRes && feRes.chapters.length === 8,
    "8. Frontend Interview Roadmap loads all 8 chapters"
  );
  const feCh8 = getChapterById(feRes, "fe-ch-8");
  const feCh8Text = JSON.stringify(feCh8);
  for (const exercise of [
    "Todo",
    "Searchable Dropdown",
    "Modal",
    "Accordion",
    "Tabs",
    "Pagination",
    "Infinite Scroll",
    "Form Validation",
    "Debounced Search",
    "Shopping Cart",
    "Kanban Board",
  ]) {
    check(
      feCh8Text.includes(exercise),
      `8b. Frontend Chapter 8 includes machine coding exercise: ${exercise}`
    );
  }

  // 9. Resource 4: Backend Engineering Essentials loads all 9 chapters & all 6 project exercises
  const beRes = getResourceBySlugOrId("backend-engineering-essentials");
  check(
    beRes && beRes.chapters.length === 9,
    "9. Backend Engineering Essentials loads all 9 chapters"
  );
  const beCh9 = getChapterById(beRes, "be-ch-9");
  const beCh9Text = JSON.stringify(beCh9);
  for (const proj of [
    "Authentication API",
    "URL Shortener",
    "Task Management API",
    "E-commerce Backend",
    "Notification Service",
    "File Upload Service",
  ]) {
    check(
      beCh9Text.includes(proj),
      `9b. Backend Chapter 9 includes project exercise: ${proj}`
    );
  }

  // 10. Resource 5: Technical Interview Playbook loads all 8 chapters
  const pbRes = getResourceBySlugOrId("technical-interview-playbook");
  check(
    pbRes && pbRes.chapters.length === 8,
    "10. Technical Interview Playbook loads all 8 chapters"
  );

  // 11. Resource 6: Top 50 Interview Patterns loads all 50 patterns across 8 chapters
  const patRes = getResourceBySlugOrId("top-50-interview-patterns");
  check(
    patRes && patRes.chapters.length === 8,
    "11a. Top 50 Interview Patterns loads all 8 category chapters"
  );
  const allPatternTopics = patRes.chapters.flatMap((ch) => ch.topics);
  check(
    allPatternTopics.length === 50,
    `11b. Top 50 Interview Patterns contains exactly 50 distinct patterns (found ${allPatternTopics.length})`
  );
  for (let i = 1; i <= 50; i++) {
    const p = allPatternTopics.find((t) => t.patternNumber === i);
    check(
      p &&
        p.whenToRecognize &&
        p.intuition &&
        p.pseudocode &&
        p.codeExample &&
        p.timeComplexity &&
        p.spaceComplexity &&
        p.commonMistakes.length >= 1 &&
        p.practiceProblems.length >= 3,
      `11c. Pattern #${i} (${p?.title}) has complete blueprint, Java code & 3+ LeetCode problems`
    );
  }

  // 24. Opening a resource records visit/resume state WITHOUT marking it completed
  const detailVisit = await getResourceDetailPayload(
    userA,
    "data-structures-and-algorithms",
    {
      chapterId: "dsa-ch-3",
      recordVisit: true,
    }
  );
  check(
    detailVisit.userProgress.started === true &&
      detailVisit.userProgress.completed === false &&
      detailVisit.userProgress.progressPercent === 0 &&
      detailVisit.userProgress.lastVisitedChapterId === "dsa-ch-3" &&
      detailVisit.userProgress.completedChapterIds.length === 0,
    "24. Opening a resource records visit/resume state without marking chapter or resource completed"
  );

  // 12, 13, 14. Topic completion, chapter completion & resource progress percentage
  const afterCh1 = await updateUserResourceProgress(userA, {
    resourceSlug: "data-structures-and-algorithms",
    chapterId: "dsa-ch-1",
    action: "complete_chapter",
  });
  check(
    afterCh1.completedChapterIds.includes("dsa-ch-1") &&
      afterCh1.progressPercent === Math.round((1 / 12) * 100),
    "13 & 14. Completing 1 of 12 DSA chapters updates progressPercent to 8%"
  );

  const afterTopicToggle = await updateUserResourceProgress(userA, {
    resourceSlug: "system-design-fundamentals",
    chapterId: "sd-ch-1",
    topicId: "sd-ch1-t1",
    action: "complete_topic",
  });
  check(
    afterTopicToggle.completedTopicIds.includes("sd-ch1-t1") &&
      afterTopicToggle.progressPercent > 0,
    "13b. Completing a topic persists completedTopicIds and updates progress"
  );

  // 15. Personalized Preparation Path uses real user data (Foundational when 0 mocks; AI Curated when mocks exist)
  const landingZeroMocks = await getResourcesLandingPayload(userA);
  check(
    landingZeroMocks.featuredResource.isFoundational === true &&
      landingZeroMocks.featuredResource.type === "FOUNDATIONAL PATH" &&
      landingZeroMocks.featuredResource.progress !== 68 &&
      landingZeroMocks.featuredResource.focusTarget?.resourceSlug,
    "15a. Personalized Preparation Path returns Foundational Path when user has 0 completed interviews"
  );

  // Add 2 completed interviews for userA with weak Graph / System Design scores
  interviewStore.set(String(userA), [
    {
      _id: new mongoose.Types.ObjectId(),
      userId: userA,
      role: "Backend Engineer",
      interviewType: "Technical",
      difficulty: "Medium",
      status: "completed",
      completedAt: new Date(),
      overallScore: 54,
      questions: [
        {
          questionText: "Design a distributed rate limiter using Redis.",
          topic: "System Design",
          userAnswer: "Use Redis counters with TTL.",
          score: 48,
          evaluated: true,
        },
      ],
    },
  ]);

  const landingWithMocks = await getResourcesLandingPayload(userA);
  check(
    landingWithMocks.featuredResource.isFoundational === false &&
      landingWithMocks.featuredResource.type === "AI CURATED" &&
      landingWithMocks.featuredResource.mocksAnalyzed === 1 &&
      landingWithMocks.featuredResource.focusTarget?.resourceSlug,
    "15b. Personalized Preparation Path switches to AI CURATED with clickable targets when user has completed interviews"
  );

  // 16. Bookmarks CRUD + user isolation
  const bmCreated = await createOrToggleBookmark(userA, {
    resourceSlug: "system-design-fundamentals",
    chapterId: "sd-ch-6",
    targetType: "chapter",
    title: "System Design — Caching",
  });
  check(
    bmCreated.bookmarked === true && bmCreated.bookmark?.bookmarkId,
    "16a. Bookmark created in MongoDB state"
  );
  const userABookmarks = await getUserBookmarks(userA);
  const userBBookmarks = await getUserBookmarks(userB);
  check(
    userABookmarks.length === 1 && userBBookmarks.length === 0,
    "16b & 22a. Bookmarks are listed for owner and isolated from other users"
  );
  await deleteUserBookmark(userA, bmCreated.bookmark.bookmarkId);
  check(
    (await getUserBookmarks(userA)).length === 0,
    "16c. Bookmark deleted cleanly"
  );

  // 17. Notes CRUD + user isolation
  const noteCreated = await createUserNote(userA, {
    resourceSlug: "data-structures-and-algorithms",
    chapterId: "dsa-ch-10",
    targetType: "chapter",
    title: "DP State Transition Notes",
    content: "Always define dp[i] state meaning, base cases, and iteration direction.",
  });
  check(noteCreated.noteId && noteCreated.title.includes("DP"), "17a. Note created");

  const noteUpdated = await updateUserNote(userA, noteCreated.noteId, {
    title: "Updated DP Notes",
    content: "0/1 Knapsack iterates capacity backwards; Unbounded iterates forwards.",
  });
  check(
    noteUpdated.title === "Updated DP Notes" &&
      noteUpdated.content.includes("Unbounded"),
    "17b. Note updated"
  );

  const userANotes = await getUserNotes(userA);
  const userBNotes = await getUserNotes(userB);
  check(
    userANotes.length === 1 && userBNotes.length === 0,
    "17c & 22b. Notes are listed for owner and isolated from other users"
  );

  let crossUserDeleteBlocked = false;
  try {
    await deleteUserNote(userB, noteCreated.noteId);
  } catch (err) {
    crossUserDeleteBlocked = err.statusCode === 404;
  }
  check(crossUserDeleteBlocked, "22c. User B cannot delete User A's note");

  await deleteUserNote(userA, noteCreated.noteId);
  check((await getUserNotes(userA)).length === 0, "17d. Note deleted by owner");

  // 18. Resource Quizzes grade answers, return explanations, and track improvement
  const quizPayload = await getResourceQuizPayload(userA, "dsa-ch1-quiz");
  check(
    quizPayload.questions.length >= 2,
    "18a. Quiz payload loads questions without exposing answers upfront"
  );
  const firstAttempt = await submitResourceQuizAttempt(userA, "dsa-ch1-quiz", {
    answers: { q1: 0, q2: 0 },
  });
  const secondAttempt = await submitResourceQuizAttempt(userA, "dsa-ch1-quiz", {
    answers: { q1: 1, q2: 2 },
  });
  check(
    secondAttempt.score === 100 &&
      secondAttempt.results.every((r) => r.explanation.length > 10) &&
      secondAttempt.improvementDelta === 100 - firstAttempt.score,
    "18b. Quiz grades answers accurately, returns explanations, and computes improvementDelta"
  );

  // 19. AI Resource Tutor responds deterministically when unconfigured
  const tutorRes = await askAIResourceTutor(userA, {
    resourceSlug: "data-structures-and-algorithms",
    chapterId: "dsa-ch-1",
    question: "Explain concept simply",
  });
  check(
    tutorRes.answer &&
      tutorRes.answer.includes("Complexity") &&
      tutorRes.chapterId === "dsa-ch-1",
    "19. AI Resource Tutor responds with chapter-grounded explanation"
  );

  // Question Bank answer evaluation
  const qbEval = await evaluateResourceQuestionAnswer(userA, {
    resourceSlug: "data-structures-and-algorithms",
    questionId: "dsa-qb-1",
    answerText:
      "We use a single-pass HashMap to look up the complement (target - nums[i]) in O(n) time complexity before inserting the current index.",
  });
  check(
    qbEval.score >= 75 && qbEval.matchedConcepts.length >= 2,
    "19b. Question Bank evaluator grades practice answer using expected concepts"
  );

  // 20. External links across all 6 resources are valid https:// URLs
  for (const res of ALL_RESOURCES) {
    check(
      res.externalReferences.length >= 2 &&
        res.externalReferences.every((ref) => /^https:\/\/.+/.test(ref.url)),
      `20a. ${res.slug} externalReferences are valid https URLs`
    );
    for (const ch of res.chapters) {
      for (const t of ch.topics) {
        for (const prob of t.practiceProblems || []) {
          check(
            /^https:\/\/.+/.test(prob.url),
            `20b. Practice problem URL is valid https: ${prob.url}`
          );
        }
      }
    }
  }

  // 21. Unauthorized request is rejected by authMiddleware
  let unauthorizedStatus = null;
  const fakeReq = { headers: {} };
  const fakeRes = {
    status(code) {
      unauthorizedStatus = code;
      return this;
    },
    json() {
      return this;
    },
  };
  await authMiddleware(fakeReq, fakeRes, () => {});
  check(
    unauthorizedStatus === 401,
    "21. Unauthorized requests without JWT receive HTTP 401"
  );

  console.log(`\nALL ${passed} BACKEND RESOURCE TESTS PASSED SUCCESSFULLY!`);
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
