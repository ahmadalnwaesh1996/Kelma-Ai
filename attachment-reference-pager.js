"use strict";

(function attachReferencePagerFactory(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.KelmaAttachmentReferencePager = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function createApi() {
  async function collectByCursor(fetchPage, pageSize = 1000) {
    if (typeof fetchPage !== "function" ||
        !Number.isInteger(pageSize) || pageSize < 1) {
      throw new TypeError("A page loader and positive page size are required.");
    }

    const rows = [];
    let cursor = null;

    while (true) {
      const page = await fetchPage(cursor, pageSize);
      if (!Array.isArray(page)) {
        throw new TypeError("Attachment reference page must be an array.");
      }

      rows.push(...page);
      if (page.length < pageSize) break;

      const nextCursor = page[page.length - 1]?.id;
      if (typeof nextCursor !== "string" || !nextCursor || nextCursor === cursor) {
        throw new Error("Attachment reference pagination did not advance.");
      }
      cursor = nextCursor;
    }

    return rows;
  }

  async function collectStorageObjectsByCursor(fetchPage, pageSize = 1000) {
    if (typeof fetchPage !== "function" ||
        !Number.isInteger(pageSize) || pageSize < 1) {
      throw new TypeError("A Storage page loader and positive page size are required.");
    }

    const objects = [];
    const seenCursors = new Set();
    let cursor = null;

    while (true) {
      const page = await fetchPage(cursor, pageSize);
      if (!page || !Array.isArray(page.objects) || typeof page.hasNext !== "boolean") {
        throw new TypeError("Storage cursor page has an invalid response shape.");
      }

      objects.push(...page.objects);
      if (!page.hasNext) break;

      const nextCursor = page.nextCursor;
      if (typeof nextCursor !== "string" || !nextCursor || seenCursors.has(nextCursor)) {
        throw new Error("Storage pagination did not advance.");
      }
      seenCursors.add(nextCursor);
      cursor = nextCursor;
    }

    return objects;
  }

  function getStorageObjectPaths(objects, prefix) {
    if (!Array.isArray(objects) || typeof prefix !== "string" ||
        !prefix || !prefix.endsWith("/") || prefix.startsWith("/") ||
        prefix.includes("\\") ||
        prefix.split("/").some(segment => segment === "." || segment === "..")) {
      throw new TypeError("Storage objects and a safe folder prefix are required.");
    }

    const userPrefix = prefix.split("/")[0] + "/";

    return objects.flatMap(item => {
      if (!item || !item.id || typeof item.name !== "string" || !item.name) return [];

      const name = item.name;
      const isFullKey = name.startsWith(prefix);
      // Do not reinterpret another conversation's full key as a relative name.
      if (!isFullKey && name.startsWith(userPrefix)) return [];

      const relativeName = isFullKey ? name.slice(prefix.length) : name;
      if (!relativeName || relativeName.startsWith("/") ||
          relativeName.includes("\\") ||
          relativeName.split("/").some(segment =>
            !segment || segment === "." || segment === "..")) {
        return [];
      }

      return [isFullKey ? name : prefix + relativeName];
    });
  }

  return Object.freeze({ collectByCursor, collectStorageObjectsByCursor, getStorageObjectPaths });
});
