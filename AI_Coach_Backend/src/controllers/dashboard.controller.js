import mongoose from "mongoose";
import Interview from "../models/Interview.js";
import User from "../models/User.js";
import {
  getCanonicalCompletedInterviews,
  getValidScore,
  getValidatedDurationMinutes,
  logCanonicalDiagnostics,
} from "../services/canonicalInterview.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const clampPercent = (value) => Math.max(0, Math.min(100, Math.round(value || 0)));

function getLocalDate(date, tzOffsetMinutes = 0) {
  const d = new Date(date);
  return new Date(d.getTime() - tzOffsetMinutes * 60 * 1000);
}

function dayKey(date, tzOffsetMinutes = 0) {
  const d = getLocalDate(date, tzOffsetMinutes);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
}

function formatMinutes(totalMinutes = 0) {
  const mins = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(mins / 60);
  const remainingMins = mins % 60;
  if (hours === 0) return `${remainingMins}m`;
  return `${hours}h ${remainingMins}m`;
}

function calculateStreaks(interviews, now = new Date(), tzOffsetMinutes = 0) {
  const activeDaysSet = new Set(
    interviews
      .filter((item) => item.completedAt || item.createdAt)
      .map((item) => dayKey(item.completedAt || item.createdAt, tzOffsetMinutes))
  );

  const localNow = getLocalDate(now, tzOffsetMinutes);
  const todayKey = dayKey(now, tzOffsetMinutes);

  // Current streak calculation
  let currentStreak = 0;
  let cursor = new Date(Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate()));

  if (!activeDaysSet.has(todayKey)) {
    cursor = new Date(cursor.getTime() - DAY_MS);
  }

  while (activeDaysSet.has(dayKey(cursor, 0))) {
    currentStreak += 1;
    cursor = new Date(cursor.getTime() - DAY_MS);
  }

  // Longest streak calculation across all time
  let longestStreak = 0;
  const sortedDates = [...activeDaysSet].sort();
  let tempStreak = 0;
  let prevDate = null;

  for (const dateStr of sortedDates) {
    const currentDate = new Date(`${dateStr}T00:00:00Z`);
    if (prevDate) {
      const diffDays = Math.round((currentDate.getTime() - prevDate.getTime()) / DAY_MS);
      if (diffDays === 1) {
        tempStreak += 1;
      } else {
        tempStreak = 1;
      }
    } else {
      tempStreak = 1;
    }
    if (tempStreak > longestStreak) {
      longestStreak = tempStreak;
    }
    prevDate = currentDate;
  }

  return {
    currentStreak,
    longestStreak: Math.max(currentStreak, longestStreak),
  };
}

function mapCellBg(count, score) {
  if (!count) return "#1e1e20"; // unlit/empty cell
  if (score < 55) return "#8a4a3d";
  if (score < 65) return "#7d6733";
  if (score < 75) return "#4a5c4a";
  if (score < 85) return "#5c7550";
  return "#c9a24b"; // top score / gold
}

function buildHeatmap14Days(interviews, now = new Date(), tzOffsetMinutes = 0) {
  // 14 days ending today in user timezone (7 columns x 2 rows)
  const cells = [];
  const localNow = getLocalDate(now, tzOffsetMinutes);
  const startDay = new Date(Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate()));
  startDay.setUTCDate(startDay.getUTCDate() - 13);

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  for (let i = 0; i < 14; i++) {
    const date = new Date(startDay.getTime() + i * DAY_MS);
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
      date.getUTCDate()
    ).padStart(2, "0")}`;

    const daySessions = interviews.filter((item) => {
      const sessionDate = item.completedAt || item.createdAt;
      return sessionDate && dayKey(sessionDate, tzOffsetMinutes) === key;
    });

    const count = daySessions.length;
    const scores = daySessions.map((s) => Number(s.score) || 0);
    const avgScore = count ? clampPercent(scores.reduce((a, b) => a + b, 0) / count) : 0;
    const totalMinutes = daySessions.reduce(
      (sum, s) => sum + (Number(s.durationMinutes) || 0),
      0
    );

    // Extract topics or primary skill
    const allTopics = daySessions.flatMap((s) => s.topics || []);
    const uniqueTopics = [...new Set(allTopics.filter(Boolean))];
    const skillName = uniqueTopics.length > 0
      ? uniqueTopics.slice(0, 2).join(", ")
      : count > 0
      ? "Practice session"
      : "Rest day";

    const diff = count === 0 ? "None" : avgScore >= 80 ? "Easy" : avgScore >= 65 ? "Medium" : "Hard";
    const displayDate = `${dayLabels[date.getUTCDay()]}, ${monthNames[date.getUTCMonth()]} ${date.getUTCDate()}`;

    cells.push({
      date: key,
      displayDate,
      skill: skillName,
      acc: avgScore,
      count,
      time: count > 0 ? formatMinutes(totalMinutes) : "0m",
      diff,
      bg: mapCellBg(count, avgScore),
    });
  }

  return cells;
}

function buildWeeklyProgress(interviews, now = new Date(), tzOffsetMinutes = 0) {
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const X_COORDS = [10, 60, 110, 160, 210, 260, 310];
  const DELAYS = ["1.4s", "1.45s", "1.5s", "1.55s", "1.6s", "1.65s", "1.7s"];

  const localNow = getLocalDate(now, tzOffsetMinutes);
  const currentDayOfWeek = (localNow.getUTCDay() + 6) % 7; // Monday = 0, Sunday = 6
  const weekStart = new Date(Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate()));
  weekStart.setUTCDate(weekStart.getUTCDate() - currentDayOfWeek);

  const daysData = [];
  const points = [];
  let totalWeekScore = 0;
  let scoreCount = 0;
  let bestDayScore = 0;
  let totalSessions = 0;

  for (let i = 0; i < 7; i++) {
    const date = new Date(weekStart.getTime() + i * DAY_MS);
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(
      date.getUTCDate()
    ).padStart(2, "0")}`;

    const daySessions = interviews.filter((item) => {
      const sessionDate = item.completedAt || item.createdAt;
      return sessionDate && dayKey(sessionDate, tzOffsetMinutes) === key;
    });

    const count = daySessions.length;
    totalSessions += count;

    let dayAvgScore = 0;
    if (count > 0) {
      const scores = daySessions.map((s) => Number(s.score) || 0);
      dayAvgScore = clampPercent(scores.reduce((a, b) => a + b, 0) / count);
      totalWeekScore += dayAvgScore;
      scoreCount += 1;
      if (dayAvgScore > bestDayScore) {
        bestDayScore = dayAvgScore;
      }
    }

    // Map score 0-100 to SVG y-coord (viewBox: 0 0 320 120)
    // 100% -> y: 15, 0% -> y: 105
    const y = Math.round(105 - (dayAvgScore / 100) * 85);

    points.push({
      x: X_COORDS[i],
      y,
      delay: DELAYS[i],
      score: dayAvgScore,
      sessions: count,
    });

    daysData.push({
      day: DAYS[i],
      date: key,
      sessions: count,
      averageScore: dayAvgScore,
    });
  }

  const avgWeekScore = scoreCount > 0 ? Math.round(totalWeekScore / scoreCount) : 0;

  return {
    days: DAYS,
    points,
    daysData,
    miniStats: {
      avgScore: avgWeekScore,
      bestDay: bestDayScore,
      totalSessions,
    },
  };
}

function buildTrackMastery(interviews) {
  const trackDefinitions = [
    {
      no: "I — HR ROUND",
      title: "Culture and comms",
      desc: "Behavioural, culture-fit and soft-skill questions.",
      keywords: ["hr", "behavioral", "culture", "communication", "soft-skill"],
    },
    {
      no: "II — SOFTWARE ROUND",
      title: "Technical assessment",
      desc: "DSA, problem-solving and system design questions.",
      keywords: ["software", "technical", "dsa", "frontend", "backend", "full stack", "react", "node", "javascript", "python", "java", "coding"],
    },
    {
      no: "III — SYSTEM DESIGN",
      title: "Architecture deep-dive",
      desc: "Scalability, trade-offs and design walkthroughs.",
      keywords: ["system design", "architecture", "scalability", "distributed", "design"],
    },
  ];

  return trackDefinitions.map((track) => {
    const matchingInterviews = interviews.filter((interview) => {
      const role = String(interview.role || "").toLowerCase();
      const title = String(interview.title || "").toLowerCase();
      const topics = Array.isArray(interview.topics)
        ? interview.topics.map((t) => String(t).toLowerCase())
        : [];

      return track.keywords.some(
        (kw) =>
          role.includes(kw) ||
          title.includes(kw) ||
          topics.some((t) => t.includes(kw))
      );
    });

    let mastery = 0;
    if (matchingInterviews.length > 0) {
      const scores = matchingInterviews.map((item) => Number(item.score) || 0);
      mastery = clampPercent(scores.reduce((a, b) => a + b, 0) / scores.length);
    }

    return {
      no: track.no,
      title: track.title,
      desc: track.desc,
      mastery,
      sessions: matchingInterviews.length,
    };
  });
}

function calculateXpAndStars(interviews) {
  let totalXp = 0;
  for (const interview of interviews) {
    const score = Number(interview.score) || 0;
    totalXp += 50 + Math.round(score * 0.5);
  }

  const levelTarget = 500;
  const currentLevel = Math.floor(totalXp / levelTarget) + 1;
  const currentLevelXp = totalXp % levelTarget;
  const xpWidth = Math.min(100, Math.round((currentLevelXp / levelTarget) * 100));

  const scores = interviews.map((item) => Number(item.score) || 0);
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;

  let starCount = 0;
  if (avg >= 85) starCount = 5;
  else if (avg >= 72) starCount = 4;
  else if (avg >= 55) starCount = 3;
  else if (avg >= 35) starCount = 2;
  else if (avg > 0) starCount = 1;

  return {
    totalXp,
    currentLevel,
    currentLevelXp,
    levelTarget,
    xpWidth,
    starCount,
  };
}

export const getDashboardSummary = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({ success: false, message: "Valid authentication required." });
    }

    const tzOffsetMinutes = Number(req.query?.tzOffset) || 0;
    const filterTrack = typeof req.query?.track === "string" ? req.query.track.trim().toLowerCase() : "";
    const filterRange = typeof req.query?.range === "string" ? req.query.range.trim().toLowerCase() : "";

    const [user, allInterviews] = await Promise.all([
      User.findById(userId).select("name email createdAt").lean(),
      getCanonicalCompletedInterviews(userId, {
        sortOrder: -1,
        select:
          "userId title track topics role status score rating durationMinutes startedAt completedAt createdAt evaluation questions",
      }),
    ]);

    logCanonicalDiagnostics("Dashboard", userId, {
      completedSessions: allInterviews.length,
    });

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const now = new Date();

    // Apply track filtering if requested
    let interviews = allInterviews;
    if (filterTrack && filterTrack !== "all") {
      interviews = allInterviews.filter((item) => {
        const role = String(item.role || "").toLowerCase();
        const title = String(item.title || "").toLowerCase();
        return role.includes(filterTrack) || title.includes(filterTrack);
      });
    }

    // Apply range filtering if requested
    if (filterRange === "week") {
      const weekCutoff = new Date(now.getTime() - 7 * DAY_MS);
      interviews = interviews.filter((item) => new Date(item.completedAt) >= weekCutoff);
    } else if (filterRange === "month") {
      const monthCutoff = new Date(now.getTime() - 30 * DAY_MS);
      interviews = interviews.filter((item) => new Date(item.completedAt) >= monthCutoff);
    }

    const scores = interviews
      .map((item) => getValidScore(item))
      .filter((s) => s !== null);
    const averageScore = scores.length
      ? clampPercent(scores.reduce((sum, score) => sum + score, 0) / scores.length)
      : 0;

    // Readiness index (last 5 mocks average)
    const lastFive = interviews
      .map((item) => getValidScore(item))
      .filter((s) => s !== null)
      .slice(0, 5);
    const readinessIndex = lastFive.length
      ? clampPercent(lastFive.reduce((sum, score) => sum + score, 0) / lastFive.length)
      : 0;

    // Streaks (computed against all user interviews for accurate streak tracking)
    const { currentStreak, longestStreak } = calculateStreaks(allInterviews, now, tzOffsetMinutes);

    // Weekly progress & heatmap
    const heatmap = buildHeatmap14Days(allInterviews, now, tzOffsetMinutes);
    const weeklyChartData = buildWeeklyProgress(allInterviews, now, tzOffsetMinutes);

    // This week vs previous week counts & minutes
    const localNow = getLocalDate(now, tzOffsetMinutes);
    const startOfWeek = new Date(Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate()));
    startOfWeek.setUTCDate(startOfWeek.getUTCDate() - 6);

    const thisWeek = allInterviews.filter((item) => new Date(item.completedAt) >= startOfWeek);
    const prevWeekStart = new Date(startOfWeek.getTime() - 7 * DAY_MS);
    const previousWeek = allInterviews.filter((item) => {
      const d = new Date(item.completedAt);
      return d >= prevWeekStart && d < startOfWeek;
    });

    const totalMinutes = interviews.reduce(
      (sum, item) => sum + Math.max(0, getValidatedDurationMinutes(item) || 0),
      0
    );
    const weeklyMinutes = thisWeek.reduce(
      (sum, item) => sum + Math.max(0, getValidatedDurationMinutes(item) || 0),
      0
    );

    // Track masteries (computed from all interviews)
    const trackMastery = buildTrackMastery(allInterviews);

    // Find strongest track (using evaluated interviews by highest average score)
    const tracksGrouped = new Map();
    for (const item of allInterviews) {
      const s = getValidScore(item);
      if (s === null) continue;
      const roleName = String(item.track || item.role || "General").trim();
      const existing = tracksGrouped.get(roleName) || { scoreTotal: 0, count: 0 };
      existing.scoreTotal += s;
      existing.count += 1;
      tracksGrouped.set(roleName, existing);
    }

    let strongestTrack = allInterviews.length > 0 ? "—" : "Software";
    let strongestTrackScore = 0;
    if (tracksGrouped.size > 0) {
      const ranked = [...tracksGrouped.entries()]
        .map(([roleName, st]) => ({
          roleName,
          avg: Math.round(st.scoreTotal / st.count),
          count: st.count,
        }))
        .sort((a, b) => (b.avg !== a.avg ? b.avg - a.avg : b.count - a.count));
      strongestTrack = ranked[0].roleName;
      strongestTrackScore = ranked[0].avg;
    }

    // Monthly score delta calculation
    const startOfMonth = new Date(Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), 1));
    const startOfPrevMonth = new Date(Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth() - 1, 1));
    const thisMonthInterviews = allInterviews.filter((item) => new Date(item.completedAt) >= startOfMonth);
    const prevMonthInterviews = allInterviews.filter((item) => {
      const d = new Date(item.completedAt);
      return d >= startOfPrevMonth && d < startOfMonth;
    });

    const thisMonthAvg = thisMonthInterviews.length
      ? thisMonthInterviews.reduce((a, b) => a + (Number(b.score) || 0), 0) / thisMonthInterviews.length
      : averageScore;
    const prevMonthAvg = prevMonthInterviews.length
      ? prevMonthInterviews.reduce((a, b) => a + (Number(b.score) || 0), 0) / prevMonthInterviews.length
      : 0;

    let scoreDeltaMonth = "+0% this month";
    if (prevMonthInterviews.length > 0) {
      const diff = Math.round(thisMonthAvg - prevMonthAvg);
      scoreDeltaMonth = `${diff >= 0 ? "+" : ""}${diff}% this month`;
    } else if (thisMonthInterviews.length > 0) {
      scoreDeltaMonth = `${Math.round(thisMonthAvg)}% this month`;
    }

    // XP and stars
    const xpInfo = calculateXpAndStars(allInterviews);

    // Dynamic suggested questions count
    const suggestedQuestionsCount = Math.max(6, 14 - (allInterviews.length % 5));
    const allTopicsList = allInterviews.flatMap((i) => i.topics || []).filter(Boolean);
    const topTopics = [...new Set(allTopicsList)].slice(0, 3);

    return res.status(200).json({
      success: true,
      generatedAt: now.toISOString(),
      activeFilters: {
        track: filterTrack || "all",
        range: filterRange || "all",
        tzOffset: tzOffsetMinutes,
      },
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
      },
      stats: {
        interviewsDone: interviews.length,
        averageScore,
        scoreDeltaMonth,
        completedThisWeek: thisWeek.length,
        previousWeekCount: previousWeek.length,
        completedThisWeekDelta: `+${thisWeek.length} this week`,
        strongestTrack,
        strongestTrackScore,
        totalMinutes,
        formattedTotalTime: formatMinutes(totalMinutes),
        weeklyMinutes,
        formattedWeeklyTime: `+${Math.round(weeklyMinutes / 60)}h this week`,
        currentStreak,
        longestStreak,
        readinessIndex,
        suggestedQuestionsCount,
        topTopics,
      },
      heatmap,
      weeklyChart: weeklyChartData,
      trackMastery,
      xpProgress: {
        currentXp: xpInfo.currentLevelXp,
        targetXp: xpInfo.levelTarget,
        totalXp: xpInfo.totalXp,
        level: xpInfo.currentLevel,
        width: xpInfo.xpWidth,
      },
      starCount: xpInfo.starCount,
      recentInterviews: interviews.slice(0, 5).map((item) => {
        const validScore = getValidScore(item);
        return {
          id: String(item._id),
          title: item.title,
          role: item.role,
          topics: item.topics || [],
          score: validScore,
          hasScore: validScore !== null,
          rating:
            validScore !== null
              ? item.rating && item.rating !== "Pending"
                ? item.rating
                : item.score !== null
                ? item.rating || "Average"
                : "Not Evaluated"
              : item.rating === "Pending"
              ? "Evaluation Pending"
              : item.rating || "Not Evaluated",
          durationMinutes: Number(item.durationMinutes) || 0,
          completedAt: item.completedAt,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
};
