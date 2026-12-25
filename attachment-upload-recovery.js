"use strict";

(function attachUploadRecovery(root) {
  async function verifyDuplicateUpload(file, downloadExisting) {
    if (!file || typeof file.arrayBuffer !== "function" ||
        typeof downloadExisting !== "function") return false;

    try {
      const result = await downloadExisting();
      const existing = result?.data;
      if (result?.error || !existing ||
          typeof existing.arrayBuffer !== "function" ||
          existing.size !== file.size) return false;

      const [expectedBuffer, actualBuffer] = await Promise.all([
        file.arrayBuffer(),
        existing.arrayBuffer()
      ]);
      const expected = new Uint8Array(expectedBuffer);
      const actual = new Uint8Array(actualBuffer);
      if (expected.length !== actual.length) return false;

      for (let index = 0; index < expected.length; index++) {
        if (expected[index] !== actual[index]) return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  const api = Object.freeze({ verifyDuplicateUpload });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.KelmaAttachmentUploadRecovery = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
