import dns from "node:dns";
import process from "node:process";

// Configure DNS resolution to prioritize IPv4 over IPv6.
// In Node.js 18+ and OpenSSL 3.x on Windows, dual-stack resolution race conditions
// can corrupt TLS handshake state against MongoDB Atlas shards (causing SSL alert 80).
try {
  dns.setDefaultResultOrder("ipv4first");
} catch (e) {
  // Gracefully fallback if runtime doesn't support setDefaultResultOrder
}
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import connectDB from "./config/db.js";
import { buildCorsConfig } from "./config/cors.js";
import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import interviewRoutes from "./routes/interview.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import aiInsightsRoutes from "./routes/aiInsights.routes.js";
import achievementRoutes from "./routes/achievement.routes.js";
import resourceRoutes from "./routes/resource.routes.js";
import settingsRoutes from "./routes/settings.routes.js";
import questionBankRoutes from "./routes/questionBank.routes.js";
import resumeRoutes from "./routes/resume.routes.js";
import errorMiddleware from "./middleware/error.middleware.js";
import { recoverStaleEvaluationJobs } from "./services/evaluation/evaluationQueue.service.js";

dotenv.config();

// Only override DNS servers if explicitly provided in environment.
// Never default to external public DNS (e.g. 8.8.8.8) which is blocked on many institutional/firewalled networks.
if (process.env.DNS_SERVERS && process.env.DNS_SERVERS.trim()) {
  const customDnsServers = process.env.DNS_SERVERS
    .split(",")
    .map((server) => server.trim())
    .filter(Boolean);

  if (customDnsServers.length > 0) {
    try {
      dns.setServers(customDnsServers);
      console.log(`Configured custom DNS servers: ${customDnsServers.join(", ")}`);
    } catch (dnsErr) {
      console.warn("Failed to set custom DNS servers:", dnsErr.message);
    }
  }
}

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";

// Validate essential environment configuration before starting.
const requiredEnvironment = ["MONGO_URI", "JWT_SECRET"];
const missingEnvironment = requiredEnvironment.filter(
  (key) => !process.env[key]?.trim()
);

if (missingEnvironment.length > 0) {
  console.error(
    `Missing required environment variable(s): ${missingEnvironment.join(", ")}`
  );
  process.exit(1);
}

// Configure environment-driven CORS policy with explicit origin validation.
const { allowedOrigins, corsOptions, allowLocalhostInDev, vercelProject } =
  buildCorsConfig(process.env);

app.disable("x-powered-by");

// Baseline security headers for API responses.
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.use(cors(corsOptions));
app.options("/{*splat}", cors(corsOptions));

// Limit request body sizes to reduce unnecessary resource consumption.
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

// API routes
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/interviews", interviewRoutes);
app.use("/api/mock-history", interviewRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/ai-insights", aiInsightsRoutes);
app.use("/api/achievements", achievementRoutes);
app.use("/api/resources", resourceRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/questions", questionBankRoutes);
app.use("/api/resume", resumeRoutes);

// Return consistent JSON for unknown routes.
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handling must be registered after routes.
app.use(errorMiddleware);

let server;
let shutdownStarted = false;

async function startServer() {
  try {
    await connectDB();
    recoverStaleEvaluationJobs().catch(() => {});

    server = app.listen(PORT, "0.0.0.0", () => {
      console.log(`Prepzo API listening on port ${PORT}`);
      console.log(`Environment: ${NODE_ENV}`);
      console.log(
        `Allowed frontend origins: ${
          allowedOrigins.length > 0 ? allowedOrigins.join(", ") : "(none)"
        }${allowLocalhostInDev ? " (+ localhost dev ports)" : ""}${
          vercelProject ? ` (+ Vercel previews for ${vercelProject})` : ""
        }`
      );
    });

    server.on("error", (error) => {
      console.error("HTTP server error:", error.message);
      process.exitCode = 1;
    });
  } catch (error) {
    console.error("Prepzo API startup failed:", error.message);
    process.exitCode = 1;
    process.exit();
  }
}

function shutdown(signal) {
  if (shutdownStarted) return;
  shutdownStarted = true;

  console.log(`${signal} received. Shutting down Prepzo API...`);

  if (!server) {
    process.exit(0);
    return;
  }

  const forceExitTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out.");
    process.exit(1);
  }, 10000);

  forceExitTimer.unref();

  server.close(async (error) => {
    if (error) {
      console.error("Error closing HTTP server:", error.message);
      process.exitCode = 1;
    }

    try {
      const mongoose = await import("mongoose");
      await mongoose.default.connection.close();
      console.log("MongoDB connection closed.");
    } catch (closeError) {
      console.error(
        "Error closing MongoDB connection:",
        closeError.message
      );
      process.exitCode = 1;
    }

    clearTimeout(forceExitTimer);
    process.exit();
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

startServer();
