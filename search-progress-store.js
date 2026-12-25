"use strict";

const SEARCH_PROGRESS_TTL_MS = 3 * 60 * 1000;
const MAX_SEARCH_PROGRESS_ENTRIES = 1000;

class SearchProgressStore {
  constructor({ ttlMs = SEARCH_PROGRESS_TTL_MS, maxEntries = MAX_SEARCH_PROGRESS_ENTRIES, now = Date.now } = {}) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.now = now;
    this.entries = new Map();
  }

  cleanupExpired(now = this.now()) {
    for (const [id, entry] of this.entries) {
      if (now - entry.updatedAt > this.ttlMs) this.entries.delete(id);
    }
  }

  set(searchId, progress, ownerUserId) {
    if (!searchId || !/^[a-zA-Z0-9_-]{8,100}$/.test(searchId)) return false;
    const now = this.now();
    this.cleanupExpired(now);

    const existing = this.entries.get(searchId);
    const owner = ownerUserId === undefined
      ? (existing ? existing.ownerUserId : null)
      : (typeof ownerUserId === "string" && ownerUserId ? ownerUserId : null);

    // A known search ID cannot be reassigned to a different account or guest.
    if (existing && existing.ownerUserId !== owner) return false;

    if (!existing && this.entries.size >= this.maxEntries) {
      let oldestId = null;
      let oldestTimestamp = Infinity;
      for (const [id, entry] of this.entries) {
        if (entry.updatedAt < oldestTimestamp) {
          oldestId = id;
          oldestTimestamp = entry.updatedAt;
        }
      }
      if (oldestId) this.entries.delete(oldestId);
    }

    const safeProgress = progress && typeof progress === "object" ? { ...progress } : {};
    delete safeProgress.ownerUserId;
    delete safeProgress.updatedAt;
    this.entries.set(searchId, { progress: safeProgress, ownerUserId: owner, updatedAt: now });
    return true;
  }

  getForOwner(searchId, ownerUserId) {
    const now = this.now();
    this.cleanupExpired(now);
    const entry = this.entries.get(searchId);
    if (!entry) return null;

    const requester = typeof ownerUserId === "string" && ownerUserId ? ownerUserId : null;
    if (entry.ownerUserId !== requester) return null;

    return { ...entry.progress };
  }

  get size() {
    return this.entries.size;
  }
}

module.exports = {
  SearchProgressStore,
  SEARCH_PROGRESS_TTL_MS,
  MAX_SEARCH_PROGRESS_ENTRIES
};
