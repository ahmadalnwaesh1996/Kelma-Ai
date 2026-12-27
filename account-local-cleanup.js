"use strict";
(function attachAccountLocalCleanup(root) {
  function clearAccountLocalData(options = {}) {
    const userId = String(options.userId || "").trim();
    const local = options.localStorage;
    const session = options.sessionStorage;
    const clearCurrentTabState = options.clearCurrentTabState !== false;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
      return { cleared: false, reason: "invalid-user-id", removedKeys: [] };
    }
    if (!local || typeof local.getItem !== "function" || typeof local.removeItem !== "function" ||
        (clearCurrentTabState && (!session || typeof session.getItem !== "function" || typeof session.removeItem !== "function"))) {
      return { cleared: false, reason: "storage-unavailable", removedKeys: [] };
    }

    const removedKeys = [];
    const failedKeys = [];
    const removeVerified = (storage, key) => {
      try {
        storage.removeItem(key);
        if (storage.getItem(key) !== null) {
          failedKeys.push(key);
          return;
        }
        removedKeys.push(key);
      } catch {
        failedKeys.push(key);
      }
    };

    // Remove only data namespaced to this account.
    removeVerified(local, "kelma_smart_memory:" + userId);
    removeVerified(local, "kelma_smart_memory_consent:" + userId);

    // A pending guest transcript belongs to this account only after the import
    // flow explicitly associates it with the account ID.
    try {
      const pending = JSON.parse(local.getItem("kelma_guest_pending_conversation") || "null");
      if (pending?.ownerUserId === userId) removeVerified(local, "kelma_guest_pending_conversation");
    } catch { /* Preserve malformed/unassociated guest data for separate recovery. */ }

    // Shared tab state is cleared only if the deleted account is still active.
    // A concurrent sign-in to another account must not lose that account's draft.
    if (clearCurrentTabState) {
      removeVerified(local, "kelma_last_conversation");
      removeVerified(local, "kelma_last_project");
      removeVerified(session, "kelma_composer_draft_v1");
      removeVerified(session, "kelma_chat_scroll_positions_v2");
    }

    return {
      cleared: failedKeys.length === 0,
      reason: failedKeys.length ? "storage-removal-unverified" : null,
      removedKeys,
      failedKeys
    };
  }

  root.KelmaAccountLocalCleanup = Object.freeze({ clearAccountLocalData });
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { clearAccountLocalData };
  }
})(typeof window !== "undefined" ? window : globalThis);
