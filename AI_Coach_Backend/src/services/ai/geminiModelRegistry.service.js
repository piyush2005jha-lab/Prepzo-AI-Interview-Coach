/**
 * Prepzo Centralized Gemini Model Registry & Quota-Aware Rate Limiter
 *
 * Verified Free-Tier Model Hierarchy (via Gemini Models API):
 *  1. Primary:   gemini-3.5-flash-lite  (15 RPM, 250K TPM, 500 RPD)
 *  2. Fallback1: gemini-3.8-flash       ( 5 RPM, 250K TPM,  20 RPD)
 *  3. Fallback2: gemini-3-flash-preview ( 5 RPM, 250K TPM,  20 RPD)
 *
 * Features:
 * - Environment-driven model & fallback configuration
 * - Daily quota reset aligned strictly to America/Los_Angeles midnight (PST/PDT DST-aware)
 * - Enforces RPM, TPM (tokens-per-minute), and RPD limits
 * - Immediate 429 cooldown tracking (avoids repeatedly retrying exhausted models)
 * - MongoDB-backed persistence via GeminiQuotaState for consistency across workers & restarts
 */

import mongoose from "mongoose";
import GeminiQuotaState, { GeminiQuotaMinuteBucket } from "../../models/GeminiQuotaState.js";

export const DEFAULT_PRIMARY_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-3-flash-preview"];
export const QUOTA_TIMEZONE = "America/Los_Angeles";

const DEFAULT_MODEL_LIMITS = {
  "gemini-3.5-flash-lite": { rpm: 15, tpm: 250000, rpd: 500, minIntervalMs: 4200 },
  "gemini-3.8-flash": { rpm: 5, tpm: 250000, rpd: 20, minIntervalMs: 12500 },
  "gemini-3-flash-preview": { rpm: 5, tpm: 250000, rpd: 20, minIntervalMs: 12500 },
  "gemini-2.5-flash-lite": { rpm: 15, tpm: 250000, rpd: 500, minIntervalMs: 4200 },
  "gemini-2.5-flash": { rpm: 5, tpm: 250000, rpd: 20, minIntervalMs: 12500 },
};

const pacificDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: QUOTA_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// In-memory per-model quota & telemetry cache + per-model atomic reservation lock chain
const modelStates = new Map();
const reservationLocks = new Map();

function withModelLock(modelId, fn) {
  const prev = reservationLocks.get(modelId) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  reservationLocks.set(modelId, prev.then(() => next));
  return prev.then(fn).finally(() => {
    release();
  });
}

/**
 * Returns the YYYY-MM-DD calendar date in America/Los_Angeles (automatically handles PST/PDT DST).
 */
export function getPacificDayKey(now = Date.now()) {
  return pacificDateFormatter.format(new Date(now));
}

export function getModelLimits(modelId) {
  const key = String(modelId || "").trim();
  const base = DEFAULT_MODEL_LIMITS[key] || { rpm: 5, tpm: 250000, rpd: 20, minIntervalMs: 12500 };
  if (key === getPrimaryGeminiModel()) {
    const envRpm = Number(process.env.GEMINI_PRIMARY_RPM);
    const envTpm = Number(process.env.GEMINI_PRIMARY_TPM);
    const envRpd = Number(process.env.GEMINI_PRIMARY_RPD);
    return {
      rpm: Number.isFinite(envRpm) && envRpm > 0 ? envRpm : base.rpm,
      tpm: Number.isFinite(envTpm) && envTpm > 0 ? envTpm : base.tpm,
      rpd: Number.isFinite(envRpd) && envRpd > 0 ? envRpd : base.rpd,
      minIntervalMs:
        Number.isFinite(envRpm) && envRpm > 0
          ? Math.ceil(60000 / envRpm) + 200
          : base.minIntervalMs,
    };
  }
  return base;
}

function getOrCreateState(modelId, now = Date.now()) {
  const today = getPacificDayKey(now);
  let state = modelStates.get(modelId);
  if (!state) {
    state = {
      dayKey: today,
      dailyRequests: 0,
      recentTimestamps: [],
      recentTokenEvents: [], // [{ ts, tokens }]
      cooldownUntil: 0,
      last429Reason: null,
      dbHydrated: false,
      tokenUsage: { promptTokens: 0, outputTokens: 0, totalTokens: 0, calls: 0 },
    };
    modelStates.set(modelId, state);
  }
  if (state.dayKey !== today) {
    state.dayKey = today;
    state.dailyRequests = 0;
    state.cooldownUntil = 0;
    state.last429Reason = null;
    state.dbHydrated = false;
  }
  // Prune 60-second rolling windows (RPM & TPM)
  state.recentTimestamps = state.recentTimestamps.filter((ts) => now - ts < 60000);
  state.recentTokenEvents = state.recentTokenEvents.filter((ev) => now - ev.ts < 60000);
  return state;
}

async function hydrateFromMongoIfConnected(modelId) {
  if (mongoose.connection?.readyState !== 1) return;
  const state = getOrCreateState(modelId);
  if (state.dbHydrated) return;
  try {
    const doc = await GeminiQuotaState.findOne({
      modelId,
      pacificDayKey: state.dayKey,
    }).lean();
    if (doc) {
      state.dailyRequests = Math.max(state.dailyRequests, doc.dailyRequests || 0);
      if (doc.cooldownUntil) {
        const ms = new Date(doc.cooldownUntil).getTime();
        if (ms > state.cooldownUntil) state.cooldownUntil = ms;
      }
      if (doc.last429Reason && !state.last429Reason) {
        state.last429Reason = doc.last429Reason;
      }
      state.tokenUsage.promptTokens = Math.max(state.tokenUsage.promptTokens, doc.promptTokens || 0);
      state.tokenUsage.outputTokens = Math.max(state.tokenUsage.outputTokens, doc.outputTokens || 0);
      state.tokenUsage.totalTokens = Math.max(state.tokenUsage.totalTokens, doc.totalTokens || 0);
      state.tokenUsage.calls = Math.max(state.tokenUsage.calls, doc.totalCalls || 0);
    }
    state.dbHydrated = true;
  } catch {
    // non-fatal if DB unreachable
  }
}

function persistQuotaUpdateAsync(modelId, pacificDayKey, updateDoc) {
  if (mongoose.connection?.readyState !== 1) return;
  GeminiQuotaState.updateOne(
    { modelId, pacificDayKey },
    updateDoc,
    { upsert: true }
  ).catch(() => {});
}

export function getPrimaryGeminiModel() {
  return (
    process.env.GEMINI_EVAL_MODEL?.trim() ||
    process.env.GEMINI_PRIMARY_MODEL?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    DEFAULT_PRIMARY_MODEL
  );
}

export function getFallbackGeminiModels() {
  const raw = process.env.GEMINI_FALLBACK_MODELS;
  const list = raw
    ? raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : DEFAULT_FALLBACK_MODELS;
  const primary = getPrimaryGeminiModel();
  return [...new Set(list)].filter((m) => m !== primary);
}

export function getConfiguredModelChain() {
  return [getPrimaryGeminiModel(), ...getFallbackGeminiModels()];
}

export function getRecentTokensUsed(modelId, now = Date.now()) {
  const state = getOrCreateState(modelId, now);
  return state.recentTokenEvents.reduce((sum, ev) => sum + (ev.tokens || 0), 0);
}

export function isModelAvailable(modelId, now = Date.now(), estimatedTokens = 0) {
  const state = getOrCreateState(modelId, now);
  const limits = getModelLimits(modelId);
  if (state.cooldownUntil > now) return false;
  if (state.dailyRequests >= limits.rpd) return false;
  if (estimatedTokens > 0 && getRecentTokensUsed(modelId, now) + estimatedTokens > limits.tpm) {
    return false;
  }
  return true;
}

/**
 * Returns the ordered list of models currently eligible (not in 429 cooldown, over RPD, or over TPM).
 */
export function selectAvailableModelChain(preferredModel = null, estimatedTokens = 0) {
  const chain = preferredModel
    ? [preferredModel, ...getConfiguredModelChain().filter((m) => m !== preferredModel)]
    : getConfiguredModelChain();
  const now = Date.now();
  return chain.filter((m) => isModelAvailable(m, now, estimatedTokens));
}

/**
 * Hydrates persisted quota state from MongoDB (if connected), enforces RPM & TPM windows,
 * and atomically reserves a request slot across workers/restarts.
 */
export async function reserveModelRequestSlot(
  modelId,
  { skipThrottle = false, estimatedTokens = 2500 } = {}
) {
  return withModelLock(modelId, async () => {
    await hydrateFromMongoIfConnected(modelId);
    const state = getOrCreateState(modelId);
    const limits = getModelLimits(modelId);

    if (!skipThrottle) {
      const now = Date.now();
      // 1. Respect RPM window (serialized atomically via withModelLock)
      if (state.recentTimestamps.length >= limits.rpm) {
        const oldest = state.recentTimestamps[0];
        const waitMs = Math.max(0, 60500 - (now - oldest));
        if (waitMs > 0 && waitMs <= 65000) {
          await new Promise((r) => setTimeout(r, waitMs));
        }
      } else if (state.recentTimestamps.length > 0) {
        const last = state.recentTimestamps[state.recentTimestamps.length - 1];
        const minGap = Math.min(limits.minIntervalMs, 4500);
        const waitMs = Math.max(0, minGap - (Date.now() - last));
        if (waitMs > 0) {
          await new Promise((r) => setTimeout(r, waitMs));
        }
      }

      // 2. Respect TPM (Tokens-Per-Minute) rolling 60s window atomically
      const freshNow = Date.now();
      const recentTokens = getRecentTokensUsed(modelId, freshNow);
      if (recentTokens + estimatedTokens > limits.tpm && state.recentTokenEvents.length > 0) {
        const oldestTokenTs = state.recentTokenEvents[0].ts;
        const waitMs = Math.max(0, 60500 - (freshNow - oldestTokenTs));
        if (waitMs > 0 && waitMs <= 65000) {
          await new Promise((r) => setTimeout(r, waitMs));
        }
      }
    }

    const ts = Date.now();
    const freshState = getOrCreateState(modelId, ts);

    // Atomic distributed reservation in MongoDB for RPM + TPM (minute bucket) AND RPD (Pacific day)
    if (mongoose.connection?.readyState === 1) {
      const minuteKey = new Date(ts).toISOString().slice(0, 16);
      try {
        await GeminiQuotaMinuteBucket.findOneAndUpdate(
          {
            modelId,
            minuteKey,
            requests: { $lt: limits.rpm },
            tokens: { $lte: Math.max(0, limits.tpm - estimatedTokens) },
          },
          {
            $inc: { requests: 1, tokens: estimatedTokens },
            $setOnInsert: { expiresAt: new Date(ts + 5 * 60 * 1000) },
          },
          { upsert: true, new: true }
        ).lean();
      } catch (minErr) {
        if (minErr?.code === 11000) {
          const limitErr = new Error(
            `Distributed RPM/TPM limit (${limits.rpm} RPM / ${limits.tpm} TPM) reached for ${modelId} in minute ${minuteKey}.`
          );
          limitErr.statusCode = 429;
          limitErr.errorCategory = "rate_limit";
          limitErr.isQuotaError = true;
          throw limitErr;
        }
      }

      try {
        const updated = await GeminiQuotaState.findOneAndUpdate(
          {
            modelId,
            pacificDayKey: freshState.dayKey,
            dailyRequests: { $lt: limits.rpd },
          },
          { $inc: { dailyRequests: 1 } },
          { upsert: true, new: true }
        ).lean();
        if (updated) {
          freshState.dailyRequests = Math.max(freshState.dailyRequests + 1, updated.dailyRequests);
        }
      } catch (atomicErr) {
        if (atomicErr?.code === 11000) {
          freshState.dailyRequests = limits.rpd;
          const limitErr = new Error(
            `Daily RPD limit (${limits.rpd}) reached for ${modelId} (${freshState.dayKey} ${QUOTA_TIMEZONE}).`
          );
          limitErr.statusCode = 429;
          limitErr.errorCategory = "rate_limit";
          limitErr.isQuotaError = true;
          throw limitErr;
        }
      }
    } else {
      if (freshState.dailyRequests >= limits.rpd) {
        const limitErr = new Error(
          `Daily RPD limit (${limits.rpd}) reached for ${modelId} (${freshState.dayKey} ${QUOTA_TIMEZONE}).`
        );
        limitErr.statusCode = 429;
        limitErr.errorCategory = "rate_limit";
        limitErr.isQuotaError = true;
        throw limitErr;
      }
      freshState.dailyRequests += 1;
    }

    freshState.recentTimestamps.push(ts);
    if (estimatedTokens > 0) {
      freshState.recentTokenEvents.push({ ts, tokens: estimatedTokens });
    }
  });
}

/**
 * Marks a model as rate-limited (HTTP 429) both in memory and in MongoDB so all workers
 * skip it immediately instead of hammering an exhausted quota.
 */
export function markModelRateLimited(
  modelId,
  { retryAfterMs = null, isDailyExhausted = false, reason = "" } = {}
) {
  const state = getOrCreateState(modelId);
  const now = Date.now();
  const cooldownMs = isDailyExhausted
    ? 60 * 60 * 1000
    : Math.max(60 * 1000, Number(retryAfterMs) || 5 * 60 * 1000);
  state.cooldownUntil = now + cooldownMs;
  state.last429Reason = reason || "HTTP 429 rate/quota limit exceeded";

  persistQuotaUpdateAsync(modelId, state.dayKey, {
    $set: {
      cooldownUntil: new Date(state.cooldownUntil),
      last429Reason: state.last429Reason,
    },
  });
}

/**
 * Records actual token usage metadata returned by the Gemini API (for TPM + persisted telemetry).
 */
export function recordModelTokenUsage(modelId, usageMetadata = null) {
  if (!usageMetadata || typeof usageMetadata !== "object") return null;
  const now = Date.now();
  const state = getOrCreateState(modelId, now);
  const promptTokens = Number(usageMetadata.promptTokenCount) || 0;
  const outputTokens = Number(usageMetadata.candidatesTokenCount) || 0;
  const totalTokens = Number(usageMetadata.totalTokenCount) || promptTokens + outputTokens;

  state.recentTokenEvents.push({ ts: now, tokens: totalTokens });
  state.tokenUsage.promptTokens += promptTokens;
  state.tokenUsage.outputTokens += outputTokens;
  state.tokenUsage.totalTokens += totalTokens;
  state.tokenUsage.calls += 1;

  persistQuotaUpdateAsync(modelId, state.dayKey, {
    $inc: {
      promptTokens,
      outputTokens,
      totalTokens,
      totalCalls: 1,
    },
  });

  return { promptTokens, outputTokens, totalTokens };
}

/**
 * Returns a snapshot of model configuration, Pacific day key, RPM/TPM/RPD usage, cooldowns, and tokens.
 */
export function getGeminiQuotaSnapshot() {
  const now = Date.now();
  const chain = getConfiguredModelChain();
  return chain.map((modelId) => {
    const state = getOrCreateState(modelId, now);
    const limits = getModelLimits(modelId);
    return {
      model: modelId,
      isPrimary: modelId === getPrimaryGeminiModel(),
      quotaTimezone: QUOTA_TIMEZONE,
      pacificDayKey: state.dayKey,
      limits,
      dailyRequestsUsed: state.dailyRequests,
      rpmRequestsLast60s: state.recentTimestamps.length,
      tpmTokensLast60s: getRecentTokensUsed(modelId, now),
      available: isModelAvailable(modelId, now),
      cooldownRemainingSec: state.cooldownUntil > now ? Math.ceil((state.cooldownUntil - now) / 1000) : 0,
      last429Reason: state.last429Reason,
      tokenUsage: { ...state.tokenUsage },
    };
  });
}

/**
 * Resets in-memory quota/cooldown state (for deterministic unit testing).
 */
export function resetGeminiQuotaState() {
  modelStates.clear();
}
