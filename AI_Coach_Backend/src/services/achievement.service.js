import Achievement from "../models/Achievement.js";
import AIInsightState from "../models/AIInsightState.js";
import User from "../models/User.js";
import {
  getValidScore,
  isCompletedSession,
  getCanonicalCompletedInterviews,
  logCanonicalDiagnostics,
} from "./canonicalInterview.service.js";
import {
  extractAllEvaluatedQuestions,
  computeSkillBreakdown,
  computeReadinessIndex,
} from "./aiInsights.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function getLocalDate(date, tzOffsetMinutes = 0) {
  const d = new Date(date);
  return new Date(d.getTime() - tzOffsetMinutes * 60 * 1000);
}

export function getDayKey(date, tzOffsetMinutes = 0) {
  const d = getLocalDate(date, tzOffsetMinutes);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
}

/**
 * Centralized streak calculation using distinct calendar days in the user's timezone.
 * Multiple interviews on the same calendar day never increment the streak more than once.
 */
export function calculateActivityStreaks(
  completedInterviews = [],
  now = new Date(),
  tzOffsetMinutes = 0
) {
  const dayToEarliestCompletion = new Map();
  for (const item of completedInterviews) {
    if (!item?.completedAt) continue;
    const key = getDayKey(item.completedAt, tzOffsetMinutes);
    const ts = new Date(item.completedAt).getTime();
    if (!Number.isFinite(ts)) continue;
    const prev = dayToEarliestCompletion.get(key);
    if (!prev || ts < prev) {
      dayToEarliestCompletion.set(key, ts);
    }
  }

  const activeDaysSet = new Set(dayToEarliestCompletion.keys());
  const localNow = getLocalDate(now, tzOffsetMinutes);
  const todayKey = getDayKey(now, tzOffsetMinutes);

  let currentStreak = 0;
  let cursor = new Date(
    Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate())
  );

  if (!activeDaysSet.has(todayKey)) {
    cursor = new Date(cursor.getTime() - DAY_MS);
  }

  while (activeDaysSet.has(getDayKey(cursor, 0))) {
    currentStreak += 1;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }

  let longestStreak = 0;
  const sortedDates = [...activeDaysSet].sort();
  let tempStreak = 0;
  let prevDate = null;
  const streakMilestoneTimestamps = new Map(); // streakLength -> timestamp when first reached

  for (const dateStr of sortedDates) {
    const currentDate = new Date(`${dateStr}T00:00:00Z`);
    if (prevDate) {
      const diffDays = Math.round((currentDate.getTime() - prevDate.getTime()) / DAY_MS);
      tempStreak = diffDays === 1 ? tempStreak + 1 : 1;
    } else {
      tempStreak = 1;
    }
    if (tempStreak > longestStreak) {
      longestStreak = tempStreak;
    }
    if (!streakMilestoneTimestamps.has(tempStreak)) {
      streakMilestoneTimestamps.set(tempStreak, dayToEarliestCompletion.get(dateStr));
    }
    prevDate = currentDate;
  }

  return {
    currentStreak,
    longestStreak: Math.max(currentStreak, longestStreak),
    activeDaysCount: activeDaysSet.size,
    streakMilestoneTimestamps,
  };
}

/**
 * Helper to check if an interview matches a specific domain/track
 */
function matchesDomain(interview, keywords = []) {
  const haystack = [
    interview.track,
    interview.role,
    interview.category,
    interview.title,
    ...(Array.isArray(interview.topics) ? interview.topics : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return keywords.some((kw) => haystack.includes(kw.toLowerCase()));
}

/**
 * Centralized Achievement Definitions (Phases 3, 4, 10)
 * 25 Active Achievements across 5 Categories:
 * A. Interview Milestones (6)
 * B. Performance Achievements (5)
 * C. Streak Achievements (5)
 * D. Skill Achievements (5)
 * E. Learning Achievements (4)
 */
export const ACHIEVEMENT_DEFINITIONS = [
  // =========================================================================
  // A. INTERVIEW MILESTONES
  // =========================================================================
  {
    achievementId: "first_mock",
    title: "First Mock",
    description: "Complete your first mock interview",
    category: "Interview",
    categoryAliases: ["Interview", "Interviews"],
    icon: "🏆",
    rarity: "Common",
    displayOrder: 1,
    active: true,
    unlockCriteriaText: "Complete 1 mock interview session",
    targetValue: 1,
    unit: "mock",
  },
  {
    achievementId: "five_mocks",
    title: "5 Mocks",
    description: "Complete 5 mock interviews",
    category: "Interview",
    categoryAliases: ["Interview", "Interviews"],
    icon: "🎖️",
    rarity: "Common",
    displayOrder: 2,
    active: true,
    unlockCriteriaText: "Complete 5 mock interview sessions",
    targetValue: 5,
    unit: "mocks",
  },
  {
    achievementId: "ten_mocks",
    title: "10 Mocks",
    description: "Complete 10 mock interviews",
    category: "Interview",
    categoryAliases: ["Interview", "Interviews"],
    icon: "⚡",
    rarity: "Rare",
    displayOrder: 3,
    active: true,
    unlockCriteriaText: "Complete 10 mock interview sessions",
    targetValue: 10,
    unit: "mocks",
  },
  {
    achievementId: "twenty_five_mocks",
    title: "25 Mocks",
    description: "Complete 25 mock interviews",
    category: "Interview",
    categoryAliases: ["Interview", "Interviews"],
    icon: "🌟",
    rarity: "Epic",
    displayOrder: 4,
    active: true,
    unlockCriteriaText: "Complete 25 mock interview sessions",
    targetValue: 25,
    unit: "mocks",
  },
  {
    achievementId: "fifty_mocks",
    title: "50 Mocks",
    description: "Complete 50 mock interviews",
    category: "Interview",
    categoryAliases: ["Interview", "Interviews"],
    icon: "👑",
    rarity: "Epic",
    displayOrder: 5,
    active: true,
    unlockCriteriaText: "Complete 50 mock interview sessions",
    targetValue: 50,
    unit: "mocks",
  },
  {
    achievementId: "interview_veteran",
    title: "Interview Veteran",
    description: "Complete 100 mock interviews",
    category: "Interview",
    categoryAliases: ["Interview", "Interviews"],
    icon: "🏛️",
    rarity: "Legendary",
    displayOrder: 6,
    active: true,
    unlockCriteriaText: "Complete 100 mock interview sessions",
    targetValue: 100,
    unit: "mocks",
  },

  // =========================================================================
  // B. PERFORMANCE ACHIEVEMENTS
  // =========================================================================
  {
    achievementId: "first_80_percent",
    title: "First 80%",
    description: "Score at least 80% in a completed mock",
    category: "Performance",
    categoryAliases: ["Performance"],
    icon: "📈",
    rarity: "Common",
    displayOrder: 7,
    active: true,
    unlockCriteriaText: "Score 80% or higher in a completed mock interview",
    targetValue: 80,
    unit: "% score",
  },
  {
    achievementId: "ninety_percent_club",
    title: "90% Club",
    description: "Score at least 90% in a completed mock",
    category: "Performance",
    categoryAliases: ["Performance"],
    icon: "🎯",
    rarity: "Epic",
    displayOrder: 8,
    active: true,
    unlockCriteriaText: "Score 90% or higher in a completed mock interview",
    targetValue: 90,
    unit: "% score",
  },
  {
    achievementId: "perfect_performance",
    title: "Perfect Performance",
    description: "Score 100% in a completed mock",
    category: "Performance",
    categoryAliases: ["Performance"],
    icon: "💎",
    rarity: "Legendary",
    displayOrder: 9,
    active: true,
    unlockCriteriaText: "Achieve a 100% score in a completed mock interview",
    targetValue: 100,
    unit: "% score",
  },
  {
    achievementId: "consistency_master",
    title: "Consistency Master",
    description: "Maintain an average score of at least 80% over 5 eligible mocks",
    category: "Performance",
    categoryAliases: ["Performance", "Consistency"],
    icon: "⚖️",
    rarity: "Epic",
    displayOrder: 10,
    active: true,
    unlockCriteriaText: "Complete at least 5 evaluated mocks and maintain >=80% average across 5 consecutive mocks",
    targetValue: 5,
    unit: "qualifying mocks",
  },
  {
    achievementId: "comeback",
    title: "Comeback",
    description: "Improve your score by at least 20% compared with a previous eligible mock",
    category: "Performance",
    categoryAliases: ["Performance"],
    icon: "🚀",
    rarity: "Rare",
    displayOrder: 11,
    active: true,
    unlockCriteriaText: "Improve a completed mock score by +20 percentage points over an earlier evaluated mock",
    targetValue: 20,
    unit: "% improvement",
  },

  // =========================================================================
  // C. STREAK ACHIEVEMENTS
  // =========================================================================
  {
    achievementId: "streak_3_day",
    title: "3 Day Streak",
    description: "Maintain a 3 day activity streak",
    category: "Streak",
    categoryAliases: ["Streak", "Consistency"],
    icon: "🔥",
    rarity: "Common",
    displayOrder: 12,
    active: true,
    unlockCriteriaText: "Complete mock interviews on 3 consecutive calendar days",
    targetValue: 3,
    unit: "days",
  },
  {
    achievementId: "streak_7_day",
    title: "7 Day Streak",
    description: "Maintain a 7 day activity streak",
    category: "Streak",
    categoryAliases: ["Streak", "Consistency"],
    icon: "🔥",
    rarity: "Rare",
    displayOrder: 13,
    active: true,
    unlockCriteriaText: "Complete mock interviews on 7 consecutive calendar days",
    targetValue: 7,
    unit: "days",
  },
  {
    achievementId: "streak_14_day",
    title: "14 Day Streak",
    description: "Maintain a 14 day activity streak",
    category: "Streak",
    categoryAliases: ["Streak", "Consistency"],
    icon: "⚡",
    rarity: "Epic",
    displayOrder: 14,
    active: true,
    unlockCriteriaText: "Complete mock interviews on 14 consecutive calendar days",
    targetValue: 14,
    unit: "days",
  },
  {
    achievementId: "streak_30_day",
    title: "30 Day Streak",
    description: "Maintain a 30 day activity streak",
    category: "Streak",
    categoryAliases: ["Streak", "Consistency"],
    icon: "🌟",
    rarity: "Epic",
    displayOrder: 15,
    active: true,
    unlockCriteriaText: "Complete mock interviews on 30 consecutive calendar days",
    targetValue: 30,
    unit: "days",
  },
  {
    achievementId: "streak_100_day",
    title: "100 Day Streak",
    description: "Maintain a 100 day activity streak",
    category: "Streak",
    categoryAliases: ["Streak", "Consistency"],
    icon: "👑",
    rarity: "Legendary",
    displayOrder: 16,
    active: true,
    unlockCriteriaText: "Complete mock interviews on 100 consecutive calendar days",
    targetValue: 100,
    unit: "days",
  },

  // =========================================================================
  // D. SKILL ACHIEVEMENTS
  // =========================================================================
  {
    achievementId: "frontend_master",
    title: "Frontend Master",
    description: "Score 80%+ in 5 frontend mocks",
    category: "Skills",
    categoryAliases: ["Skills"],
    icon: "</>",
    rarity: "Epic",
    displayOrder: 17,
    active: true,
    unlockCriteriaText: "Score at least 80% in 5 completed Frontend / React / JavaScript mock interviews",
    targetValue: 5,
    unit: "qualifying mocks",
  },
  {
    achievementId: "dsa_specialist",
    title: "DSA Specialist",
    description: "Score 80%+ in 5 DSA & algorithmic mocks",
    category: "Skills",
    categoryAliases: ["Skills"],
    icon: ">_",
    rarity: "Epic",
    displayOrder: 18,
    active: true,
    unlockCriteriaText: "Score at least 80% in 5 completed DSA / Algorithm mock interviews",
    targetValue: 5,
    unit: "qualifying mocks",
  },
  {
    achievementId: "system_design_pro",
    title: "System Design Pro",
    description: "Score 80%+ in 5 system design mocks",
    category: "Skills",
    categoryAliases: ["Skills"],
    icon: "🏅",
    rarity: "Epic",
    displayOrder: 19,
    active: true,
    unlockCriteriaText: "Score at least 80% in 5 completed System Design / Architecture mock interviews",
    targetValue: 5,
    unit: "qualifying mocks",
  },
  {
    achievementId: "backend_expert",
    title: "Backend Expert",
    description: "Score 80%+ in 5 backend & database mocks",
    category: "Skills",
    categoryAliases: ["Skills"],
    icon: "🗄️",
    rarity: "Epic",
    displayOrder: 20,
    active: true,
    unlockCriteriaText: "Score at least 80% in 5 completed Backend / DBMS / Java / API mock interviews",
    targetValue: 5,
    unit: "qualifying mocks",
  },
  {
    achievementId: "ai_ml_explorer",
    title: "AI/ML Explorer",
    description: "Score 75%+ in 3 AI/ML & Python mocks",
    category: "Skills",
    categoryAliases: ["Skills"],
    icon: "🤖",
    rarity: "Rare",
    displayOrder: 21,
    active: true,
    unlockCriteriaText: "Score at least 75% in 3 completed AI / Machine Learning / Python mock interviews",
    targetValue: 3,
    unit: "qualifying mocks",
  },

  // =========================================================================
  // E. LEARNING ACHIEVEMENTS
  // =========================================================================
  {
    achievementId: "first_weakness_fixed",
    title: "First Weakness Fixed",
    description: "Demonstrate measurable improvement in a previously weak skill",
    category: "Learning",
    categoryAliases: ["Learning"],
    icon: "🛠️",
    rarity: "Rare",
    displayOrder: 22,
    active: true,
    unlockCriteriaText: "Raise a skill from below 65% on an initial attempt to 75%+ on a subsequent attempt",
    targetValue: 1,
    unit: "skill improved",
  },
  {
    achievementId: "consistent_learner",
    title: "Consistent Learner",
    description: "Complete 3 action-plan tasks or 120 minutes of verified interview practice",
    category: "Learning",
    categoryAliases: ["Learning"],
    icon: "📚",
    rarity: "Common",
    displayOrder: 23,
    active: true,
    unlockCriteriaText: "Complete 3 personalized Action Plan tasks or accumulate 120 minutes of completed mocks",
    targetValue: 3,
    unit: "learning milestones",
  },
  {
    achievementId: "improvement_master",
    title: "Improvement Master",
    description: "Show sustained score improvement across 3 consecutive mock evaluations",
    category: "Learning",
    categoryAliases: ["Learning"],
    icon: "↗",
    rarity: "Epic",
    displayOrder: 24,
    active: true,
    unlockCriteriaText: "Achieve strictly increasing scores across 3 consecutive completed mock interviews",
    targetValue: 3,
    unit: "consecutive improvements",
  },
  {
    achievementId: "goal_achiever",
    title: "Goal Achiever",
    description: "Complete a configured preparation goal or weekly mock target",
    category: "Learning",
    categoryAliases: ["Learning"],
    icon: "🎖️",
    rarity: "Rare",
    displayOrder: 25,
    active: true,
    unlockCriteriaText: "Reach your configured weekly mock goal or target readiness score",
    targetValue: 1,
    unit: "goal achieved",
  },
];

/**
 * Evaluate all active achievement definitions deterministically against the user's real MongoDB data.
 */
export function evaluateAchievementMetrics({
  completedInterviews = [],
  insightState = null,
  now = new Date(),
  tzOffsetMinutes = 0,
}) {
  // Sort interviews chronologically (oldest -> newest) for accurate unlock timestamp attribution
  const validCompleted = completedInterviews
    .filter(isCompletedSession)
    .sort(
      (a, b) =>
        new Date(a.completedAt || a.createdAt || 0).getTime() -
        new Date(b.completedAt || b.createdAt || 0).getTime()
    );

  // Deduplicate by session _id
  const seenIds = new Set();
  const chronological = [];
  for (const item of validCompleted) {
    const idStr = String(item._id || item.id);
    if (seenIds.has(idStr)) continue;
    seenIds.add(idStr);
    chronological.push(item);
  }

  const totalCompletedCount = chronological.length;

  // Evaluated sessions with valid numeric score
  const evaluatedSessions = chronological
    .map((item) => ({
      item,
      score: getValidScore(item),
      completedAt: new Date(item.completedAt || item.createdAt || now),
    }))
    .filter((entry) => entry.score !== null);

  const highestScoreEntry =
    evaluatedSessions.length > 0
      ? [...evaluatedSessions].sort((a, b) => b.score - a.score)[0]
      : null;
  const highestScore = highestScoreEntry ? highestScoreEntry.score : 0;

  // Streak metrics
  const streakInfo = calculateActivityStreaks(chronological, now, tzOffsetMinutes);

  // Consistency Master: 5 consecutive evaluated mocks with average >= 80%
  let consistencyMasterUnlockedAt = null;
  let best5WindowCount = Math.min(5, evaluatedSessions.filter((e) => e.score >= 80).length);
  if (evaluatedSessions.length >= 5) {
    for (let i = 0; i <= evaluatedSessions.length - 5; i++) {
      const windowSlice = evaluatedSessions.slice(i, i + 5);
      const avg =
        windowSlice.reduce((sum, e) => sum + e.score, 0) / 5;
      if (avg >= 80) {
        consistencyMasterUnlockedAt = windowSlice[4].completedAt;
        best5WindowCount = 5;
        break;
      }
    }
  }

  // Comeback: improve score by >= 20 percentage points compared with an earlier evaluated mock
  let maxScoreImprovement = 0;
  let comebackUnlockedAt = null;
  if (evaluatedSessions.length >= 2) {
    let minSoFar = evaluatedSessions[0].score;
    for (let i = 1; i < evaluatedSessions.length; i++) {
      const diff = evaluatedSessions[i].score - minSoFar;
      if (diff > maxScoreImprovement) {
        maxScoreImprovement = diff;
        if (diff >= 20 && !comebackUnlockedAt) {
          comebackUnlockedAt = evaluatedSessions[i].completedAt;
        }
      }
      if (evaluatedSessions[i].score < minSoFar) {
        minSoFar = evaluatedSessions[i].score;
      }
    }
  }

  // Skill-specific qualifying mocks (require completed mock in domain with score >= threshold,
  // and at least 1 evaluated question or session evaluation — never unlocked from a single question across 1 mock when 5 mocks are required)
  const countQualifyingSkillMocks = (keywords, minScore) => {
    const matches = evaluatedSessions.filter(
      (e) => e.score >= minScore && matchesDomain(e.item, keywords)
    );
    return {
      count: matches.length,
      unlockedAt:
        matches.length > 0 ? matches[matches.length - 1].completedAt : null,
      nthDate: (n) => (matches.length >= n ? matches[n - 1].completedAt : null),
    };
  };

  const frontendQual = countQualifyingSkillMocks(
    ["frontend", "react", "javascript", "ui", "web", "html", "css", "typescript"],
    80
  );
  const dsaQual = countQualifyingSkillMocks(
    ["dsa", "data structure", "algorithm", "coding", "dynamic programming", "trees", "graphs", "arrays"],
    80
  );
  const sysDesignQual = countQualifyingSkillMocks(
    ["system design", "architecture", "scalability", "distributed", "microservices"],
    80
  );
  const backendQual = countQualifyingSkillMocks(
    ["backend", "dbms", "database", "sql", "java", "node", "api", "spring", "operating system"],
    80
  );
  const aiMlQual = countQualifyingSkillMocks(
    ["ai", "ml", "machine learning", "deep learning", "python", "data science", "llm"],
    75
  );

  // Learning Achievements:
  // 1. First Weakness Fixed: A canonical skill where an earlier question/session scored < 65% and a later one scored >= 75%
  const allQuestions = extractAllEvaluatedQuestions([...chronological].reverse());
  const skillsChronological = new Map();
  for (const q of [...allQuestions].sort(
    (a, b) => new Date(a.completedAt || 0) - new Date(b.completedAt || 0)
  )) {
    for (const sk of q.skills || []) {
      if (!skillsChronological.has(sk)) {
        skillsChronological.set(sk, []);
      }
      skillsChronological.get(sk).push(q);
    }
  }

  let weaknessFixed = false;
  let weaknessFixedAt = null;
  let weaknessFixedTopic = null;
  for (const [skillName, qList] of skillsChronological.entries()) {
    if (qList.length < 2) continue;
    let sawWeak = false;
    for (const q of qList) {
      if (q.score < 65) {
        sawWeak = true;
      } else if (sawWeak && q.score >= 75) {
        weaknessFixed = true;
        weaknessFixedAt = new Date(q.completedAt || now);
        weaknessFixedTopic = skillName;
        break;
      }
    }
    if (weaknessFixed) break;
  }

  // 2. Consistent Learner: Complete 3 action-plan tasks OR accumulate 120 minutes of verified completed mocks
  const completedTasks = Array.isArray(insightState?.actionPlan)
    ? insightState.actionPlan.filter((t) => t.completed)
    : [];
  const totalPracticeMinutes = chronological.reduce(
    (sum, i) => sum + (typeof i.durationMinutes === "number" && i.durationMinutes > 0 ? i.durationMinutes : 0),
    0
  );
  const minuteMilestones = Math.min(3, Math.floor(totalPracticeMinutes / 40));
  const learningMilestonesDone = Math.min(3, Math.max(completedTasks.length, minuteMilestones));
  const consistentLearnerUnlocked =
    completedTasks.length >= 3 || totalPracticeMinutes >= 120;
  const consistentLearnerAt =
    completedTasks.length >= 3
      ? completedTasks[2]?.completedAt || now
      : chronological[chronological.length - 1]?.completedAt || now;

  // 3. Improvement Master: Strictly increasing scores across 3 consecutive evaluated mocks
  let maxConsecutiveImprovements = evaluatedSessions.length > 0 ? 1 : 0;
  let currentImprRun = evaluatedSessions.length > 0 ? 1 : 0;
  let improvementMasterAt = null;
  for (let i = 1; i < evaluatedSessions.length; i++) {
    if (evaluatedSessions[i].score > evaluatedSessions[i - 1].score) {
      currentImprRun += 1;
      if (currentImprRun > maxConsecutiveImprovements) {
        maxConsecutiveImprovements = currentImprRun;
      }
      if (currentImprRun >= 3 && !improvementMasterAt) {
        improvementMasterAt = evaluatedSessions[i].completedAt;
      }
    } else {
      currentImprRun = 1;
    }
  }

  // 4. Goal Achiever: Reach configured weekly mock goal OR target readiness score OR complete an action plan task
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
  const weeklyMocksCount = chronological.filter(
    (i) => new Date(i.completedAt) >= weekAgo
  ).length;
  const weeklyMockGoal = insightState?.goals?.weeklyMockGoal || 3;
  const targetReadinessScore = insightState?.goals?.targetReadinessScore || 80;
  const readinessObj = computeReadinessIndex(
    [...chronological].reverse(),
    allQuestions
  );
  const readinessMet =
    typeof readinessObj?.score === "number" &&
    readinessObj.score >= targetReadinessScore;
  const weeklyGoalMet = weeklyMocksCount >= weeklyMockGoal && weeklyMockGoal > 0;
  const goalAchieverUnlocked =
    weeklyGoalMet || readinessMet || completedTasks.length >= 1;
  const goalAchieverProgress = goalAchieverUnlocked
    ? 1
    : weeklyMockGoal > 0
    ? Number(Math.min(0.95, weeklyMocksCount / weeklyMockGoal).toFixed(2))
    : 0;

  // Map each definition to its live calculated state
  const results = new Map();

  for (const def of ACHIEVEMENT_DEFINITIONS) {
    if (!def.active) continue;

    let unlocked = false;
    let currentValue = 0;
    let targetValue = def.targetValue;
    let progressText = "";
    let remainingText = "";
    let unlockReason = "";
    let qualifiedAt = null;

    switch (def.achievementId) {
      case "first_mock":
      case "five_mocks":
      case "ten_mocks":
      case "twenty_five_mocks":
      case "fifty_mocks":
      case "interview_veteran": {
        currentValue = Math.min(targetValue, totalCompletedCount);
        unlocked = totalCompletedCount >= targetValue;
        qualifiedAt = unlocked ? chronological[targetValue - 1]?.completedAt : null;
        const rem = Math.max(0, targetValue - totalCompletedCount);
        progressText = `${currentValue} / ${targetValue} completed`;
        remainingText =
          rem === 0
            ? "Milestone completed"
            : `Complete ${rem} more mock interview${rem === 1 ? "" : "s"}`;
        unlockReason = `Completed ${targetValue} mock interview${targetValue === 1 ? "" : "s"}`;
        break;
      }

      case "first_80_percent":
      case "ninety_percent_club":
      case "perfect_performance": {
        const firstQualifying = evaluatedSessions.find((e) => e.score >= targetValue);
        currentValue = Math.min(targetValue, highestScore);
        unlocked = Boolean(firstQualifying);
        qualifiedAt = firstQualifying ? firstQualifying.completedAt : null;
        const gap = Math.max(0, targetValue - highestScore);
        progressText =
          evaluatedSessions.length > 0
            ? `Best score: ${highestScore}% / ${targetValue}%`
            : `0% / ${targetValue}% (No evaluated mocks yet)`;
        remainingText = unlocked
          ? `Unlocked with ${firstQualifying.score}% score`
          : evaluatedSessions.length > 0
          ? `${gap}% higher score needed in a mock`
          : `Score ${targetValue}%+ in a completed mock`;
        unlockReason = firstQualifying
          ? `Scored ${firstQualifying.score}% in "${firstQualifying.item.title}"`
          : "";
        break;
      }

      case "consistency_master": {
        currentValue = best5WindowCount;
        unlocked = Boolean(consistencyMasterUnlockedAt);
        qualifiedAt = consistencyMasterUnlockedAt;
        const rem = Math.max(0, 5 - currentValue);
        progressText = `${currentValue} / 5 qualifying 80%+ mocks`;
        remainingText = unlocked
          ? "Maintained 80%+ average over 5 mocks"
          : `Need ${rem} more 80%+ mock${rem === 1 ? "" : "s"} for a 5-mock 80%+ window`;
        unlockReason = "Maintained an 80%+ average across 5 completed mocks";
        break;
      }

      case "comeback": {
        currentValue = Math.min(20, Math.max(0, maxScoreImprovement));
        unlocked = maxScoreImprovement >= 20 && Boolean(comebackUnlockedAt);
        qualifiedAt = comebackUnlockedAt;
        const rem = Math.max(0, 20 - currentValue);
        progressText =
          evaluatedSessions.length >= 2
            ? `Best jump: +${maxScoreImprovement}% / +20%`
            : `Need at least 2 evaluated mocks (${evaluatedSessions.length}/2)`;
        remainingText = unlocked
          ? `Improved by +${maxScoreImprovement}% over a previous mock`
          : evaluatedSessions.length < 2
          ? "Complete at least 2 mocks to measure score improvement"
          : `Improve by ${rem}% more over an earlier mock score`;
        unlockReason = `Improved mock score by +${maxScoreImprovement}%`;
        break;
      }

      case "streak_3_day":
      case "streak_7_day":
      case "streak_14_day":
      case "streak_30_day":
      case "streak_100_day": {
        const bestStreak = streakInfo.longestStreak;
        const activeStreak = streakInfo.currentStreak;
        unlocked = bestStreak >= targetValue;
        currentValue = unlocked ? targetValue : Math.min(targetValue, activeStreak);
        const ts = streakInfo.streakMilestoneTimestamps.get(targetValue);
        qualifiedAt = unlocked ? (ts ? new Date(ts) : now) : null;
        const rem = Math.max(0, targetValue - currentValue);
        progressText = `${currentValue} / ${targetValue} consecutive days`;
        remainingText = unlocked
          ? `${targetValue}-day streak achieved`
          : `Practice on ${rem} more consecutive day${rem === 1 ? "" : "s"}`;
        unlockReason = `Reached a ${targetValue}-day interview practice streak`;
        break;
      }

      case "frontend_master": {
        currentValue = Math.min(targetValue, frontendQual.count);
        unlocked = frontendQual.count >= targetValue;
        qualifiedAt = frontendQual.nthDate(targetValue);
        const rem = Math.max(0, targetValue - frontendQual.count);
        progressText = `${frontendQual.count} / ${targetValue} qualifying frontend mocks`;
        remainingText = unlocked
          ? "Completed 5 Frontend mocks with 80%+ score"
          : `Complete ${rem} more Frontend mock${rem === 1 ? "" : "s"} scoring 80%+`;
        unlockReason = "Scored 80%+ in 5 Frontend mock interviews";
        break;
      }

      case "dsa_specialist": {
        currentValue = Math.min(targetValue, dsaQual.count);
        unlocked = dsaQual.count >= targetValue;
        qualifiedAt = dsaQual.nthDate(targetValue);
        const rem = Math.max(0, targetValue - dsaQual.count);
        progressText = `${dsaQual.count} / ${targetValue} qualifying DSA mocks`;
        remainingText = unlocked
          ? "Completed 5 DSA mocks with 80%+ score"
          : `Complete ${rem} more DSA mock${rem === 1 ? "" : "s"} scoring 80%+`;
        unlockReason = "Scored 80%+ in 5 DSA mock interviews";
        break;
      }

      case "system_design_pro": {
        currentValue = Math.min(targetValue, sysDesignQual.count);
        unlocked = sysDesignQual.count >= targetValue;
        qualifiedAt = sysDesignQual.nthDate(targetValue);
        const rem = Math.max(0, targetValue - sysDesignQual.count);
        progressText = `${sysDesignQual.count} / ${targetValue} qualifying system-design mocks`;
        remainingText = unlocked
          ? "Completed 5 System Design mocks with 80%+ score"
          : `Complete ${rem} more System Design mock${rem === 1 ? "" : "s"} scoring 80%+`;
        unlockReason = "Scored 80%+ in 5 System Design mock interviews";
        break;
      }

      case "backend_expert": {
        currentValue = Math.min(targetValue, backendQual.count);
        unlocked = backendQual.count >= targetValue;
        qualifiedAt = backendQual.nthDate(targetValue);
        const rem = Math.max(0, targetValue - backendQual.count);
        progressText = `${backendQual.count} / ${targetValue} qualifying backend mocks`;
        remainingText = unlocked
          ? "Completed 5 Backend mocks with 80%+ score"
          : `Complete ${rem} more Backend mock${rem === 1 ? "" : "s"} scoring 80%+`;
        unlockReason = "Scored 80%+ in 5 Backend mock interviews";
        break;
      }

      case "ai_ml_explorer": {
        currentValue = Math.min(targetValue, aiMlQual.count);
        unlocked = aiMlQual.count >= targetValue;
        qualifiedAt = aiMlQual.nthDate(targetValue);
        const rem = Math.max(0, targetValue - aiMlQual.count);
        progressText = `${aiMlQual.count} / ${targetValue} qualifying AI/ML mocks`;
        remainingText = unlocked
          ? "Completed 3 AI/ML mocks with 75%+ score"
          : `Complete ${rem} more AI/ML mock${rem === 1 ? "" : "s"} scoring 75%+`;
        unlockReason = "Scored 75%+ in 3 AI/ML mock interviews";
        break;
      }

      case "first_weakness_fixed": {
        currentValue = weaknessFixed ? 1 : 0;
        unlocked = weaknessFixed;
        qualifiedAt = weaknessFixedAt;
        progressText = weaknessFixed
          ? `1 / 1 skill improved (${weaknessFixedTopic})`
          : "0 / 1 weak skill (<65%) raised to 75%+";
        remainingText = weaknessFixed
          ? `Improved ${weaknessFixedTopic} from <65% to 75%+`
          : "Re-practice a topic where you scored <65% and achieve 75%+";
        unlockReason = weaknessFixed
          ? `Raised ${weaknessFixedTopic} performance above 75%`
          : "";
        break;
      }

      case "consistent_learner": {
        currentValue = learningMilestonesDone;
        unlocked = consistentLearnerUnlocked;
        qualifiedAt = consistentLearnerUnlocked ? consistentLearnerAt : null;
        const rem = Math.max(0, 3 - currentValue);
        progressText = `${currentValue} / 3 learning milestones (${totalPracticeMinutes}m practiced)`;
        remainingText = unlocked
          ? "Completed learning consistency requirement"
          : `Complete ${rem} more Action Plan task${rem === 1 ? "" : "s"} or practice ${Math.max(0, 120 - totalPracticeMinutes)} more mins`;
        unlockReason =
          completedTasks.length >= 3
            ? "Completed 3 personalized Action Plan tasks"
            : `Completed ${totalPracticeMinutes} minutes of interview practice`;
        break;
      }

      case "improvement_master": {
        currentValue = Math.min(3, maxConsecutiveImprovements);
        unlocked = maxConsecutiveImprovements >= 3 && Boolean(improvementMasterAt);
        qualifiedAt = improvementMasterAt;
        const rem = Math.max(0, 3 - currentValue);
        progressText = `${currentValue} / 3 consecutive improving mocks`;
        remainingText = unlocked
          ? "Achieved 3 consecutive score improvements"
          : `Improve your score in ${rem} more consecutive mock${rem === 1 ? "" : "s"}`;
        unlockReason = "Achieved strictly increasing scores across 3 consecutive mocks";
        break;
      }

      case "goal_achiever": {
        currentValue = goalAchieverUnlocked ? 1 : goalAchieverProgress;
        unlocked = goalAchieverUnlocked;
        qualifiedAt = goalAchieverUnlocked
          ? completedTasks[0]?.completedAt ||
            chronological[chronological.length - 1]?.completedAt ||
            now
          : null;
        progressText = goalAchieverUnlocked
          ? "1 / 1 preparation goal achieved"
          : `Weekly mocks: ${weeklyMocksCount} / ${weeklyMockGoal}`;
        remainingText = goalAchieverUnlocked
          ? "Completed weekly mock or action-plan preparation goal"
          : `Complete ${Math.max(1, weeklyMockGoal - weeklyMocksCount)} more mock${
              weeklyMockGoal - weeklyMocksCount === 1 ? "" : "s"
            } this week or finish an Action Plan task`;
        unlockReason = weeklyGoalMet
          ? `Met weekly goal of ${weeklyMockGoal} completed mocks`
          : readinessMet
          ? `Reached target readiness score of ${targetReadinessScore}%`
          : "Completed a personalized preparation goal";
        break;
      }

      default:
        break;
    }

    const progressPercent =
      targetValue > 0
        ? Math.max(0, Math.min(100, Math.round((currentValue / targetValue) * 100)))
        : 0;

    results.set(def.achievementId, {
      ...def,
      unlocked,
      currentValue,
      targetValue,
      progressPercent,
      progressText,
      remainingText,
      unlockReason,
      qualifiedAt: qualifiedAt ? new Date(qualifiedAt) : null,
    });
  }

  return {
    evaluatedMap: results,
    streakInfo,
    totalCompletedMocks: totalCompletedCount,
    highestScore,
  };
}

/**
 * Synchronize & persist unlocked achievements in MongoDB idempotently.
 * - Never creates duplicate unlock records for the same (userId, achievementId).
 * - Preserves original `unlockedAt` timestamp once unlocked.
 * - Tracks `newlyUnlocked` achievements whose `notified` flag is false so the frontend
 *   can show celebratory unlock notifications once and never repeat old ones.
 */
export async function syncAndGetUserAchievements(userId, options = {}) {
  const tzOffsetMinutes = Number(options.tzOffset) || 0;
  const now = options.now ? new Date(options.now) : new Date();

  const [completedInterviews, existingUnlocks, insightState, userDoc] =
    await Promise.all([
      getCanonicalCompletedInterviews(userId, { sortOrder: 1 }),
      Achievement.find({ userId }).lean(),
      AIInsightState.findOne({ userId }),
      User.findById(userId).select("name email targetRole").lean(),
    ]);

  const { evaluatedMap, streakInfo, totalCompletedMocks, highestScore } =
    evaluateAchievementMetrics({
      completedInterviews,
      insightState,
      now,
      tzOffsetMinutes,
    });

  // Index existing persisted records by achievementId (or title for legacy records)
  const existingById = new Map();
  for (const rec of existingUnlocks) {
    if (rec.achievementId) {
      existingById.set(rec.achievementId, rec);
    } else if (rec.title) {
      const matchedDef = ACHIEVEMENT_DEFINITIONS.find(
        (d) => d.title.toLowerCase() === String(rec.title).toLowerCase()
      );
      if (matchedDef) {
        existingById.set(matchedDef.achievementId, rec);
      }
    }
  }

  const newlyUnlocked = [];
  const mergedAchievements = [];

  for (const def of ACHIEVEMENT_DEFINITIONS) {
    if (!def.active) continue;

    const calc = evaluatedMap.get(def.achievementId);
    const existing = existingById.get(def.achievementId);

    const isUnlocked = Boolean((existing && existing.unlocked) || calc?.unlocked);
    let unlockedAt = existing?.unlockedAt || calc?.qualifiedAt || null;
    let unlockReason =
      existing?.unlockReason || calc?.unlockReason || def.description;
    let notified = Boolean(existing?.notified);

    // If newly unlocked (or unlocked in calculation and not yet persisted in MongoDB), upsert idempotently
    if (isUnlocked && (!existing || !existing.unlocked || !existing.achievementId)) {
      const resolvedUnlockDate = unlockedAt ? new Date(unlockedAt) : now;
      unlockedAt = resolvedUnlockDate;

      const saved = await Achievement.findOneAndUpdate(
        { userId, achievementId: def.achievementId },
        {
          $setOnInsert: {
            userId,
            achievementId: def.achievementId,
            unlockedAt: resolvedUnlockDate,
            notified: false,
          },
          $set: {
            icon: def.icon,
            title: def.title,
            description: def.description,
            category: def.category,
            rarity: def.rarity,
            unlocked: true,
            unlockReason,
          },
        },
        { upsert: true, returnDocument: "after" }
      );

      if (saved) {
        unlockedAt = saved.unlockedAt || resolvedUnlockDate;
        notified = Boolean(saved.notified);
      }
    }

    const formattedEarnedDate =
      isUnlocked && unlockedAt
        ? new Date(unlockedAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : null;

    const formattedEarnedDateTime =
      isUnlocked && unlockedAt
        ? `${new Date(unlockedAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })} · ${new Date(unlockedAt).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          })}`
        : null;

    const itemPayload = {
      id: def.achievementId,
      achievementId: def.achievementId,
      displayOrder: def.displayOrder,
      icon: def.icon,
      title: def.title,
      description: def.description,
      category: def.category,
      categoryAliases: def.categoryAliases,
      rarity: def.rarity,
      unlocked: isUnlocked,
      status: isUnlocked ? "Unlocked" : "Locked",
      unlockedAt: isUnlocked && unlockedAt ? new Date(unlockedAt).toISOString() : null,
      earnedDate: formattedEarnedDate,
      earnedDateTime: formattedEarnedDateTime,
      // Card bottom text: actual earned date when unlocked, real progress when locked
      date: isUnlocked
        ? formattedEarnedDate
        : `${calc.progressText} · ${calc.remainingText}`,
      unlockCriteria: def.unlockCriteriaText,
      unlockReason: isUnlocked ? unlockReason : null,
      progress: {
        current: calc.currentValue,
        target: calc.targetValue,
        percent: isUnlocked ? 100 : calc.progressPercent,
        unit: def.unit,
        progressText: calc.progressText,
        remainingText: isUnlocked ? "Completed" : calc.remainingText,
      },
      notified,
    };

    if (isUnlocked && !notified) {
      newlyUnlocked.push(itemPayload);
    }

    mergedAchievements.push(itemPayload);
  }

  // Sort by displayOrder
  mergedAchievements.sort((a, b) => a.displayOrder - b.displayOrder);

  // Compute Interview Journey overall progress (Phase 6)
  const totalAchievements = mergedAchievements.length;
  const unlockedCount = mergedAchievements.filter((a) => a.unlocked).length;
  const lockedCount = totalAchievements - unlockedCount;
  const overallProgressPercent =
    totalAchievements > 0
      ? Math.round((unlockedCount / totalAchievements) * 100)
      : 0;

  // Next Milestone Recommendation (Phase 14):
  // Find the locked achievement with the highest progress percentage (tie-break by displayOrder)
  const lockedAchievements = mergedAchievements.filter((a) => !a.unlocked);
  const sortedCandidates = [...lockedAchievements].sort((a, b) => {
    if (b.progress.percent !== a.progress.percent) {
      return b.progress.percent - a.progress.percent;
    }
    return a.displayOrder - b.displayOrder;
  });

  const nextMilestone =
    sortedCandidates.length > 0
      ? {
          achievementId: sortedCandidates[0].achievementId,
          title: sortedCandidates[0].title,
          icon: sortedCandidates[0].icon,
          category: sortedCandidates[0].category,
          rarity: sortedCandidates[0].rarity,
          currentProgress: sortedCandidates[0].progress.progressText,
          remainingRequirement: sortedCandidates[0].progress.remainingText,
          progressPercent: sortedCandidates[0].progress.percent,
          suggestedAction: sortedCandidates[0].progress.remainingText,
          summaryText: `Next milestone: ${sortedCandidates[0].title} — ${sortedCandidates[0].progress.progressText}. ${sortedCandidates[0].progress.remainingText}.`,
        }
      : null;

  // Recent Milestones Timeline (Phase 11):
  // Latest 4 unlocked achievements sorted by actual unlockedAt descending
  const unlockedSortedDesc = mergedAchievements
    .filter((a) => a.unlocked && a.unlockedAt)
    .sort(
      (a, b) =>
        new Date(b.unlockedAt).getTime() - new Date(a.unlockedAt).getTime()
    );

  const recentMilestones = unlockedSortedDesc.slice(0, 4).map((item, idx) => ({
    number: String(idx + 1).padStart(2, "0"),
    achievementId: item.achievementId,
    icon: item.icon,
    title: item.title,
    description: item.description,
    rarity: item.rarity,
    category: item.category,
    unlockedAt: item.unlockedAt,
    date: item.earnedDateTime || item.earnedDate,
    unlockReason: item.unlockReason,
  }));

  logCanonicalDiagnostics("Achievements", userId, {
    completedSessions: totalCompletedMocks,
    evaluatedSessions: completedInterviews.filter((i) => getValidScore(i) !== null).length,
    unlockedAchievements: unlockedCount,
  });

  return {
    user: userDoc
      ? {
          name: userDoc.name,
          targetRole: userDoc.targetRole || "Software Engineering Track",
        }
      : null,
    streak: {
      currentStreak: streakInfo.currentStreak,
      longestStreak: streakInfo.longestStreak,
      activeDaysCount: streakInfo.activeDaysCount,
    },
    journeyProgress: {
      totalAchievements,
      unlockedCount,
      lockedCount,
      overallProgressPercent,
      totalCompletedMocks,
      highestScore,
      nextMilestone,
    },
    achievements: mergedAchievements,
    recentMilestones,
    nextMilestone,
    unnotifiedUnlocks: newlyUnlocked,
  };
}

/**
 * Mark newly unlocked achievements as notified so the celebratory toast/modal only appears once.
 */
export async function acknowledgeAchievementNotifications(
  userId,
  achievementIds = []
) {
  const filter = { userId, unlocked: true, notified: false };
  if (Array.isArray(achievementIds) && achievementIds.length > 0) {
    filter.achievementId = { $in: achievementIds.map(String) };
  }

  await Achievement.updateMany(filter, {
    $set: {
      notified: true,
      notifiedAt: new Date(),
    },
  });
}

/**
 * Generate a clean, privacy-safe share payload for an unlocked achievement (Phase 13).
 * Never exposes email addresses, internal MongoDB userIds, or session IDs.
 */
export async function buildShareableAchievementCard(userId, achievementId) {
  const data = await syncAndGetUserAchievements(userId);
  const found = data.achievements.find(
    (a) => a.achievementId === achievementId || String(a.id) === String(achievementId)
  );

  if (!found) {
    const err = new Error("Achievement not found");
    err.statusCode = 404;
    throw err;
  }

  if (!found.unlocked) {
    const err = new Error("Only unlocked achievements can be shared");
    err.statusCode = 400;
    throw err;
  }

  const candidateDisplayName = data.user?.name || "Prepzo Candidate";

  return {
    brand: "Prepzo AI Interview Coach",
    candidateName: candidateDisplayName,
    achievementId: found.achievementId,
    title: found.title,
    description: found.description,
    icon: found.icon,
    category: found.category,
    rarity: found.rarity,
    earnedDate: found.earnedDate,
    unlockReason: found.unlockReason || found.description,
    shareText: `🏆 Unlocked "${found.title}" (${found.rarity}) on Prepzo AI Interview Coach! ${found.description} · Earned ${found.earnedDate}.`,
  };
}
