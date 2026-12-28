"use strict";

const PROVIDER_USAGE_FIELDS = Object.freeze({
  gemini: {
    inputTokens: "promptTokenCount",
    outputTokens: "candidatesTokenCount",
    totalTokens: "totalTokenCount"
  },
  groq: {
    inputTokens: "prompt_tokens",
    outputTokens: "completion_tokens",
    totalTokens: "total_tokens"
  },
  openrouter: {
    inputTokens: "prompt_tokens",
    outputTokens: "completion_tokens",
    totalTokens: "total_tokens"
  }
});

function safeCount(value) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) return null;
  return value;
}

function safeCost(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 1e8) / 1e8;
}

function safeText(value, maxLength) {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) return null;
  return /^[a-zA-Z0-9._:/-]+$/.test(normalized) ? normalized : null;
}

/**
 * Build a privacy-minimized usage record from provider usage metadata.
 * Deliberately ignores prompts, completions, headers, credentials, and unknown fields.
 */
function createProviderUsageRecord({
  provider,
  model,
  usage,
  requestId,
  attempt = 1,
  isFallback = false,
  status = "success",
  durationMs = null,
  occurredAt = new Date().toISOString()
} = {}) {
  const providerName = safeText(provider, 24)?.toLowerCase();
  const fields = PROVIDER_USAGE_FIELDS[providerName];
  if (!fields) throw new TypeError("Unsupported usage provider.");
  if (!usage || typeof usage !== "object" || Array.isArray(usage)) {
    throw new TypeError("Provider usage metadata is required.");
  }

  const safeAttempt = safeCount(attempt);
  if (safeAttempt === null || safeAttempt < 1) throw new TypeError("Invalid attempt number.");
  if (typeof isFallback !== "boolean") throw new TypeError("Invalid fallback flag.");
  if (status !== "success" && status !== "failed" && status !== "incomplete") {
    throw new TypeError("Invalid usage status.");
  }

  const record = {
    schemaVersion: 1,
    requestId: safeText(requestId, 80),
    provider: providerName,
    model: safeText(model, 120),
    attempt: safeAttempt,
    isFallback,
    status,
    inputTokens: safeCount(usage[fields.inputTokens]),
    outputTokens: safeCount(usage[fields.outputTokens]),
    totalTokens: safeCount(usage[fields.totalTokens]),
    costUsd: providerName === "openrouter" ? safeCost(usage.cost) : null,
    durationMs: safeCount(durationMs),
    occurredAt: typeof occurredAt === "string" && !Number.isNaN(Date.parse(occurredAt))
      ? new Date(occurredAt).toISOString()
      : null
  };

  return Object.freeze(record);
}

module.exports = { createProviderUsageRecord };
