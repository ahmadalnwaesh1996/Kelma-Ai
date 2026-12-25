"use strict";

(function attachCleanupPolicyFactory(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.KelmaAttachmentCleanupPolicy = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createApi() {
  function isSafeOwnedPath(path, ownerPrefix) {
    if (typeof path !== "string" || !path.startsWith(ownerPrefix) ||
        path.startsWith("/") || path.includes("\\") || path.includes("\0")) {
      return false;
    }
    const segments = path.split("/");
    return segments.length >= 3 &&
      segments.every(segment => segment && segment !== "." && segment !== "..");
  }

  function selectCandidates(paths, userId, referencedPaths) {
    if (typeof userId !== "string" || !userId ||
        userId.includes("/") || userId.includes("\\") ||
        userId === "." || userId === "..") {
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
    const owned = candidates.filter(path => isSafeOwnedPath(path, ownerPrefix));
    const retained = candidates.filter(path =>
      !isSafeOwnedPath(path, ownerPrefix) || referenced.has(path)
    );
    const removable = owned.filter(path => !referenced.has(path));

    return { removable, retained };
  }

  return Object.freeze({ selectCandidates });
});
