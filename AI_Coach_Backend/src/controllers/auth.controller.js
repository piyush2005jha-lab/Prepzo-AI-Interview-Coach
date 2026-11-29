import bcrypt from "bcrypt";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";

function getGoogleClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri =
    process.env.GOOGLE_CALLBACK_URL ||
    `${(process.env.BACKEND_URL || "http://localhost:5000").replace(/\/+$/, "")}/api/auth/google/callback`;
  return new OAuth2Client(clientId, clientSecret, redirectUri);
}
const normalizeEmail = (email = "") => String(email).trim().toLowerCase();
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const getPrimaryFrontendUrl = () =>
  (process.env.FRONTEND_URL || "http://localhost:5173")
    .split(",")[0]
    .trim()
    .replace(/\/+$/, "");

function createSessionToken(user) {
  return jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function publicUser(user) {
  return {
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
  };
}

function mailTransport() {
  const { MAIL_HOST, MAIL_PORT, MAIL_USER, MAIL_PASS } = process.env;
  if (!MAIL_HOST || !MAIL_PORT || !MAIL_USER || !MAIL_PASS) {
    const error = new Error("Email delivery is not configured. Set MAIL_HOST, MAIL_PORT, MAIL_USER and MAIL_PASS in the backend .env file.");
    error.statusCode = 503;
    throw error;
  }
  return nodemailer.createTransport({
    host: MAIL_HOST,
    port: Number(MAIL_PORT),
    secure: Number(MAIL_PORT) === 465,
    auth: { user: MAIL_USER, pass: MAIL_PASS },
  });
}

export const register = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || "");
    if (!name || !email || !password) return res.status(400).json({ success: false, message: "Name, email and password are required." });
    if (!isValidEmail(email)) return res.status(400).json({ success: false, message: "Enter a valid email address." });
    if (password.length < 8) return res.status(400).json({ success: false, message: "Password must be at least 8 characters long." });
    if (password.length > 128) return res.status(400).json({ success: false, message: "Password is too long." });
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(409).json({ success: false, message: "An account with this email already exists." });
    const user = await User.create({ name, email, password: await bcrypt.hash(password, 12), authProvider: "local" });
    return res.status(201).json({ success: true, message: "Account created successfully.", token: createSessionToken(user), user: publicUser(user) });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
    if (error.code === 11000) return res.status(409).json({ success: false, message: "An account with this email already exists." });
    console.error("Register error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to create your account right now." });
  }
};

export const login = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || "");
    if (!email || !password) return res.status(400).json({ success: false, message: "Email and password are required." });
    const user = await User.findOne({ email });
    if (!user || !user.password || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password." });
    }
    return res.status(200).json({ success: true, message: "Login successful.", token: createSessionToken(user), user: publicUser(user) });
  } catch (error) {
    console.error("Login error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to sign in right now." });
  }
};

export const googleLogin = async (req, res) => {
  try {
    const credential = String(req.body.credential || "");
    if (!credential) {
      return res.status(400).json({ success: false, message: "Google credential is required." });
    }
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId || clientId.includes("your_google_oauth")) {
      return res.status(503).json({
        success: false,
        message:
          "Google sign-in is not configured on the server yet. Please configure GOOGLE_CLIENT_ID in the backend environment variables.",
      });
    }

    const client = getGoogleClient();
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    const payload = ticket.getPayload();
    if (!payload?.email || !payload.email_verified) {
      return res.status(401).json({ success: false, message: "Google could not verify this email address." });
    }

    const email = normalizeEmail(payload.email);
    let user = await User.findOne({ email });

    if (!user) {
      const randomPassword = crypto.randomBytes(48).toString("hex");
      user = await User.create({
        name: payload.name || email.split("@")[0],
        email,
        password: await bcrypt.hash(randomPassword, 12),
        authProvider: "google",
        googleId: payload.sub,
        emailVerified: true,
        avatarUrl: payload.picture || "",
      });
    } else {
      if (!user.googleId) user.googleId = payload.sub;
      user.emailVerified = true;
      if (!user.avatarUrl && payload.picture) user.avatarUrl = payload.picture;
      await user.save();
    }

    return res.status(200).json({
      success: true,
      message: "Google sign-in successful.",
      token: createSessionToken(user),
      user: publicUser(user),
    });
  } catch (error) {
    console.error("Google sign-in error:", error.message);
    return res.status(401).json({
      success: false,
      message: error.message || "Google sign-in verification failed. Please try again.",
    });
  }
};

export const googleRedirect = (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const frontendUrl = getPrimaryFrontendUrl();
  if (!clientId || clientId.includes("your_google_oauth")) {
    return res.redirect(
      `${frontendUrl}/login?error=${encodeURIComponent(
        "Google OAuth is not configured on the server yet. Please set GOOGLE_CLIENT_ID in your backend .env file."
      )}`
    );
  }
  if (!clientSecret || clientSecret.includes("your_google_oauth")) {
    return res.redirect(
      `${frontendUrl}/login?error=${encodeURIComponent(
        "Google OAuth is not configured on the server yet. Please set GOOGLE_CLIENT_SECRET in your backend .env file."
      )}`
    );
  }
  const client = getGoogleClient();
  const stateParam = req.query.redirect || req.query.state || "";
  const authUrl = client.generateAuthUrl({
    access_type: "offline",
    scope: ["openid", "email", "profile"],
    prompt: "select_account",
    state: stateParam,
  });
  return res.redirect(authUrl);
};

export const googleCallback = async (req, res) => {
  const frontendUrl = getPrimaryFrontendUrl();
  try {
    const code = req.query.code;
    if (!code) {
      return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent("Google authorization code was missing.")}`);
    }
    const client = getGoogleClient();
    const { tokens } = await client.getToken(code);
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload?.email || !payload.email_verified) {
      return res.redirect(`${frontendUrl}/login?error=${encodeURIComponent("Google email verification failed.")}`);
    }

    const email = normalizeEmail(payload.email);
    let user = await User.findOne({ email });
    if (!user) {
      const randomPassword = crypto.randomBytes(48).toString("hex");
      user = await User.create({
        name: payload.name || email.split("@")[0],
        email,
        password: await bcrypt.hash(randomPassword, 12),
        authProvider: "google",
        googleId: payload.sub,
        emailVerified: true,
        avatarUrl: payload.picture || "",
      });
    } else {
      if (!user.googleId) user.googleId = payload.sub;
      user.emailVerified = true;
      if (!user.avatarUrl && payload.picture) user.avatarUrl = payload.picture;
      await user.save();
    }

    const token = createSessionToken(user);
    const redirectState = req.query.state
      ? `&redirect=${encodeURIComponent(req.query.state)}`
      : "";
    return res.redirect(
      `${frontendUrl}/login?token=${token}&user=${encodeURIComponent(
        JSON.stringify(publicUser(user))
      )}${redirectState}`
    );
  } catch (error) {
    console.error("Google callback error:", error.message);
    return res.redirect(
      `${frontendUrl}/login?error=${encodeURIComponent(
        error.message || "Google authentication failed. Please try again."
      )}`
    );
  }
};

// Sends a six-digit, single-use OTP. Only its hash is stored in MongoDB.
export const requestPasswordReset = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    if (!isValidEmail(email)) return res.status(400).json({ success: false, message: "Enter a valid email address." });
    const user = await User.findOne({ email });
    // Keep the response identical whether or not the email exists.
    if (!user) return res.status(200).json({ success: true, message: "If an account exists for this email, an OTP has been sent." });
    const otp = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    user.resetOtpHash = crypto.createHash("sha256").update(otp).digest("hex");
    user.resetOtpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    user.resetOtpAttempts = 0;
    user.resetVerifiedAt = undefined;
    user.resetTokenHash = undefined;
    user.resetTokenExpiresAt = undefined;
    await user.save();
    const transport = mailTransport();
    await transport.sendMail({
      from: process.env.MAIL_FROM || process.env.MAIL_USER,
      to: user.email,
      subject: "Your Prepzo password reset code",
      text: `Your Prepzo password reset code is ${otp}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#172033"><h2>Reset your Prepzo password</h2><p>Use this one-time code to reset your password:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px;padding:16px;background:#f3f0ff;border-radius:12px;text-align:center">${otp}</p><p>This code expires in 10 minutes. If you didn't request it, ignore this email.</p></div>`,
    });
    return res.status(200).json({ success: true, message: "If an account exists for this email, an OTP has been sent." });
  } catch (error) {
    console.error("Password reset email error:", error.message);
    return res.status(error.statusCode || 500).json({ success: false, message: error.statusCode ? error.message : "Could not send the OTP. Please try again later." });
  }
};

export const verifyPasswordResetOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const otp = String(req.body.otp || "").trim();
    if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) return res.status(400).json({ success: false, message: "Enter your email and the six-digit OTP." });
    const user = await User.findOne({ email }).select("+resetOtpHash +resetOtpExpiresAt +resetOtpAttempts +resetVerifiedAt +resetTokenHash +resetTokenExpiresAt");
    if (!user || !user.resetOtpHash || !user.resetOtpExpiresAt || user.resetOtpExpiresAt.getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: "OTP is invalid or expired. Request a new code." });
    }
    if ((user.resetOtpAttempts || 0) >= 5) return res.status(429).json({ success: false, message: "Too many incorrect attempts. Request a new OTP." });
    const otpHash = crypto.createHash("sha256").update(otp).digest("hex");
    if (otpHash !== user.resetOtpHash) {
      user.resetOtpAttempts = (user.resetOtpAttempts || 0) + 1;
      await user.save();
      return res.status(400).json({ success: false, message: "Incorrect OTP. Please check your email and try again." });
    }
    const resetToken = crypto.randomBytes(32).toString("hex");
    user.resetOtpHash = undefined;
    user.resetOtpExpiresAt = undefined;
    user.resetOtpAttempts = 0;
    user.resetVerifiedAt = new Date();
    user.resetTokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
    user.resetTokenExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();
    return res.status(200).json({ success: true, message: "OTP verified. Create your new password.", resetToken });
  } catch (error) {
    console.error("OTP verification error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to verify the OTP right now." });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const resetToken = String(req.body.resetToken || "");
    const password = String(req.body.password || "");
    if (!isValidEmail(email) || !resetToken || !password) return res.status(400).json({ success: false, message: "Email, verified reset token and new password are required." });
    if (password.length < 8 || password.length > 128) return res.status(400).json({ success: false, message: "Password must be between 8 and 128 characters." });
    const user = await User.findOne({ email }).select("+resetOtpHash +resetOtpExpiresAt +resetOtpAttempts +resetVerifiedAt +resetTokenHash +resetTokenExpiresAt");
    if (!user || !user.resetTokenHash || !user.resetTokenExpiresAt || user.resetTokenExpiresAt.getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: "Password reset session expired. Start again." });
    }
    const providedHash = crypto.createHash("sha256").update(resetToken).digest("hex");
    if (providedHash !== user.resetTokenHash || !user.resetVerifiedAt) return res.status(400).json({ success: false, message: "Password reset session is invalid. Verify the OTP again." });
    user.password = await bcrypt.hash(password, 12);
    user.resetOtpHash = undefined;
    user.resetOtpExpiresAt = undefined;
    user.resetOtpAttempts = 0;
    user.resetVerifiedAt = undefined;
    user.resetTokenHash = undefined;
    user.resetTokenExpiresAt = undefined;
    await user.save();
    return res.status(200).json({ success: true, message: "Password updated successfully. Please sign in with your new password." });
  } catch (error) {
    console.error("Password reset error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to update your password right now." });
  }
};

export const getMe = async (req, res) => {
  try {
    const userId = req.user.userId || req.user.id || req.user._id;
    const user = await User.findById(userId).select("-password -resetOtpHash -resetTokenHash");
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    return res.status(200).json({ success: true, user: publicUser(user) });
  } catch (error) {
    console.error("Get me error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load your account." });
  }
};
