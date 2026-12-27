"use strict";
(function attachAccountLocalCleanup(root) {
  function clearAccountLocalData(options = {}) {
    const userId = String(options.userId || "").trim();
    const local = options.localStorage;
    const session = options.sessionStorage;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
      return { cleared: false, reason: "invalid-user-id", removedKeys: [] };
    }

    const removedKeys = [];
    const remove = (storage, key) => {
      if (!storage || typeof storage.removeItem !== "function") return;
      try {
        storage.removeItem(key);
        removedKeys.push(key);
      } catch { /* Storage can be unavailable in private browsing contexts. */ }
    };

    remove(local, "kelma_smart_memory:" + userId);
    remove(local, "kelma_smart_memory_consent:" + userId);

    // A pending guest transcript belongs to the deleted account only after
    // the import flow explicitly associates it with that account ID.
    if (local && typeof local.getItem === "function") {
      try {
        const pending = JSON.parse(local.getItem("kelma_guest_pending_conversation") || "null");
        if (pending?.ownerUserId === userId) remove(local, "kelma_guest_pending_conversation");
      } catch { /* Preserve malformed/unassociated guest data for separate recovery. */ }
    }

    // Remove only account navigation pointers and this tab's draft/scroll state.
    remove(local, "kelma_last_conversation");
    remove(local, "kelma_last_project");
    remove(session, "kelma_composer_draft_v1");
    remove(session, "kelma_chat_scroll_positions_v2");

    return { cleared: true, removedKeys };
  }

  root.KelmaAccountLocalCleanup = Object.freeze({ clearAccountLocalData });
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { clearAccountLocalData };
  }
})(typeof window !== "undefined" ? window : globalThis);
