"use strict";

// API keys are supplied by the operator. This module only rotates among
// already-configured keys; it never creates keys, purchases credits, or logs secrets.
function parseApiKeys(...values) {
  const keys = [];
  for (const value of values) {
    if (typeof value !== "string") continue;
    for (const item of value.split(/[,;\r\n]+/)) {
      const key = item.trim();
      if (key && !keys.includes(key)) keys.push(key);
    }
  }
  return keys;
}

function isKeySpecificFailure(error) {
  const status = Number(error?.status);
  if (status === 401 || status === 402 || status === 403 || status === 429) return true;
  const message = String(error?.message || "").toLowerCase();
  return /quota[_ ]?exceeded|resource[_ ]?exhausted|insufficient[_ ]credits|rate[_ -]?limit|too many requests/.test(message);
}

function createApiKeyRotator({ cooldownMs = 60_000, invalidKeyCooldownMs = 10 * 60_000, now = Date.now } = {}) {
  const states = new Map();
  let cursor = 0;

  async function run(keys, operation) {
    const list = Array.isArray(keys) ? [...new Set(keys.filter(key => typeof key === "string" && key.trim()))] : [];
    if (!list.length) {
      const error = new Error("No API key is configured.");
      error.status = 503;
      throw error;
    }

    const timestamp = now();
    const ordered = [];
    for (let offset = 0; offset < list.length; offset++) {
      const index = (cursor + offset) % list.length;
      const key = list[index];
      const state = states.get(key);
      if (!state || state.until <= timestamp) ordered.push({ key, index });
    }
    // If all keys are cooling down, make one best-effort attempt with the
    // earliest-expiring key instead of failing without contacting the provider.
    if (!ordered.length) {
      const earliest = list
        .map((key, index) => ({ key, index, until: states.get(key)?.until || 0 }))
        .sort((a, b) => a.until - b.until)[0];
      ordered.push(earliest);
    }

    let lastError;
    for (const item of ordered) {
      try {
        const result = await operation(item.key);
        cursor = (item.index + 1) % list.length;
        states.delete(item.key);
        return result;
      } catch (error) {
        lastError = error;
        if (!isKeySpecificFailure(error)) throw error;
        const status = Number(error?.status);
        const wait = status === 401 || status === 403 ? invalidKeyCooldownMs : cooldownMs;
        states.set(item.key, { until: now() + wait, status });
      }
    }
    throw lastError;
  }

  return { run };
}

module.exports = { parseApiKeys, isKeySpecificFailure, createApiKeyRotator };
