import express from "express";
import { getDbStatus, isDbConnected } from "../config/db.js";

const router = express.Router();

router.get("/", (req, res) => {
  const dbConnected = isDbConnected();
  const dbStatus = getDbStatus();

  const statusCode = dbConnected ? 200 : 503;
  res.status(statusCode).json({
    success: dbConnected,
    status: dbConnected ? "healthy" : "degraded",
    message: dbConnected
      ? "AI Coach backend is running and connected to database"
      : "AI Coach backend is running, but database connection is unavailable",
    database: dbStatus,
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

export default router;
