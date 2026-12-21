"use strict";

(function attachUrlGuardFactory(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.KelmaAttachmentUrlGuard = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createApi() {
  function create(options = {}) {
    const now = typeof options.now === "function" ? options.now : () => Date.now();
    let generation = 0;

    return Object.freeze({
      generation: () => generation,
      advance: () => ++generation,
      isCurrent: token => token === generation,
      expiresAt: (ttlSeconds, marginMs = 0) => {
        const ttlMs = Number(ttlSeconds) * 1000;
        const safeMargin = Math.max(0, Number(marginMs) || 0);
        if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
          throw new TypeError("Attachment URL TTL must be a positive number.");
        }
        return now() + Math.max(1000, ttlMs - safeMargin);
      }
    });
  }

  return { create };
});
