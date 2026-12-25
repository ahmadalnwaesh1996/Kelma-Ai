const { randomUUID } = require("node:crypto");

const DEFAULT_IDLE_TTL_MS = 30 * 60 * 1000;
const DEFAULT_ABSOLUTE_TTL_MS = 2 * 60 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 500;

class DeveloperPanelTokenStore {
  constructor({
    idleTtlMs = DEFAULT_IDLE_TTL_MS,
    absoluteTtlMs = DEFAULT_ABSOLUTE_TTL_MS,
    maxEntries = DEFAULT_MAX_ENTRIES,
    now = Date.now
  } = {}) {
    this.idleTtlMs = idleTtlMs;
    this.absoluteTtlMs = absoluteTtlMs;
    this.maxEntries = maxEntries;
    this.now = now;
    this.tokens = new Map();
  }

  cleanupExpired(now = this.now()) {
    for (const [token, entry] of this.tokens) {
      if (now - entry.lastSeenAt >= this.idleTtlMs ||
          now - entry.createdAt >= this.absoluteTtlMs) {
        this.tokens.delete(token);
      }
    }
  }

  create(userId) {
    const now = this.now();
    this.cleanupExpired(now);

    if (this.tokens.size >= this.maxEntries) {
      let oldestToken = null;
      let oldestActivity = Infinity;
      for (const [token, entry] of this.tokens) {
        if (entry.lastSeenAt < oldestActivity) {
          oldestToken = token;
          oldestActivity = entry.lastSeenAt;
        }
      }
      if (oldestToken) this.tokens.delete(oldestToken);
    }

    const token = randomUUID() + "." + randomUUID();
    this.tokens.set(token, { userId, createdAt: now, lastSeenAt: now });
    return token;
  }

  verify(token, userId) {
    if (typeof token !== "string" || !token || token.length > 128) return false;
    const entry = this.tokens.get(token);
    if (!entry || entry.userId !== userId) return false;

    const now = this.now();
    if (now - entry.lastSeenAt >= this.idleTtlMs ||
        now - entry.createdAt >= this.absoluteTtlMs) {
      this.tokens.delete(token);
      return false;
    }

    entry.lastSeenAt = now;
    return true;
  }

  revoke(token) {
    if (typeof token !== "string" || !token) return false;
    return this.tokens.delete(token);
  }
}

module.exports = {
  DeveloperPanelTokenStore,
  DEFAULT_IDLE_TTL_MS,
  DEFAULT_ABSOLUTE_TTL_MS
};
