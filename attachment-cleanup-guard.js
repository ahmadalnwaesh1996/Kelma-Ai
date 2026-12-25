"use strict";

(function attachCleanupGuardFactory(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.KelmaAttachmentCleanupGuard = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createApi() {
  function assertCurrentUser(expectedUserId, getCurrentUserId) {
    if (typeof expectedUserId !== "string" || !expectedUserId ||
        typeof getCurrentUserId !== "function" ||
        getCurrentUserId() !== expectedUserId) {
      throw new Error("Attachment cleanup stopped because the active account changed.");
    }
    return true;
  }

  return Object.freeze({ assertCurrentUser });
});
