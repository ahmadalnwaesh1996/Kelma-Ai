"use strict";
(() => {
function createGuestImportId() {
  try { if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID(); } catch {}
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, char => {
    const random = Math.floor(Math.random() * 16);
    return (char === "x" ? random : (random & 3) | 8).toString(16);
  });
}
function isGuestImportId(value) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function normalizeGuestTranscript(items) {
  if (!Array.isArray(items)) return [];
  const transcript = [];
  let totalChars = 0;
  for (const item of items) {
    if (!["user", "assistant"].includes(item?.role)) continue;
    const content = String(item.content || "").trim();
    if (!content) continue;
    const safeContent = content.slice(0, 50000);
    if (transcript.length >= 100 || totalChars + safeContent.length > 250000) break;
    transcript.push({ role: item.role, content: safeContent });
    totalChars += safeContent.length;
  }
  return transcript;
}
function isGuestImportTranscriptComplete(existingMessages, transcript) {
  return Array.isArray(existingMessages) && Array.isArray(transcript) &&
    existingMessages.length === transcript.length &&
    existingMessages.every((row, index) => row?.role === transcript[index]?.role && row?.content === transcript[index]?.content);
}
const GUEST_IMPORT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
function isGuestImportExpired(createdAt, now = Date.now()) {
  const created = Number(createdAt);
  const current = Number(now);
  return !Number.isFinite(created) || created <= 0 || !Number.isFinite(current) ||
    current < created || current - created >= GUEST_IMPORT_TTL_MS;
}
const api = { createGuestImportId, isGuestImportId, normalizeGuestTranscript, isGuestImportTranscriptComplete, isGuestImportExpired };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.KelmaGuestConversationImport = api;
})();
