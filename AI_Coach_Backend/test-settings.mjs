/**
 * Prepzo AI Interview Coach — Settings & Global Appearance Test Suite
 * Run: node test-settings.mjs
 * Covers all settings capabilities: Profile, Appearance, Notifications,
 * Interview Preferences, Security, Sessions, Data Export, Account Deletion, Feedback.
 */

import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import mongoose from "mongoose";

let passed = 0;
let failed = 0;

function check(condition, label) {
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

// In-memory mock store
const mockUsers = new Map();
const mockInterviews = [];
const mockAchievements = [];
const mockFeedback = [];

const User = (await import("./src/models/User.js")).default;
const Interview = (await import("./src/models/Interview.js")).default;
const Achievement = (await import("./src/models/Achievement.js")).default;
const Feedback = (await import("./src/models/Feedback.js")).default;
const ResourceLearningState = (await import("./src/models/ResourceLearningState.js")).default;
const AIInsightState = (await import("./src/models/AIInsightState.js")).default;

// Mock User methods
User.findById = (id) => {
  const idStr = String(id);
  const found = mockUsers.get(idStr);
  return {
    select(fields) {
      if (!found) return Promise.resolve(null);
      const cloned = { ...found, save: found.save };
      if (typeof fields === "string" && !fields.includes("+password")) {
        delete cloned.password;
      }
      return {
        lean: async () => cloned,
        then(resolve, reject) {
          return Promise.resolve(cloned).then(resolve, reject);
        },
      };
    },
    then(resolve, reject) {
      return Promise.resolve(found || null).then(resolve, reject);
    },
  };
};

User.findByIdAndUpdate = async (id, update, options = {}) => {
  const idStr = String(id);
  const existing = mockUsers.get(idStr);
  if (!existing) return null;

  const updated = { ...existing };
  if (update.$set) {
    for (const [key, val] of Object.entries(update.$set)) {
      if (key.includes(".")) {
        const [parent, child] = key.split(".");
        updated[parent] = { ...updated[parent], [child]: val };
      } else {
        updated[key] = val;
      }
    }
  } else {
    Object.assign(updated, update);
  }

  mockUsers.set(idStr, updated);
  if (options.select && typeof options.select === "string" && !options.select.includes("+password")) {
    const copy = { ...updated };
    delete copy.password;
    return copy;
  }
  return updated;
};

User.findByIdAndDelete = async (id) => {
  const idStr = String(id);
  const existing = mockUsers.get(idStr);
  mockUsers.delete(idStr);
  return existing || null;
};

// Mock Interview methods
Interview.find = (filter = {}) => {
  const userIdStr = filter.userId ? String(filter.userId) : null;
  let filtered = mockInterviews.filter((doc) => !userIdStr || String(doc.userId) === userIdStr);
  return {
    sort(spec = {}) {
      return this;
    },
    select(fields) {
      return this;
    },
    lean: async () => filtered.map((d) => ({ ...d })),
  };
};

Interview.deleteMany = async (filter = {}) => {
  const userIdStr = filter.userId ? String(filter.userId) : null;
  const initialLen = mockInterviews.length;
  const kept = mockInterviews.filter((doc) => userIdStr && String(doc.userId) !== userIdStr);
  mockInterviews.length = 0;
  mockInterviews.push(...kept);
  return { deletedCount: initialLen - kept.length };
};

// Mock Achievement methods
Achievement.find = (filter = {}) => {
  const userIdStr = filter.userId ? String(filter.userId) : null;
  const filtered = mockAchievements.filter((doc) => !userIdStr || String(doc.userId) === userIdStr);
  return {
    lean: async () => filtered.map((d) => ({ ...d })),
  };
};

Achievement.deleteMany = async (filter = {}) => {
  const userIdStr = filter.userId ? String(filter.userId) : null;
  const initialLen = mockAchievements.length;
  const kept = mockAchievements.filter((doc) => userIdStr && String(doc.userId) !== userIdStr);
  mockAchievements.length = 0;
  mockAchievements.push(...kept);
  return { deletedCount: initialLen - kept.length };
};

// Mock Feedback methods
Feedback.create = async (doc) => {
  const record = {
    _id: new mongoose.Types.ObjectId(),
    ...doc,
    createdAt: new Date(),
  };
  mockFeedback.push(record);
  return record;
};
Feedback.deleteMany = async () => ({ deletedCount: 0 });

// Mock ResourceLearningState & AIInsightState for export
ResourceLearningState.findOne = () => ({
  lean: async () => ({ progress: [], bookmarks: [], notes: [], quizAttempts: [] }),
});
ResourceLearningState.deleteMany = async () => ({ deletedCount: 0 });

AIInsightState.findOne = () => ({
  lean: async () => ({ actionPlan: [], goalsProgress: {} }),
});
AIInsightState.deleteMany = async () => ({ deletedCount: 0 });

// Import services and controllers
const {
  getUserSettings,
  updateProfileSettings,
  updateAppearanceSettings,
  updateNotificationSettings,
  updateInterviewPreferenceSettings,
  changeUserPassword,
  getUserSessions,
  revokeUserSession,
  revokeAllOtherSessions,
  exportUserDataArchive,
  deleteUserAccountPermanently,
  submitUserFeedback,
} = await import("./src/services/settings.service.js");

const settingsController = await import("./src/controllers/settings.controller.js");

console.log("\n=======================================================");
console.log("PREPZO SETTINGS & GLOBAL APPEARANCE TEST SUITE");
console.log("=======================================================\n");

// Seed test user
const testUserId = new mongoose.Types.ObjectId().toString();
const initialPasswordHash = await bcrypt.hash("Password123!", 10);

const testUserDoc = {
  _id: testUserId,
  name: "Alex Vance",
  email: "alex@prepzo.io",
  password: initialPasswordHash,
  authProvider: "local",
  targetRole: "Software Engineer",
  headline: "Aspiring Distributed Systems Engineer",
  university: "Stanford University",
  education: "B.S. in Computer Science",
  bio: "Passionate about high-throughput systems, Go, and algorithms.",
  membershipTier: "PRO",
  appearance: {
    theme: "dark",
    accent: "gold",
  },
  notifications: {
    mocks: true,
    performance: true,
    features: false,
    frequency: "weekly",
  },
  interviewPreferences: {
    defaultDifficulty: "Medium",
    defaultDuration: "45 mins",
    questionTypes: "Technical + System Design",
    codingLanguage: "JavaScript",
    preferredMode: "Video + Audio",
    targetRole: "Software Engineer",
  },
  sessions: [
    {
      sessionId: "session_chrome_mac",
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36",
      ipAddress: "192.168.1.1",
      lastActive: new Date(),
    },
    {
      sessionId: "session_safari_iphone",
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
      ipAddress: "172.56.21.9",
      lastActive: new Date(Date.now() - 3600000),
    },
  ],
  save: async function () {
    const existing = mockUsers.get(String(this._id)) || {};
    const updated = {
      ...existing,
      ...this,
      password: this.password !== undefined ? this.password : existing.password,
    };
    mockUsers.set(String(this._id), updated);
    return this;
  },
};

mockUsers.set(testUserId, testUserDoc);

// Seed some interview and achievement records for export test
mockInterviews.push({
  _id: new mongoose.Types.ObjectId(),
  userId: testUserId,
  track: "Software",
  role: "Backend Engineer",
  finalScore: 88,
  status: "Completed",
  durationSec: 1800,
  completedAt: new Date(),
});

mockAchievements.push({
  _id: new mongoose.Types.ObjectId(),
  userId: testUserId,
  achievementId: "first_mock",
  name: "First Mock",
  isUnlocked: true,
  unlockedAt: new Date(),
});

// -------------------------------------------------------------
// Test 1: getUserSettings
// -------------------------------------------------------------
console.log("[Test 1] getUserSettings fetches full settings state");
{
  const res = await getUserSettings(testUserId);
  check(res && res.profile, "returns settings state object with profile");
  check(res.profile.name === "Alex Vance", "returns correct profile name");
  check(res.appearance.theme === "dark", "returns current theme = dark");
  check(res.appearance.accent === "gold", "returns current accent = gold");
  check(res.notifications.frequency === "weekly", "returns notifications settings");
  check(res.interviewPreferences.codingLanguage === "JavaScript", "returns interview preferences");
  check(Array.isArray(res.sessions) && res.sessions.length === 2, "returns active sessions");
  check(res.billing.planName === "Pro Member", "returns pro membership billing");
  check(res.profile.password === undefined, "does NOT leak password hash in profile");
}

// -------------------------------------------------------------
// Test 2: updateProfileSettings
// -------------------------------------------------------------
console.log("\n[Test 2] updateProfileSettings validation and update");
{
  // Should reject empty name
  let rejected = false;
  try {
    await updateProfileSettings(testUserId, { name: "   " });
  } catch (err) {
    rejected = true;
    check(err.message.includes("cannot be empty"), "rejects blank name");
  }
  check(rejected, "empty name threw an error");

  // Should update valid profile fields
  const updated = await updateProfileSettings(testUserId, {
    name: "Alex V.",
    headline: "Senior SDE @ Top Tier Tech",
    targetRole: "Full Stack Developer",
    university: "MIT",
    education: "M.S. in CS",
    bio: "Focused on microservices and AI architecture.",
  });

  check(updated.name === "Alex V.", "updated name correctly");
  check(updated.headline === "Senior SDE @ Top Tier Tech", "updated headline");
  check(updated.targetRole === "Full Stack Developer", "updated targetRole");
  check(updated.university === "MIT", "updated university");
}

// -------------------------------------------------------------
// Test 3: updateAppearanceSettings (Global Theme & Accent)
// -------------------------------------------------------------
console.log("\n[Test 3] updateAppearanceSettings validation and persistence");
{
  // Test invalid theme rejection
  let invalidTheme = false;
  try {
    await updateAppearanceSettings(testUserId, { theme: "neon", accent: "gold" });
  } catch (err) {
    invalidTheme = true;
    check(err.message.includes("Invalid theme"), "rejects invalid theme 'neon'");
  }
  check(invalidTheme, "invalid theme threw an error");

  // Test invalid accent rejection
  let invalidAccent = false;
  try {
    await updateAppearanceSettings(testUserId, { theme: "light", accent: "rainbow" });
  } catch (err) {
    invalidAccent = true;
    check(err.message.includes("Invalid accent"), "rejects invalid accent 'rainbow'");
  }
  check(invalidAccent, "invalid accent threw an error");

  // Test valid update: light + green
  const resLight = await updateAppearanceSettings(testUserId, { theme: "light", accent: "green" });
  check(resLight.theme === "light", "switched theme to light");
  check(resLight.accent === "green", "switched accent to green");

  // Test valid update: system + purple
  const resPurple = await updateAppearanceSettings(testUserId, { theme: "system", accent: "purple" });
  check(resPurple.theme === "system", "switched theme to system");
  check(resPurple.accent === "purple", "switched accent to purple");

  // Revert to dark + gold
  const resRevert = await updateAppearanceSettings(testUserId, { theme: "dark", accent: "gold" });
  check(resRevert.theme === "dark" && resRevert.accent === "gold", "reverted to dark gold");
}

// -------------------------------------------------------------
// Test 4: updateNotificationSettings
// -------------------------------------------------------------
console.log("\n[Test 4] updateNotificationSettings toggles and frequency");
{
  const updatedNotifs = await updateNotificationSettings(testUserId, {
    mocks: false,
    performance: true,
    features: true,
    frequency: "daily",
  });

  check(updatedNotifs.mocks === false, "mocks toggle set to false");
  check(updatedNotifs.features === true, "features toggle set to true");
  check(updatedNotifs.frequency === "daily", "frequency updated to daily");
}

// -------------------------------------------------------------
// Test 5: updateInterviewPreferenceSettings
// -------------------------------------------------------------
console.log("\n[Test 5] updateInterviewPreferenceSettings");
{
  const updatedPrefs = await updateInterviewPreferenceSettings(testUserId, {
    defaultDifficulty: "Hard",
    defaultDuration: "60 mins",
    questionTypes: "System Design",
    codingLanguage: "Python",
    preferredMode: "audio",
    targetRole: "Backend Developer",
  });

  check(updatedPrefs.defaultDifficulty === "Hard", "difficulty set to Hard");
  check(updatedPrefs.defaultDuration === "60 mins", "duration set to 60 mins");
  check(updatedPrefs.codingLanguage === "Python", "codingLanguage set to Python");
  check(updatedPrefs.preferredMode === "audio", "mode set to audio");
}

// -------------------------------------------------------------
// Test 6: changeUserPassword
// -------------------------------------------------------------
console.log("\n[Test 6] changeUserPassword security validation");
{
  // Passwords mismatch
  let mismatch = false;
  try {
    await changeUserPassword(testUserId, {
      currentPassword: "Password123!",
      newPassword: "NewSecretPassword88!",
      confirmPassword: "DifferentPassword88!",
    });
  } catch (err) {
    mismatch = true;
    check(err.message.includes("do not match"), "rejects mismatched new passwords");
  }
  check(mismatch, "mismatched passwords rejected");

  // Password too short
  let tooShort = false;
  try {
    await changeUserPassword(testUserId, {
      currentPassword: "Password123!",
      newPassword: "short",
      confirmPassword: "short",
    });
  } catch (err) {
    tooShort = true;
    check(err.message.includes("at least 8 characters"), "rejects password shorter than 8 chars");
  }
  check(tooShort, "short password rejected");

  // Incorrect current password
  let wrongCurrent = false;
  try {
    await changeUserPassword(testUserId, {
      currentPassword: "WrongPassword999!",
      newPassword: "NewSecretPassword88!",
      confirmPassword: "NewSecretPassword88!",
    });
  } catch (err) {
    wrongCurrent = true;
    check(err.message.includes("Current password is incorrect"), "rejects wrong current password");
  }
  check(wrongCurrent, "wrong current password rejected");

  // Successful password change
  const successRes = await changeUserPassword(testUserId, {
    currentPassword: "Password123!",
    newPassword: "NewSecretPassword88!",
    confirmPassword: "NewSecretPassword88!",
  });
  check(successRes.success === true, "successfully changed password");

  // Verify new password hashes correctly
  const updatedUser = mockUsers.get(testUserId);
  const isMatchNew = await bcrypt.compare("NewSecretPassword88!", updatedUser.password);
  check(isMatchNew === true, "new password bcrypt hash matches");
}

// -------------------------------------------------------------
// Test 7: Active Sessions Management
// -------------------------------------------------------------
console.log("\n[Test 7] Active Sessions management");
{
  const sessions = await getUserSessions(testUserId);
  check(sessions.length === 2, "found 2 initial sessions");

  // Revoke the safari session
  const singleRevokeRes = await revokeUserSession(testUserId, "session_safari_iphone");
  check(singleRevokeRes.success === true, "revoked single session");

  const sessionsAfterRevoke = await getUserSessions(testUserId);
  check(sessionsAfterRevoke.length === 1, "session count decreased to 1");
  check(sessionsAfterRevoke[0].sessionId === "session_chrome_mac", "current session preserved");

  // Re-add a second session to test revokeAllOtherSessions
  const user = mockUsers.get(testUserId);
  user.sessions.push({
    sessionId: "session_firefox_linux",
    userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:109.0) Gecko/20100101 Firefox/119.0",
    lastActive: new Date(),
  });

  const revokeOthersRes = await revokeAllOtherSessions(testUserId);
  check(revokeOthersRes.success === true, "logged out all other devices");

  const finalSessions = await getUserSessions(testUserId);
  check(finalSessions.length === 1, "only 1 session remains");
  check(finalSessions[0].isCurrent === true, "only current session retained");
}

// -------------------------------------------------------------
// Test 8: Data Export Archive
// -------------------------------------------------------------
console.log("\n[Test 8] exportUserDataArchive data privacy bundle");
{
  const archive = await exportUserDataArchive(testUserId);
  check(archive.exportMetadata.platform === "Prepzo AI Interview Coach", "export includes metadata platform");
  check(archive.interviewHistory.length === 1, "includes interview history");
  check(archive.achievements.length === 1, "includes achievements count");
  check(archive.userProfile.password === undefined, "strictly omits password");
  check(archive.userProfile.passwordHash === undefined, "strictly omits passwordHash");
  check(archive.userProfile.email === "alex@prepzo.io", "includes user email and profile");
}

// -------------------------------------------------------------
// Test 9: Support Feedback Submission
// -------------------------------------------------------------
console.log("\n[Test 9] submitUserFeedback");
{
  const feedbackRes = await submitUserFeedback(testUserId, {
    category: "feature",
    subject: "Add Docker and Kubernetes mocks",
    message: "Would love to practice DevOps and container orchestration interview questions.",
  });

  check(feedbackRes.success === true, "feedback submitted successfully");
  check(mockFeedback.length === 1, "feedback saved in database");
  check(mockFeedback[0].subject === "Add Docker and Kubernetes mocks", "subject saved accurately");
}

// -------------------------------------------------------------
// Test 10: Account Deletion (Permanent Cleanup)
// -------------------------------------------------------------
console.log("\n[Test 10] deleteUserAccountPermanently");
{
  // Wrong password rejection
  let wrongPassDelete = false;
  try {
    await deleteUserAccountPermanently(testUserId, "WrongPassword!");
  } catch (err) {
    wrongPassDelete = true;
    check(err.message.includes("Incorrect password"), "rejects deletion with wrong password");
  }
  check(wrongPassDelete, "wrong password on deletion rejected");

  // Successful deletion with correct password
  const deleteRes = await deleteUserAccountPermanently(testUserId, "NewSecretPassword88!");
  check(deleteRes.success === true, "account deleted successfully");
  check(mockUsers.has(testUserId) === false, "user removed from database");
  check(mockInterviews.length === 0, "associated interview records purged");
  check(mockAchievements.length === 0, "associated achievements purged");
}

// -------------------------------------------------------------
// Test 11: HTTP Controllers Integration
// -------------------------------------------------------------
console.log("\n[Test 11] HTTP Controllers integration");
{
  // Re-seed user for controller tests
  const ctrlUserId = new mongoose.Types.ObjectId().toString();
  mockUsers.set(ctrlUserId, {
    _id: ctrlUserId,
    name: "Controller User",
    email: "controller@prepzo.io",
    password: await bcrypt.hash("Password123!", 10),
    appearance: { theme: "dark", accent: "gold" },
    notifications: { mocks: true, performance: true, features: false, frequency: "weekly" },
    interviewPreferences: { defaultDifficulty: "Medium", defaultDuration: "45 mins" },
    sessions: [{ sessionId: "s1" }],
    save: async function () {
      mockUsers.set(String(this._id), { ...this });
      return this;
    },
  });

  // GET /api/settings
  const getReq = { user: { id: ctrlUserId } };
  const getRes = createMockRes();
  await settingsController.getSettings(getReq, getRes);
  check(getRes.statusCode === 200, "GET /api/settings returns 200");
  check(getRes.body.profile.name === "Controller User", "GET /api/settings returned user profile");

  // PUT /api/settings/appearance
  const themeReq = { user: { id: ctrlUserId }, body: { theme: "light", accent: "blue" } };
  const themeRes = createMockRes();
  await settingsController.updateAppearance(themeReq, themeRes);
  check(themeRes.statusCode === 200, "PUT /api/settings/appearance returns 200");
  check(themeRes.body.appearance.accent === "blue", "PUT /api/settings/appearance applied blue accent");

  // Missing authentication
  const noAuthReq = { user: null };
  const noAuthRes = createMockRes();
  await settingsController.getSettings(noAuthReq, noAuthRes);
  check(noAuthRes.statusCode === 401, "unauthenticated request returns 401");
}

console.log("\n=======================================================");
console.log(`ALL SETTINGS BACKEND TESTS PASSED: ${passed}/${passed + failed}`);
console.log("=======================================================\n");

if (failed > 0) {
  process.exit(1);
}
