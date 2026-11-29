import User from "../models/User.js";

// =========================
// GET CURRENT USER
// =========================

export const getCurrentUser = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id || req.user._id;
    const user = await User.findById(userId)
      .select("-password -resetOtpHash -resetTokenHash")
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      user: {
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
        appearance: user.appearance || { theme: "dark", accent: "gold" },
        notifications: user.notifications || { mocks: true, performance: true, features: false, frequency: "daily" },
        interviewPreferences: user.interviewPreferences || {
          defaultDifficulty: "Medium",
          defaultDuration: "60 minutes",
          questionTypes: "Mixed",
          codingLanguage: "JavaScript",
          preferredMode: "both",
          targetRole: user.targetRole || "Software Engineer",
        },
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error("Get current user error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// =========================
// UPDATE CURRENT USER
// =========================

export const updateCurrentUser = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id || req.user._id;
    const { name, email, headline, targetRole, university, education, bio, avatarUrl } = req.body;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Update name
    if (typeof name === "string" && name.trim()) {
      user.name = name.trim();
    }

    if (headline !== undefined) {
      user.headline = String(headline).trim();
    }

    if (targetRole !== undefined) {
      user.targetRole = String(targetRole).trim();
      if (!user.interviewPreferences) user.interviewPreferences = {};
      user.interviewPreferences.targetRole = String(targetRole).trim();
    }

    if (university !== undefined) {
      user.university = String(university).trim();
    }

    if (education !== undefined) {
      user.education = String(education).trim();
    }

    if (bio !== undefined) {
      user.bio = String(bio).trim();
    }

    if (avatarUrl !== undefined) {
      user.avatarUrl = String(avatarUrl).trim();
    }

    // Update email
    if (email !== undefined) {
      if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return res.status(400).json({
          success: false,
          message: "Enter a valid email address",
        });
      }
      const normalizedEmail = email.toLowerCase().trim();

      // Check if another user already has this email
      const existingUser = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: user._id },
      })
        .select("_id")
        .lean();

      if (existingUser) {
        return res.status(409).json({
          success: false,
          message: "Email is already in use",
        });
      }

      user.email = normalizedEmail;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      user: {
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
        appearance: user.appearance || { theme: "dark", accent: "gold" },
        notifications: user.notifications || { mocks: true, performance: true, features: false, frequency: "daily" },
        interviewPreferences: user.interviewPreferences,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error("Update current user error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};
