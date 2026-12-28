"use strict";

/**
 * Schedule a sanitized usage record for best-effort observation.
 * The observer runs asynchronously and its failures are intentionally isolated
 * from the provider response path. Pass only records created by
 * createProviderUsageRecord; never pass raw provider responses.
 */
function emitProviderUsage(observer, record) {
  if (typeof observer !== "function" || !record || typeof record !== "object") return false;
  if (record.schemaVersion !== 1 || !Object.isFrozen(record)) return false;

  queueMicrotask(() => {
    try {
      Promise.resolve(observer(record)).catch(() => {
        // Metering must never affect the user-facing request.
      });
    } catch {
      // Metering must never affect the user-facing request.
    }
  });

  return true;
}

module.exports = { emitProviderUsage };
