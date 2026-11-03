import bcrypt from "bcrypt";
import crypto from "node:crypto";
import mongoose from "mongoose";
import User, { SUPPORTED_TARGET_ROLES } from "../models/User.js";
import Feedback from "../models/Feedback.js";
import Interview from "../models/Interview.js";
import Achievement from "../models/Achievement.js";
import AIInsightState from "../models/AIInsightState.js";
import ResourceLearningState from "../models/ResourceLearningState.js";
import {
  getCanonicalCompletedInterviews,
} from "./canonicalInterview.service.js";
import { calculateActivityStreaks } from "./achievement.service.js";

function parseDeviceType(userAgent = "") {
  const ua = String(userAgent).toLowerCase();
  if (/mobile|android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test(ua)) {
    return /ipad|tablet/i.test(ua) ? "Tablet" : "Mobile";
  }
  return "Desktop";
}

function parseBrowserName(userAgent = "") {
  const ua = String(userAgent).toLowerCase();
  if (ua.includes("firefox")) return "Firefox";
  if (ua.includes("edg")) return "Edge";
  if (ua.includes("chrome")) return "Chrome";
  if (ua.includes("safari")) return "Safari";
  if (ua.includes("opera") || ua.includes("opr")) return "Opera";
  return "Web Browser";
}

export async function getUserSettings(userId, { userAgent = "", ipAddress = "127.0.0.1", tzOffset = 0 } = {}) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  let user = await User.findById(cleanUserId).select("-password -resetOtpHash -resetTokenHash");
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  // Ensure default sessions array exists and track the current session
  if (!Array.isArray(user.sessions) || user.sessions.length === 0) {
    const defaultSession = {
      sessionId: `sess-${crypto.randomBytes(8).toString("hex")}`,
      userAgent: userAgent || "Current Browser Session",
      ipAddress: ipAddress || "127.0.0.1",
      deviceType: parseDeviceType(userAgent),
      createdAt: new Date(),
      lastActive: new Date(),
    };
    user.sessions = [defaultSession];
    await user.save();
  } else {
    // Update lastActive on most recent session
    user.sessions[0].lastActive = new Date();
    await user.save();
  }

  const completedInterviews = await getCanonicalCompletedInterviews(cleanUserId);
  const { currentStreak } = calculateActivityStreaks(
    completedInterviews,
    new Date(),
    tzOffset
  );

  return {
    streak: currentStreak,
    profile: {
      id: user._id,
      name: user.name,
      email: user.email,
      headline: user.headline || "Software Engineering Track",
      targetRole: user.targetRole || "Software Engineer",
      university: user.university || "",
      education: user.education || "",
      bio: user.bio || "",
      avatarUrl: user.avatarUrl || "",
      membershipTier: user.membershipTier || "PRO",
      memberSince: user.createdAt,
    },
    appearance: {
      theme: user.appearance?.theme || "dark",
      accent: user.appearance?.accent || "gold",
    },
    notifications: {
      mocks: user.notifications?.mocks ?? true,
      performance: user.notifications?.performance ?? true,
      features: user.notifications?.features ?? false,
      frequency: user.notifications?.frequency || "daily",
    },
    interviewPreferences: {
      defaultDifficulty: user.interviewPreferences?.defaultDifficulty || "Medium",
      defaultDuration: user.interviewPreferences?.defaultDuration || "60 minutes",
      questionTypes: user.interviewPreferences?.questionTypes || "Mixed",
      codingLanguage: user.interviewPreferences?.codingLanguage || "JavaScript",
      preferredMode: user.interviewPreferences?.preferredMode || "both",
      targetRole: user.interviewPreferences?.targetRole || user.targetRole || "Software Engineer",
    },
    privacyPreferences: {
      retainTranscripts: user.privacyPreferences?.retainTranscripts ?? true,
      allowVisionAnalysis: user.privacyPreferences?.allowVisionAnalysis ?? true,
      shareAnonymizedMetrics: user.privacyPreferences?.shareAnonymizedMetrics ?? false,
    },
    sessions: (user.sessions || []).map((s, idx) => ({
      sessionId: s.sessionId,
      deviceType: s.deviceType || parseDeviceType(s.userAgent),
      browser: parseBrowserName(s.userAgent),
      userAgent: s.userAgent,
      ipAddress: s.ipAddress,
      createdAt: s.createdAt,
      lastActive: s.lastActive,
      isCurrent: idx === 0,
    })),
    billing: {
      tier: (user.membershipTier || "PRO").toUpperCase(),
      planName: String(user.membershipTier || "PRO").toUpperCase() === "PRO" ? "Pro Member" : "Free Plan",
      status: "Active",
      billingPeriod: "Annual",
      renewalDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
      features: [
        "Unlimited AI Mock Interviews",
        "Full Video & Audio Analysis Heatmaps",
        "Full Question Bank & Coding Evaluator",
        "Real-Time Copilot Recommendations",
        "Personalized Preparation Paths & AI Mentoring",
      ],
    },
  };
}

export async function updateProfileSettings(userId, payload = {}) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(cleanUserId);
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  const { name, headline, targetRole, university, education, bio, avatarUrl } = payload;

  if (name !== undefined) {
    const cleanName = String(name).trim();
    if (!cleanName) {
      const err = new Error("Name cannot be empty");
      err.statusCode = 400;
      throw err;
    }
    user.name = cleanName.slice(0, 100);
  }

  if (headline !== undefined) {
    user.headline = String(headline).trim().slice(0, 120);
  }

  if (targetRole !== undefined) {
    const cleanRole = String(targetRole).trim();
    user.targetRole = cleanRole;
    if (!user.interviewPreferences) user.interviewPreferences = {};
    user.interviewPreferences.targetRole = cleanRole;
  }

  if (university !== undefined) {
    user.university = String(university).trim().slice(0, 120);
  }

  if (education !== undefined) {
    user.education = String(education).trim().slice(0, 120);
  }

  if (bio !== undefined) {
    user.bio = String(bio).trim().slice(0, 500);
  }

  if (avatarUrl !== undefined) {
    user.avatarUrl = String(avatarUrl).trim().slice(0, 500);
  }

  await user.save();

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    headline: user.headline,
    targetRole: user.targetRole,
    university: user.university,
    education: user.education,
    bio: user.bio,
    avatarUrl: user.avatarUrl,
    membershipTier: user.membershipTier || "PRO",
    memberSince: user.createdAt,
  };
}

export async function updateAppearanceSettings(userId, { theme, accent }) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(cleanUserId);
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  const validThemes = ["dark", "light", "system"];
  const validAccents = ["gold", "green", "blue", "purple", "red"];

  if (theme !== undefined) {
    const cleanTheme = String(theme).toLowerCase().trim();
    if (!validThemes.includes(cleanTheme)) {
      const err = new Error(`Invalid theme. Allowed values: ${validThemes.join(", ")}`);
      err.statusCode = 400;
      throw err;
    }
    user.appearance = user.appearance || {};
    user.appearance.theme = cleanTheme;
  }

  if (accent !== undefined) {
    const cleanAccent = String(accent).toLowerCase().trim();
    if (!validAccents.includes(cleanAccent)) {
      const err = new Error(`Invalid accent color. Allowed values: ${validAccents.join(", ")}`);
      err.statusCode = 400;
      throw err;
    }
    user.appearance = user.appearance || {};
    user.appearance.accent = cleanAccent;
  }

  await user.save();

  return {
    theme: user.appearance.theme,
    accent: user.appearance.accent,
  };
}

export async function updateNotificationSettings(userId, payload = {}) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(cleanUserId);
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  user.notifications = user.notifications || {};

  if (typeof payload.mocks === "boolean") {
    user.notifications.mocks = payload.mocks;
  }
  if (typeof payload.performance === "boolean") {
    user.notifications.performance = payload.performance;
  }
  if (typeof payload.features === "boolean") {
    user.notifications.features = payload.features;
  }
  if (payload.frequency) {
    const cleanFreq = String(payload.frequency).toLowerCase().trim();
    const validFreqs = ["daily", "weekly", "real-time", "never"];
    if (validFreqs.includes(cleanFreq)) {
      user.notifications.frequency = cleanFreq;
    }
  }

  await user.save();

  return {
    mocks: user.notifications.mocks,
    performance: user.notifications.performance,
    features: user.notifications.features,
    frequency: user.notifications.frequency,
  };
}

export async function updateInterviewPreferenceSettings(userId, payload = {}) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(cleanUserId);
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  user.interviewPreferences = user.interviewPreferences || {};

  if (payload.defaultDifficulty) {
    user.interviewPreferences.defaultDifficulty = String(payload.defaultDifficulty).trim();
  }
  if (payload.defaultDuration) {
    user.interviewPreferences.defaultDuration = String(payload.defaultDuration).trim();
  }
  if (payload.questionTypes) {
    user.interviewPreferences.questionTypes = String(payload.questionTypes).trim();
  }
  if (payload.codingLanguage) {
    user.interviewPreferences.codingLanguage = String(payload.codingLanguage).trim();
  }
  if (payload.preferredMode) {
    user.interviewPreferences.preferredMode = String(payload.preferredMode).toLowerCase().trim();
  }
  if (payload.targetRole) {
    user.interviewPreferences.targetRole = String(payload.targetRole).trim();
    user.targetRole = String(payload.targetRole).trim();
  }

  await user.save();

  return user.interviewPreferences;
}

export async function changeUserPassword(userId, { currentPassword, newPassword, confirmPassword }) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(cleanUserId).select("+password");
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  if (user.authProvider === "google" && !user.password) {
    const err = new Error("This account uses Google Sign-In. Password change is not applicable.");
    err.statusCode = 400;
    throw err;
  }

  if (!currentPassword || !newPassword) {
    const err = new Error("Current password and new password are required");
    err.statusCode = 400;
    throw err;
  }

  const isCurrentValid = await bcrypt.compare(currentPassword, user.password);
  if (!isCurrentValid) {
    const err = new Error("Current password is incorrect");
    err.statusCode = 400;
    throw err;
  }

  if (String(newPassword).length < 8) {
    const err = new Error("New password must be at least 8 characters long");
    err.statusCode = 400;
    throw err;
  }

  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    const err = new Error("New password and confirmation do not match");
    err.statusCode = 400;
    throw err;
  }

  const isSameAsOld = await bcrypt.compare(newPassword, user.password);
  if (isSameAsOld) {
    const err = new Error("New password must be different from current password");
    err.statusCode = 400;
    throw err;
  }

  user.password = await bcrypt.hash(newPassword, 12);
  await user.save();

  return { success: true, message: "Password updated successfully" };
}

export async function getUserSessions(userId) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(cleanUserId);
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  return (user.sessions || []).map((s, idx) => ({
    sessionId: s.sessionId,
    deviceType: s.deviceType || parseDeviceType(s.userAgent),
    browser: parseBrowserName(s.userAgent),
    userAgent: s.userAgent,
    ipAddress: s.ipAddress,
    createdAt: s.createdAt,
    lastActive: s.lastActive,
    isCurrent: idx === 0,
  }));
}

export async function revokeUserSession(userId, targetSessionId) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(cleanUserId);
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  const initialCount = (user.sessions || []).length;
  user.sessions = (user.sessions || []).filter((s) => s.sessionId !== targetSessionId);

  if (user.sessions.length === initialCount) {
    const err = new Error("Session not found");
    err.statusCode = 404;
    throw err;
  }

  await user.save();
  return { success: true, message: "Session revoked successfully" };
}

export async function revokeAllOtherSessions(userId) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(cleanUserId);
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  if (user.sessions && user.sessions.length > 1) {
    user.sessions = [user.sessions[0]];
    await user.save();
  }

  return { success: true, message: "All other sessions logged out successfully" };
}

export async function exportUserDataArchive(userId) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const [user, interviews, achievements, learningState, insightState] = await Promise.all([
    User.findById(cleanUserId).select("-password -resetOtpHash -resetTokenHash").lean(),
    Interview.find({ userId: cleanUserId }).lean(),
    Achievement.find({ userId: cleanUserId }).lean(),
    ResourceLearningState.findOne({ userId: cleanUserId }).lean(),
    AIInsightState.findOne({ userId: cleanUserId }).lean(),
  ]);

  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  return {
    exportMetadata: {
      platform: "Prepzo AI Interview Coach",
      exportedAt: new Date().toISOString(),
      userId: user._id,
      accountEmail: user.email,
      version: "2.0.0",
    },
    userProfile: {
      name: user.name,
      email: user.email,
      headline: user.headline,
      targetRole: user.targetRole,
      university: user.university,
      education: user.education,
      bio: user.bio,
      membershipTier: user.membershipTier,
      createdAt: user.createdAt,
    },
    preferences: {
      appearance: user.appearance,
      notifications: user.notifications,
      interviewPreferences: user.interviewPreferences,
      privacyPreferences: user.privacyPreferences,
    },
    interviewHistory: (interviews || []).map((iv) => ({
      interviewId: iv._id,
      title: iv.title,
      role: iv.role,
      track: iv.track,
      status: iv.status,
      overallScore: iv.overallScore,
      rating: iv.rating,
      startedAt: iv.startedAt,
      completedAt: iv.completedAt,
      durationMinutes: iv.durationMinutes,
      questionsCount: Array.isArray(iv.questions) ? iv.questions.length : 0,
      evaluation: iv.evaluation,
    })),
    achievements: (achievements || []).map((ach) => ({
      achievementId: ach.achievementId,
      unlockedAt: ach.unlockedAt,
    })),
    learningState: learningState
      ? {
          progress: learningState.progress,
          bookmarksCount: (learningState.bookmarks || []).length,
          notesCount: (learningState.notes || []).length,
          bookmarks: learningState.bookmarks,
          notes: learningState.notes,
          quizAttemptsCount: (learningState.quizAttempts || []).length,
        }
      : null,
    insightsSummary: insightState
      ? {
          lastAnalyzedAt: insightState.lastAnalyzedAt,
          actionPlanTasksCount: (insightState.actionPlan || []).length,
          goalsProgress: insightState.goalsProgress,
        }
      : null,
  };
}

export async function deleteUserAccountPermanently(userId, password) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(cleanUserId).select("+password");
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  if (user.authProvider === "local" && user.password) {
    if (!password) {
      const err = new Error("Password confirmation is required to delete your account");
      err.statusCode = 400;
      throw err;
    }
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      const err = new Error("Incorrect password. Account deletion cancelled.");
      err.statusCode = 400;
      throw err;
    }
  }

  // Clean up all user-owned data collections
  await Promise.all([
    Interview.deleteMany({ userId: cleanUserId }),
    Achievement.deleteMany({ userId: cleanUserId }),
    AIInsightState.deleteMany({ userId: cleanUserId }),
    ResourceLearningState.deleteMany({ userId: cleanUserId }),
    Feedback.deleteMany({ userId: cleanUserId }),
    User.findByIdAndDelete(cleanUserId),
  ]);

  return { success: true, message: "Your account and all associated data have been permanently deleted." };
}

export async function submitUserFeedback(userId, { category = "general", subject, message }) {
  const cleanUserId = new mongoose.Types.ObjectId(String(userId));
  const user = await User.findById(cleanUserId);
  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  const cleanSubject = String(subject || "").trim();
  const cleanMessage = String(message || "").trim();

  if (!cleanSubject) {
    const err = new Error("Subject is required");
    err.statusCode = 400;
    throw err;
  }
  if (!cleanMessage) {
    const err = new Error("Message cannot be empty");
    err.statusCode = 400;
    throw err;
  }

  const feedback = await Feedback.create({
    userId: cleanUserId,
    userEmail: user.email,
    category: ["general", "bug", "feature", "interview_feedback", "support"].includes(category)
      ? category
      : "general",
    subject: cleanSubject.slice(0, 200),
    message: cleanMessage.slice(0, 5000),
    status: "received",
  });

  return {
    success: true,
    feedbackId: feedback._id,
    message: "Thank you! Your feedback has been received by our engineering and coaching team.",
  };
}
