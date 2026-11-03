import {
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
} from "../services/settings.service.js";

function getUserId(req) {
  const id = req.user?.userId || req.user?.id || req.user?._id;
  if (!id) {
    const err = new Error("Authentication required");
    err.statusCode = 401;
    throw err;
  }
  return id;
}

function handleError(res, err, fallbackMsg = "Internal server error") {
  const status = err?.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: err?.message || fallbackMsg,
  });
}

export async function getSettings(req, res) {
  try {
    const userId = getUserId(req);
    const userAgent = req.headers?.["user-agent"] || "";
    const ipAddress = req.ip || req.socket?.remoteAddress || "127.0.0.1";
    const tzOffset = Number(req.query?.tzOffset || 0);

    const settings = await getUserSettings(userId, { userAgent, ipAddress, tzOffset });
    return res.status(200).json({
      success: true,
      ...settings,
    });
  } catch (err) {
    return handleError(res, err, "Failed to load settings");
  }
}

export async function updateProfile(req, res) {
  try {
    const userId = getUserId(req);
    const profile = await updateProfileSettings(userId, req.body || {});
    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      profile,
    });
  } catch (err) {
    return handleError(res, err, "Failed to update profile");
  }
}

export async function updateAppearance(req, res) {
  try {
    const userId = getUserId(req);
    const { theme, accent } = req.body || {};
    const appearance = await updateAppearanceSettings(userId, { theme, accent });
    return res.status(200).json({
      success: true,
      message: "Appearance updated successfully",
      appearance,
    });
  } catch (err) {
    return handleError(res, err, "Failed to update appearance");
  }
}

export async function updateNotifications(req, res) {
  try {
    const userId = getUserId(req);
    const notifications = await updateNotificationSettings(userId, req.body || {});
    return res.status(200).json({
      success: true,
      message: "Notification preferences updated",
      notifications,
    });
  } catch (err) {
    return handleError(res, err, "Failed to update notifications");
  }
}

export async function updateInterviewPreferences(req, res) {
  try {
    const userId = getUserId(req);
    const preferences = await updateInterviewPreferenceSettings(userId, req.body || {});
    return res.status(200).json({
      success: true,
      message: "Interview preferences updated",
      interviewPreferences: preferences,
    });
  } catch (err) {
    return handleError(res, err, "Failed to update interview preferences");
  }
}

export async function updatePassword(req, res) {
  try {
    const userId = getUserId(req);
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    const result = await changeUserPassword(userId, {
      currentPassword,
      newPassword,
      confirmPassword,
    });
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleError(res, err, "Failed to update password");
  }
}

export async function getSessions(req, res) {
  try {
    const userId = getUserId(req);
    const sessions = await getUserSessions(userId);
    return res.status(200).json({
      success: true,
      sessions,
    });
  } catch (err) {
    return handleError(res, err, "Failed to load active sessions");
  }
}

export async function deleteSession(req, res) {
  try {
    const userId = getUserId(req);
    const { sessionId } = req.params;
    const result = await revokeUserSession(userId, sessionId);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleError(res, err, "Failed to revoke session");
  }
}

export async function deleteOtherSessions(req, res) {
  try {
    const userId = getUserId(req);
    const result = await revokeAllOtherSessions(userId);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleError(res, err, "Failed to revoke other sessions");
  }
}

export async function exportData(req, res) {
  try {
    const userId = getUserId(req);
    const archive = await exportUserDataArchive(userId);
    return res.status(200).json({
      success: true,
      archive,
    });
  } catch (err) {
    return handleError(res, err, "Failed to export user data archive");
  }
}

export async function deleteAccount(req, res) {
  try {
    const userId = getUserId(req);
    const { password } = req.body || {};
    const result = await deleteUserAccountPermanently(userId, password);
    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleError(res, err, "Failed to delete account");
  }
}

export async function sendFeedback(req, res) {
  try {
    const userId = getUserId(req);
    const { category, subject, message } = req.body || {};
    const result = await submitUserFeedback(userId, { category, subject, message });
    return res.status(201).json({
      success: true,
      ...result,
    });
  } catch (err) {
    return handleError(res, err, "Failed to submit feedback");
  }
}
