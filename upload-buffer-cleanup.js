"use strict";

// Erase request-scoped in-memory upload buffers once extraction has finished.
function cleanupUploadedBuffers(req) {
  if (!req || typeof req !== "object") return { files: 0, bytes: 0 };
  const files = Array.isArray(req.files) ? req.files : [];
  let cleanedFiles = 0;
  let clearedBytes = 0;

  for (const file of files) {
    if (!file || !Buffer.isBuffer(file.buffer)) continue;
    clearedBytes += file.buffer.length;
    file.buffer.fill(0);
    delete file.buffer;
    cleanedFiles += 1;
  }

  if (Array.isArray(req.files)) req.files = [];
  delete req.uploadBytesReceived;
  return { files: cleanedFiles, bytes: clearedBytes };
}

module.exports = { cleanupUploadedBuffers };
