"use strict";

(function attachCleanupRunnerFactory(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.KelmaAttachmentCleanupRunner = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createApi() {
  async function removeUnreferenced(paths, expectedUserId, dependencies) {
    const deps = dependencies || {};
    const getUserId = deps.getUserId;
    const getReferencedPaths = deps.getReferencedPaths;
    const removePaths = deps.removePaths;
    const selectCandidates = deps.selectCandidates;

    if (typeof expectedUserId !== "string" || !expectedUserId ||
        typeof getUserId !== "function" ||
        typeof getReferencedPaths !== "function" ||
        typeof removePaths !== "function" ||
        typeof selectCandidates !== "function") {
      throw new TypeError("Attachment cleanup dependencies and owner are required.");
    }

    const assertOwner = message => {
      if (getUserId() !== expectedUserId) throw new Error(message);
    };

    assertOwner("The active account changed before attachment cleanup.");
    const referenced = await getReferencedPaths();
    assertOwner("The active account changed while checking attachment references.");

    const selection = selectCandidates(paths, expectedUserId, referenced);
    assertOwner("The active account changed before deleting attachments.");

    if (selection.removable.length) {
      await removePaths(selection.removable);
    }

    return { removed: selection.removable, retained: selection.retained };
  }

  return Object.freeze({ removeUnreferenced });
});
