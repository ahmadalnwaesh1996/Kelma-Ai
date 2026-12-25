"use strict";

(function attachCleanupPolicyFactory(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.KelmaAttachmentCleanupPolicy = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createApi() {
  function selectCandidates(paths, userId, referencedPaths) {
    if (typeof userId !== "string" || !userId) {
      throw new TypeError("A valid attachment owner is required.");
    }

    const candidates = [...new Set(
      (Array.isArray(paths) ? paths : [])
        .filter(path => typeof path === "string" && path)
    )];
    const referenced = new Set(
      (Array.isArray(referencedPaths) ? referencedPaths : [])
        .filter(path => typeof path === "string" && path)
    );
    const ownerPrefix = userId + "/";
    const owned = candidates.filter(path => path.startsWith(ownerPrefix));
    const retained = candidates.filter(path =>
      !path.startsWith(ownerPrefix) || referenced.has(path)
    );
    const removable = owned.filter(path => !referenced.has(path));

    return { removable, retained };
  }

  return Object.freeze({ selectCandidates });
});
