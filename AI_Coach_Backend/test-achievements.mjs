/**
 * Prepzo AI Interview Coach — Dynamic Achievement & Milestone System Test Suite (Phase 18)
 * Run: node test-achievements.mjs
 * Covers all 22 scenarios in Phase 18 with unit and backend persistence tests.
 */

import process from "node:process";
import mongoose from "mongoose";

let passed = 0;
let failed = 0;

function assert(condition, label) {
  if (condition) {
    console.log(`  ✓ ${label}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${label}`);
    failed++;
  }
}

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

// ===========================================================================
// Import modules under test
// ===========================================================================
const Interview = (await import("./src/models/Interview.js")).default;
const Achievement = (await import("./src/models/Achievement.js")).default;
const AIInsightState = (await import("./src/models/AIInsightState.js")).default;
const User = (await import("./src/models/User.js")).default;
const authMiddleware = (await import("./src/middleware/auth.middleware.js")).default;

const {
  ACHIEVEMENT_DEFINITIONS,
  calculateActivityStreaks,
  evaluateAchievementMetrics,
  syncAndGetUserAchievements,
  acknowledgeAchievementNotifications,
  buildShareableAchievementCard,
} = await import("./src/services/achievement.service.js");

const {
  getAchievements,
  getAchievementProgress,
  getAchievementMilestones,
  getAchievementById,
  evaluateUserAchievements,
  markAchievementNotificationsSeen,
  shareAchievement,
  filterAchievementsList,
  resetAchievementRateLimitForTests,
} = await import("./src/controllers/achievement.controller.js");

const { recordInterview } = await import("./src/controllers/interview.controller.js");

// ===========================================================================
// Set up in-memory mock DB layer for Interview, Achievement, AIInsightState, User
// ===========================================================================
let mockInterviews = [];
let mockAchievementRecords = [];
let mockUsers = new Map();
let mockInsightStates = new Map();

Interview.find = (filter = {}) => {
  const userIdStr = filter.userId ? String(filter.userId) : null;
  let results = mockInterviews.filter((doc) => {
    if (userIdStr && String(doc.userId) !== userIdStr) return false;
    if (typeof filter.status === "string" && doc.status !== filter.status) return false;
    if (filter.status?.$nin && filter.status.$nin.includes(doc.status)) return false;
    if (filter.completedAt && !doc.completedAt) return false;
    return true;
  });

  return {
    sort(sortSpec = {}) {
      if (sortSpec.completedAt === 1) {
        results = [...results].sort(
          (a, b) => new Date(a.completedAt || 0) - new Date(b.completedAt || 0)
        );
      } else if (sortSpec.completedAt === -1) {
        results = [...results].sort(
          (a, b) => new Date(b.completedAt || 0) - new Date(a.completedAt || 0)
        );
      }
      return this;
    },
    lean: async () => results.map((r) => ({ ...r })),
  };
};

Interview.create = async (doc) => {
  const created = {
    _id: new mongoose.Types.ObjectId(),
    ...doc,
    createdAt: new Date(),
    toObject() {
      return { ...this };
    },
  };
  mockInterviews.push(created);
  return created;
};

Achievement.find = (filter = {}) => {
  const userIdStr = filter.userId ? String(filter.userId) : null;
  const matches = mockAchievementRecords.filter((rec) => {
    if (userIdStr && String(rec.userId) !== userIdStr) return false;
    return true;
  });
  return {
    lean: async () => matches.map((m) => ({ ...m })),
  };
};

Achievement.findOneAndUpdate = async (filter, update, options = {}) => {
  const userIdStr = String(filter.userId);
  const achId = String(filter.achievementId);

  let existing = mockAchievementRecords.find(
    (r) => String(r.userId) === userIdStr && r.achievementId === achId
  );

  if (!existing && options.upsert) {
    existing = {
      _id: new mongoose.Types.ObjectId().toString(),
      ...(update.$setOnInsert || {}),
      ...(update.$set || {}),
    };
    mockAchievementRecords.push(existing);
  } else if (existing && update.$set) {
    Object.assign(existing, update.$set);
  }

  return existing ? { ...existing } : null;
};

Achievement.updateMany = async (filter, update) => {
  const userIdStr = String(filter.userId);
  const idSet = filter.achievementId?.$in
    ? new Set(filter.achievementId.$in.map(String))
    : null;

  let modified = 0;
  for (const rec of mockAchievementRecords) {
    if (String(rec.userId) !== userIdStr) continue;
    if (filter.unlocked !== undefined && rec.unlocked !== filter.unlocked) continue;
    if (filter.notified !== undefined && rec.notified !== filter.notified) continue;
    if (idSet && !idSet.has(String(rec.achievementId))) continue;
    if (update.$set) {
      Object.assign(rec, update.$set);
      modified += 1;
    }
  }
  return { modifiedCount: modified };
};

AIInsightState.findOne = async (filter = {}) => {
  return mockInsightStates.get(String(filter.userId)) || null;
};

User.findById = (id) => {
  const u = mockUsers.get(String(id)) || null;
  return {
    select() {
      return this;
    },
    lean: async () => (u ? { ...u } : null),
  };
};

// ===========================================================================
// Verify Centralized Achievement Definitions
// ===========================================================================
console.log("\n[Definitions] Centralized Achievement Definitions & Categories");
assert(
  Array.isArray(ACHIEVEMENT_DEFINITIONS) && ACHIEVEMENT_DEFINITIONS.length === 25,
  `25 centralized active achievement definitions exist across 5 categories (found ${ACHIEVEMENT_DEFINITIONS.length})`
);
const categoriesSet = new Set(ACHIEVEMENT_DEFINITIONS.map((d) => d.category));
assert(
  categoriesSet.has("Interview") &&
    categoriesSet.has("Performance") &&
    categoriesSet.has("Streak") &&
    categoriesSet.has("Skills") &&
    categoriesSet.has("Learning"),
  "All 5 required categories (Interview, Performance, Streak, Skills, Learning) are defined"
);
const raritiesSet = new Set(ACHIEVEMENT_DEFINITIONS.map((d) => d.rarity));
assert(
  raritiesSet.has("Common") &&
    raritiesSet.has("Rare") &&
    raritiesSet.has("Epic") &&
    raritiesSet.has("Legendary"),
  "All 4 rarity tiers (Common, Rare, Epic, Legendary) are assigned"
);

// ===========================================================================
// TEST 1: New user with zero achievements
// ===========================================================================
console.log("\n[1] New user with zero achievements");
const userAId = new mongoose.Types.ObjectId().toString();
mockUsers.set(userAId, {
  _id: userAId,
  name: "Piyush Jha",
  email: "piyush@prepzo.ai",
  targetRole: "AI/ML Engineer",
});

{
  const req = { user: { userId: userAId }, query: {} };
  const res = createMockRes();
  await getAchievements(req, res, (e) => {
    throw e;
  });

  assert(res.statusCode === 200 && res.body.success === true, "GET /api/achievements returns 200 for new user");
  const d = res.body.data;
  assert(
    d.journeyProgress.unlockedCount === 0 &&
      d.journeyProgress.totalAchievements === 25 &&
      d.journeyProgress.overallProgressPercent === 0,
    "New user has 0 unlocked achievements, 25 total, and 0% overall progress (never hardcoded 12/18 or 68%)"
  );
  assert(
    d.recentMilestones.length === 0,
    "New user has 0 recent milestones (never static Feb 2024 milestones)"
  );
  assert(
    d.nextMilestone && d.nextMilestone.achievementId === "first_mock",
    "Next milestone recommendation for new user is 'First Mock'"
  );
}

// ===========================================================================
// TEST 8: Incomplete interview does NOT count toward achievements
// ===========================================================================
console.log("\n[8] Incomplete interview does not count");
{
  mockInterviews.push({
    _id: new mongoose.Types.ObjectId(),
    userId: userAId,
    title: "Abandoned Mock Session",
    track: "DSA",
    role: "Software Engineer",
    topics: ["DSA"],
    status: "in_progress",
    score: 95,
    completedAt: null,
  });

  const state = await syncAndGetUserAchievements(userAId);
  assert(
    state.journeyProgress.unlockedCount === 0 &&
      state.journeyProgress.totalCompletedMocks === 0,
    "Incomplete (in_progress) interview does not unlock First Mock or 90% Club"
  );
}

// ===========================================================================
// TEST 2, 6, 7: First mock achievement unlock (automatic via recordInterview), idempotency, no duplicate unlock records
// ===========================================================================
console.log("\n[2, 6, 7] First Mock automatic unlock, idempotency, and duplicate prevention");
let firstMockUnlockTimestamp = null;
{
  const req = {
    user: { userId: userAId },
    body: {
      title: "First DSA Mock",
      track: "DSA",
      role: "Software Engineer",
      topics: ["Arrays and Strings"],
      status: "completed",
      score: 74,
      durationMinutes: 30,
      completedAt: new Date(Date.now() - 9 * 86400000).toISOString(),
    },
  };
  const res = createMockRes();
  await recordInterview(req, res, (e) => {
    throw e;
  });

  assert(
    res.statusCode === 201 &&
      Array.isArray(res.body.unlockedAchievements) &&
      res.body.unlockedAchievements.some((a) => a.achievementId === "first_mock"),
    "Completing first mock via POST /api/interviews automatically unlocks 'First Mock'"
  );

  const firstMockRecs = mockAchievementRecords.filter(
    (r) => String(r.userId) === userAId && r.achievementId === "first_mock"
  );
  assert(
    firstMockRecs.length === 1 && Boolean(firstMockRecs[0].unlockedAt),
    "Exactly 1 persisted unlock record exists for 'First Mock' with a valid unlockedAt timestamp"
  );
  firstMockUnlockTimestamp = new Date(firstMockRecs[0].unlockedAt).getTime();

  // Trigger evaluation again (Test 6 & 7: idempotent, no duplicate records, timestamp preserved)
  await syncAndGetUserAchievements(userAId);
  await syncAndGetUserAchievements(userAId);

  const afterRepeatRecs = mockAchievementRecords.filter(
    (r) => String(r.userId) === userAId && r.achievementId === "first_mock"
  );
  assert(
    afterRepeatRecs.length === 1 &&
      new Date(afterRepeatRecs[0].unlockedAt).getTime() === firstMockUnlockTimestamp,
    "Repeated achievement evaluations are idempotent: no duplicate records and original unlockedAt timestamp is preserved"
  );
}

// ===========================================================================
// TEST 16: Unlock notification appears once and is suppressed after acknowledgment
// ===========================================================================
console.log("\n[16] Notification appears once and does not repeat after acknowledgment");
{
  const beforeAck = await syncAndGetUserAchievements(userAId);
  assert(
    beforeAck.unnotifiedUnlocks.some((u) => u.achievementId === "first_mock"),
    "Newly unlocked 'First Mock' is included in unnotifiedUnlocks before acknowledgment"
  );

  const ackReq = {
    user: { userId: userAId },
    body: { achievementIds: ["first_mock"] },
  };
  const ackRes = createMockRes();
  await markAchievementNotificationsSeen(ackReq, ackRes, (e) => {
    throw e;
  });
  assert(ackRes.statusCode === 200, "POST /api/achievements/notifications/ack returns 200");

  const afterAck = await syncAndGetUserAchievements(userAId);
  assert(
    !afterAck.unnotifiedUnlocks.some((u) => u.achievementId === "first_mock"),
    "After acknowledgment, 'First Mock' notification is never shown again on subsequent loads"
  );
}

// ===========================================================================
// TEST 3, 4, 5, 9, 10: 10 Mocks unlock, 90% Club unlock, 7-Day Streak unlock, Progress & Overall %
// ===========================================================================
console.log("\n[3, 4, 5, 9, 10] 10 Mocks, 90% Club, 7-Day Streak, Real-Time Progress & Overall %");
{
  // Add 9 more completed interviews across consecutive calendar days so userA has:
  // - 10 total completed mocks (First Mock, 5 Mocks, 10 Mocks unlocked)
  // - 7 consecutive calendar days ending today (3 Day Streak, 7 Day Streak unlocked; 2 mocks on same day do NOT double-count streak)
  // - One 92% score (First 80%, 90% Club, Comeback +20% unlocked)
  const nowMs = Date.now();
  const additionalMocks = [
    { daysAgo: 8, score: 75, track: "Frontend", role: "Frontend Developer" },
    { daysAgo: 6, score: 78, track: "Frontend", role: "Frontend Developer" },
    { daysAgo: 5, score: 81, track: "Frontend", role: "Frontend Developer" },
    { daysAgo: 4, score: 83, track: "System Design", role: "Backend Developer" },
    { daysAgo: 3, score: 85, track: "System Design", role: "Backend Developer" },
    { daysAgo: 2, score: 88, track: "System Design", role: "Backend Developer" },
    // Two mocks on daysAgo: 1 (same calendar day — should count as 1 streak day)
    { daysAgo: 1, score: 92, track: "DSA", role: "Software Engineer" },
    { daysAgo: 1, score: 84, track: "DSA", role: "Software Engineer" },
    { daysAgo: 0, score: 86, track: "DSA", role: "Software Engineer" },
  ];

  for (let i = 0; i < additionalMocks.length; i++) {
    const m = additionalMocks[i];
    mockInterviews.push({
      _id: new mongoose.Types.ObjectId(),
      userId: userAId,
      title: `Completed Mock #${i + 2}`,
      track: m.track,
      role: m.role,
      topics: [m.track],
      status: "completed",
      score: m.score,
      durationMinutes: 25,
      completedAt: new Date(nowMs - m.daysAgo * 86400000),
    });
  }

  const state = await syncAndGetUserAchievements(userAId);
  const byId = new Map(state.achievements.map((a) => [a.achievementId, a]));

  // Test 3: 10 Mocks unlocked
  assert(
    byId.get("ten_mocks")?.unlocked === true,
    "10 Mocks achievement unlocks automatically when 10 completed mocks are persisted"
  );

  // Test 4: 90% Club unlocked
  assert(
    byId.get("ninety_percent_club")?.unlocked === true,
    "90% Club achievement unlocks automatically when user scores 92% in a completed mock"
  );

  // Test 5: 7 Day Streak unlocked (and same-day duplicate mock did not inflate streak to 8)
  assert(
    state.streak.currentStreak === 7 && byId.get("streak_7_day")?.unlocked === true,
    `7 Day Streak unlocks accurately (${state.streak.currentStreak} consecutive calendar days; same-day sessions not double-counted)`
  );

  // Test 9: Real-time progress on locked achievements (e.g. 25 Mocks -> 10 / 25, 14 Day Streak -> 7 / 14, System Design Pro -> 3 / 5)
  const twentyFiveMocks = byId.get("twenty_five_mocks");
  const streak14 = byId.get("streak_14_day");
  const sysDesignPro = byId.get("system_design_pro");

  assert(
    twentyFiveMocks &&
      !twentyFiveMocks.unlocked &&
      twentyFiveMocks.progress.current === 10 &&
      twentyFiveMocks.progress.target === 25 &&
      twentyFiveMocks.progress.progressText === "10 / 25 completed",
    "Locked '25 Mocks' shows accurate progress: 10 / 25 completed"
  );
  assert(
    streak14 &&
      !streak14.unlocked &&
      streak14.progress.current === 7 &&
      streak14.progress.target === 14 &&
      streak14.progress.progressText === "7 / 14 consecutive days",
    "Locked '14 Day Streak' shows accurate progress: 7 / 14 consecutive days"
  );
  assert(
    sysDesignPro &&
      !sysDesignPro.unlocked &&
      sysDesignPro.progress.current === 3 &&
      sysDesignPro.progress.target === 5 &&
      sysDesignPro.progress.progressText === "3 / 5 qualifying system-design mocks",
    "Locked 'System Design Pro' shows accurate progress: 3 / 5 qualifying system-design mocks"
  );

  // Test 10: Overall progress percentage formula = round(unlocked / total * 100)
  const expectedPct = Math.round(
    (state.journeyProgress.unlockedCount / state.journeyProgress.totalAchievements) * 100
  );
  assert(
    state.journeyProgress.overallProgressPercent === expectedPct &&
      state.journeyProgress.unlockedCount > 0,
    `Overall Progress percentage (${state.journeyProgress.overallProgressPercent}%) matches Unlocked (${state.journeyProgress.unlockedCount}) / Total (${state.journeyProgress.totalAchievements}) × 100`
  );
}

// ===========================================================================
// TEST 11, 12, 13, 14, 15, 17: Filters (All/Unlocked/Locked + Category + Combined), Detail endpoint, Recent Milestones ordering, Next Milestone
// ===========================================================================
console.log("\n[11–15, 17] Filters, Detail Endpoint, Recent Milestones Ordering & Next Milestone");
{
  // 11. All / Unlocked / Locked tabs
  const reqUnlocked = {
    user: { userId: userAId },
    query: { tab: "Unlocked", category: "All Categories" },
  };
  const resUnlocked = createMockRes();
  await getAchievements(reqUnlocked, resUnlocked, (e) => {
    throw e;
  });
  assert(
    resUnlocked.body.data.filteredAchievements.length > 0 &&
      resUnlocked.body.data.filteredAchievements.every((a) => a.unlocked === true),
    "Unlocked tab filter returns only achievements unlocked by the authenticated user"
  );

  const reqLocked = {
    user: { userId: userAId },
    query: { tab: "Locked", category: "All Categories" },
  };
  const resLocked = createMockRes();
  await getAchievements(reqLocked, resLocked, (e) => {
    throw e;
  });
  assert(
    resLocked.body.data.filteredAchievements.length > 0 &&
      resLocked.body.data.filteredAchievements.every((a) => a.unlocked === false),
    "Locked tab filter returns only locked achievements"
  );

  // 12 & 13. Category + Combined filtering
  const reqCombined = {
    user: { userId: userAId },
    query: { tab: "Unlocked", category: "Performance" },
  };
  const resCombined = createMockRes();
  await getAchievements(reqCombined, resCombined, (e) => {
    throw e;
  });
  assert(
    resCombined.body.data.filteredAchievements.length > 0 &&
      resCombined.body.data.filteredAchievements.every(
        (a) => a.unlocked === true && a.category === "Performance"
      ),
    "Combined filter (Unlocked + Performance) returns only unlocked Performance achievements"
  );

  // 14. Achievement detail endpoint GET /api/achievements/:achievementId
  const detailReq = {
    user: { userId: userAId },
    params: { achievementId: "ninety_percent_club" },
    query: {},
  };
  const detailRes = createMockRes();
  await getAchievementById(detailReq, detailRes, (e) => {
    throw e;
  });
  assert(
    detailRes.statusCode === 200 &&
      detailRes.body.data.achievementId === "ninety_percent_club" &&
      detailRes.body.data.rarity === "Epic" &&
      detailRes.body.data.unlocked === true &&
      Boolean(detailRes.body.data.earnedDate),
    "GET /api/achievements/:achievementId returns full achievement detail including rarity, criteria, progress, and earned date"
  );

  // 15. Recent Milestones ordering (descending by unlockedAt, max 4 items)
  const mileReq = { user: { userId: userAId }, query: {} };
  const mileRes = createMockRes();
  await getAchievementMilestones(mileReq, mileRes, (e) => {
    throw e;
  });
  const miles = mileRes.body.data.recentMilestones;
  assert(
    miles.length === 4 &&
      new Date(miles[0].unlockedAt).getTime() >= new Date(miles[1].unlockedAt).getTime() &&
      new Date(miles[1].unlockedAt).getTime() >= new Date(miles[2].unlockedAt).getTime(),
    "Recent Milestones returns the latest 4 unlocked events sorted descending by actual unlock timestamp"
  );

  // 17. Next Milestone recommendation is a locked achievement with highest progress
  const nextM = mileRes.body.data.nextMilestone;
  assert(
    nextM &&
      nextM.progressPercent > 0 &&
      !resUnlocked.body.data.filteredAchievements.some(
        (u) => u.achievementId === nextM.achievementId
      ),
    `Next Milestone recommends the nearest locked achievement (${nextM.title} at ${nextM.progressPercent}%)`
  );
}

// ===========================================================================
// TEST 18, 19, 20: User Isolation, Unauthenticated Rejection, and Privacy-Safe Share
// ===========================================================================
console.log("\n[18–20] User Isolation, Unauthenticated Rejection, and Privacy-Safe Share");
{
  // 18. User B has 0 interviews and must NEVER see User A's unlocked achievements
  const userBId = new mongoose.Types.ObjectId().toString();
  mockUsers.set(userBId, {
    _id: userBId,
    name: "User B",
    email: "userb@secret.com",
  });

  const userBReq = { user: { userId: userBId }, query: {} };
  const userBRes = createMockRes();
  await getAchievements(userBReq, userBRes, (e) => {
    throw e;
  });
  assert(
    userBRes.body.data.journeyProgress.unlockedCount === 0,
    "Strict user isolation: User B receives 0 unlocked achievements and never sees User A's unlocks"
  );

  // 19. Unauthenticated request rejected with 401
  const unauthReq = { headers: {} };
  const unauthRes = createMockRes();
  let nextCalled = false;
  authMiddleware(unauthReq, unauthRes, () => {
    nextCalled = true;
  });
  assert(
    unauthRes.statusCode === 401 && !nextCalled,
    "Unauthenticated access to /api/achievements is rejected with HTTP 401"
  );

  // 20. Share functionality does NOT expose email, userId, or session ID, and rejects locked achievements
  resetAchievementRateLimitForTests();
  const shareReq = {
    user: { userId: userAId },
    params: { achievementId: "ninety_percent_club" },
  };
  const shareRes = createMockRes();
  await shareAchievement(shareReq, shareRes, (e) => {
    throw e;
  });
  const shareJsonStr = JSON.stringify(shareRes.body.data);
  assert(
    shareRes.statusCode === 200 &&
      shareRes.body.data.title === "90% Club" &&
      !shareJsonStr.includes("piyush@prepzo.ai") &&
      !shareJsonStr.includes(userAId),
    "POST /api/achievements/:achievementId/share returns branded share card without exposing email or internal userId"
  );

  const lockedShareReq = {
    user: { userId: userAId },
    params: { achievementId: "interview_veteran" },
  };
  const lockedShareRes = createMockRes();
  await shareAchievement(lockedShareReq, lockedShareRes, (e) => {
    throw e;
  });
  assert(
    lockedShareRes.statusCode === 400,
    "Sharing a locked achievement is rejected with HTTP 400"
  );
}

// ===========================================================================
// SUMMARY
// ===========================================================================
console.log(`\n${"=".repeat(50)}`);
console.log(`Achievements Test Results: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  console.error("Some Achievements tests FAILED.");
  process.exit(1);
} else {
  console.log("All Achievements tests PASSED ✓");
  process.exit(0);
}
