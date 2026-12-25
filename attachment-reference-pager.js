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

  return Object.freeze({ collectByCursor });
});
