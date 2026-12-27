"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createGuestImportId, isGuestImportId, normalizeGuestTranscript, isGuestImportTranscriptComplete } = require("../guest-conversation-import");
test("creates valid guest import identifiers", () => {
  assert.equal(isGuestImportId(createGuestImportId()), true);
  assert.equal(isGuestImportId("not-an-id"), false);
});
test("keeps only valid non-empty user and assistant messages", () => {
  assert.deepEqual(normalizeGuestTranscript([
    { role: "system", content: "ignored" },
    { role: "user", content: "  مرحباً " },
    { role: "assistant", content: "أهلاً" },
    { role: "user", content: " " }
  ]), [{ role: "user", content: "مرحباً" }, { role: "assistant", content: "أهلاً" }]);
});
test("caps message and aggregate transcript sizes", () => {
  const rows = normalizeGuestTranscript([
    { role: "user", content: "x".repeat(60000) },
    { role: "assistant", content: "y".repeat(60000) },
    { role: "user", content: "z".repeat(60000) },
    { role: "assistant", content: "a".repeat(60000) },
    { role: "user", content: "b".repeat(60000) },
    { role: "assistant", content: "must not be included" }
  ]);
  assert.equal(rows[0].content.length, 50000);
  assert.equal(rows.length, 5);
  assert.equal(rows.reduce((sum, row) => sum + row.content.length, 0), 250000);
});
test("detects exact, partial, and mismatched recovered imports", () => {
  const expected = [{ role: "user", content: "سؤال" }, { role: "assistant", content: "جواب" }];
  assert.equal(isGuestImportTranscriptComplete(expected, expected), true);
  assert.equal(isGuestImportTranscriptComplete(expected.slice(0, 1), expected), false);
  assert.equal(isGuestImportTranscriptComplete([{ ...expected[0] }, { role: "assistant", content: "خطأ" }], expected), false);
});
test("expires pending guest imports after seven days and rejects invalid timestamps", () => {
  const { isGuestImportExpired } = require("../guest-conversation-import");
  const now = 2_000_000_000_000;
  const sevenDays = 7 * 24 * 60 * 60 * 1000;
  assert.equal(isGuestImportExpired(now - sevenDays + 1, now), false);
  assert.equal(isGuestImportExpired(now - sevenDays, now), true);
  assert.equal(isGuestImportExpired("invalid", now), true);
  assert.equal(isGuestImportExpired(now + 1000, now), true);
});
