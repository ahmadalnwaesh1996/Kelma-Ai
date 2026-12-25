"use strict";

(function attachExtractionResponse(root) {
  function validationError(message) {
    const error = new Error(message);
    error.isFileValidationError = true;
    return error;
  }

  function validate(result, documents) {
    if (!Array.isArray(documents)) {
      throw validationError("قائمة الملفات المرسلة غير صالحة؛ لم نرسل السؤال إلى المساعد.");
    }

    if (!result || result.success !== true || !Array.isArray(result.files) ||
        result.files.length !== documents.length) {
      throw validationError("لم يؤكد الخادم استخراج جميع الملفات المرفقة؛ لم نرسل السؤال إلى المساعد.");
    }

    const files = result.files.map((file, index) => {
      const expectedName = String(documents[index]?.name || "");
      const name = String(file?.name || "");
      const text = typeof file?.text === "string"
        ? file.text.slice(0, 50000)
        : "";

      if (!name || name !== expectedName || !text.trim()) {
        throw validationError(
          "لم يتم استخراج نص صالح من الملف «" +
          (expectedName || "المرفق") +
          "». لم نرسل السؤال إلى المساعد."
        );
      }

      return { name, text };
    });

    const combinedText = typeof result.text === "string"
      ? result.text
      : files.map(file => "\\n\\n--- " + file.name + " ---\\n" + file.text).join("");

    if (!combinedText.trim()) {
      throw validationError("أعاد الخادم نتيجة استخراج فارغة؛ لم نرسل السؤال إلى المساعد.");
    }

    return { text: combinedText, files };
  }

  const api = Object.freeze({ validate });
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) root.KelmaAttachmentExtractionResponse = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
