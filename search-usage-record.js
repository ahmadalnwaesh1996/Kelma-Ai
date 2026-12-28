"use strict";

const SEARCH_PROVIDERS = new Set(["tavily", "exa"]);

function safeCount(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= 0 ? number : null;
}

function safeCost(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function createSearchUsageRecord({
  provider, requestId, attempt = 1, status, creditsUsed = null,
  costUsd = null, durationMs = null, resultCount = null, occurredAt = new Date().toISOString()
} = {}) {
  if (!SEARCH_PROVIDERS.has(provider)) throw new TypeError("Invalid search provider.");
  if (typeof requestId !== "string" || !/^[a-f0-9-]{16,64}$/i.test(requestId)) {
    throw new TypeError("Invalid search usage request identifier.");
  }
  if (!Number.isSafeInteger(attempt) || attempt < 1 || attempt > 100) {
    throw new TypeError("Invalid search usage attempt.");
  }
  if (!["success", "failed"].includes(status)) throw new TypeError("Invalid search usage status.");
  if (typeof occurredAt !== "string" || !Number.isFinite(Date.parse(occurredAt))) {
    throw new TypeError("Invalid search usage timestamp.");
  }
  return Object.freeze({
    schemaVersion: 1, provider, requestId, attempt, status,
    creditsUsed: safeCount(creditsUsed), costUsd: safeCost(costUsd),
    durationMs: safeCount(durationMs), resultCount: safeCount(resultCount),
    occurredAt: new Date(occurredAt).toISOString()
  });
}

function sanitizeSearchProviderUsage(records) {
  if (!Array.isArray(records)) return [];
  return records.slice(0, 300).map(item => {
    const attempt = safeCount(item?.attempt);
    const creditsUsed = safeCount(item?.creditsUsed);
    const durationMs = safeCount(item?.durationMs);
    const resultCount = safeCount(item?.resultCount);
    const costUsd = safeCost(item?.costUsd);
    return {
      provider: SEARCH_PROVIDERS.has(item?.provider) ? item.provider : "unknown",
      attempt: attempt !== null && attempt > 0 && attempt <= 100 ? attempt : null,
      status: ["success", "failed"].includes(item?.status) ? item.status : "unknown",
      creditsUsed,
      costUsd,
      durationMs,
      resultCount,
      occurredAt: typeof item?.occurredAt === "string" && Number.isFinite(Date.parse(item.occurredAt))
        ? new Date(item.occurredAt).toISOString()
        : null
    };
  });
}

function emitSearchUsage(observer, record) {
  if (typeof observer !== "function" || !record || !Object.isFrozen(record)) return false;
  queueMicrotask(() => {
    try { Promise.resolve(observer(record)).catch(() => {}); }
    catch { /* Optional usage telemetry must never affect search results. */ }
  });
  return true;
}

module.exports = { createSearchUsageRecord, emitSearchUsage, sanitizeSearchProviderUsage };
