
import dns from "node:dns";
import process from "node:process";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import connectDB from "./config/db.js";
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
import errorMiddleware from "./middleware/error.middleware.js";

dotenv.config();

// Preserve the DNS workaround used by the existing project.
// Override DNS_SERVERS in .env only if you need different DNS servers.
const dnsServers = (process.env.DNS_SERVERS || "8.8.8.8,8.8.4.4")
  .split(",")
  .map((server) => server.trim())
  .filter(Boolean);

if (dnsServers.length > 0) {
  dns.setServers(dnsServers);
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

// Configure allowed frontend origins.
// Multiple origins can be separated by commas in FRONTEND_URL.
const allowedOrigins = (
  process.env.FRONTEND_URL || "http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");

app.use(
  cors({
    origin(origin, callback) {
      // Requests without Origin are common for server-side health checks.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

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

    server = app.listen(PORT, () => {
      console.log(`Prepzo API listening on port ${PORT}`);
      console.log(`Environment: ${NODE_ENV}`);
      console.log(`Allowed frontend origins: ${allowedOrigins.join(", ")}`);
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
