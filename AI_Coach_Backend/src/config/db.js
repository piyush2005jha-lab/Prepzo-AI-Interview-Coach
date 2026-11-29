import mongoose from "mongoose";

// Disable Mongoose command buffering so operations fail fast when disconnected
// rather than hanging for 10 seconds with "buffering timed out"
mongoose.set("bufferCommands", false);

let retryTimer = null;
let isConnecting = false;

const MONGO_OPTIONS = {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  maxPoolSize: 10,
  family: 4,
};

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export function getDbStatus() {
  const states = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };
  const readyState = mongoose.connection.readyState;
  return {
    status: states[readyState] || "unknown",
    readyState,
    host: mongoose.connection.host || null,
    name: mongoose.connection.name || null,
  };
}

// Connection event listeners
mongoose.connection.on("connected", () => {
  console.log(`[Database] MongoDB connected successfully to ${mongoose.connection.host}/${mongoose.connection.name}`);
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
});

mongoose.connection.on("disconnected", () => {
  console.warn("[Database] MongoDB disconnected. Operations requiring database will fail fast.");
  scheduleReconnect();
});

mongoose.connection.on("reconnected", () => {
  console.log("[Database] MongoDB reconnected successfully.");
});

mongoose.connection.on("error", (err) => {
  console.error("[Database] MongoDB connection error:", err.message);
});

function scheduleReconnect(delayMs = 10000) {
  if (retryTimer || isConnecting || isDbConnected()) return;
  retryTimer = setTimeout(async () => {
    retryTimer = null;
    console.log("[Database] Attempting MongoDB reconnection...");
    await connectDB();
  }, delayMs);
  if (retryTimer.unref) retryTimer.unref();
}

const connectDB = async () => {
  if (isDbConnected()) return;
  if (isConnecting) return;

  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error("[Database] MONGO_URI is not set in environment.");
    return;
  }

  isConnecting = true;
  try {
    await mongoose.connect(mongoUri, MONGO_OPTIONS);
  } catch (error) {
    console.error(`[Database] MongoDB initial connection failed: ${error.message}`);

    // Check for IP Whitelist or Network access issues
    if (
      error.message?.includes("whitelist") ||
      error.message?.includes("Could not connect to any servers") ||
      error.message?.includes("ETIMEOUT")
    ) {
      console.error("[Database] NOTE: This usually indicates your current public IP is not whitelisted in MongoDB Atlas Network Access.");
      console.error("[Database] Action: Go to Atlas Console -> Network Access -> Add IP Address (choose 'Allow Access from Anywhere' 0.0.0.0/0 or add your current IP).");
    }

    if (process.env.NODE_ENV === "production") {
      process.exit(1);
    } else {
      console.warn("[Database] Running in development mode. Will attempt to reconnect in the background.");
      scheduleReconnect();
    }
  } finally {
    isConnecting = false;
  }
};

export default connectDB;
